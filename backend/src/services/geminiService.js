const env = require("../config/env");
const AppError = require("../utils/AppError");

const extractTextFromGeminiResponse = (response) => {
  const text =
    response?.candidates?.[0]?.content?.parts?.map((part) => part.text).join("") ||
    "";

  return text.replace(/```json|```/g, "").trim();
};

const safeJsonParse = (text) => {
  try {
    return JSON.parse(text);
  } catch (error) {
    return {
      raw: text,
    };
  }
};

const normalizeHotelRecord = (record) => {
  if (!record) {
    return null;
  }

  if (record.hotel) {
    return {
      ...record.hotel,
      rooms: record.rooms || [],
      reviews: record.reviews || [],
    };
  }

  return record;
};

const getHotelMinPrice = (hotel) => Number(normalizeHotelRecord(hotel)?.priceRange?.minPrice || 0);
const getHotelContactSummary = (hotel) =>
  [
    hotel?.contact?.receptionPhone ? `Reception ${hotel.contact.receptionPhone}` : "",
    hotel?.contact?.reservationsPhone ? `Reservations ${hotel.contact.reservationsPhone}` : "",
    hotel?.contact?.email || "",
    hotel?.contact?.sourceUrl ? `Source ${hotel.contact.sourceUrl}` : "",
  ]
    .filter(Boolean)
    .join(", ");

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const isTransientGeminiError = (status) => [429, 500, 503, 504].includes(Number(status));

const getFallbackMessage = (error) => {
  if (!error) {
    return "Gemini is unavailable right now, so showing inventory-backed suggestions instead.";
  }

  if (!env.geminiApiKey) {
    return "Add GEMINI_API_KEY in backend/.env to enable live Gemini responses.";
  }

  if (isTransientGeminiError(error.statusCode || error.status)) {
    return "Gemini is experiencing high demand, so showing live inventory-based suggestions for now.";
  }

  return "Gemini is unavailable right now, so showing inventory-backed suggestions instead.";
};

const callGemini = async ({ prompt, temperature = 0.5 }) => {
  if (!env.geminiApiKey) {
    return null;
  }

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${env.geminiModel}:generateContent`;
  const maxAttempts = 3;
  let lastError = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": env.geminiApiKey,
      },
      body: JSON.stringify({
        contents: [
          {
            parts: [{ text: prompt }],
          },
        ],
        generationConfig: {
          temperature,
        },
      }),
    });

    if (response.ok) {
      const data = await response.json();
      return extractTextFromGeminiResponse(data);
    }

    const errorText = await response.text();
    lastError = new AppError(`Gemini API request failed: ${errorText}`, response.status);

    if (!isTransientGeminiError(response.status) || attempt === maxAttempts) {
      throw lastError;
    }

    await sleep(350 * attempt);
  }

  throw lastError;
};

const buildInventoryContext = (inventory = []) =>
  inventory
    .map((hotel, index) => {
      const roomSummary = (hotel.rooms || [])
        .map(
          (room) =>
            `${room.roomType} - Rs. ${room.pricePerNight}/night for up to ${room.maxGuests} guests (${room.availableRooms} left)`
        )
        .join("; ");

      return `${index + 1}. ${hotel.name} in ${hotel.city}, ${hotel.state}
- Description: ${hotel.description}
- Price: Rs. ${hotel.priceRange.minPrice} to Rs. ${hotel.priceRange.maxPrice}
- Rating: ${
        hotel.rating?.average && hotel.rating?.totalReviews
          ? `${hotel.rating.average}/5 from ${hotel.rating.totalReviews} reviews`
          : "Not listed"
      }
- Amenities: ${(hotel.amenities || []).join(", ")}
- Location notes: ${hotel.locationText || hotel.address}
- Contact: ${getHotelContactSummary(hotel) || "Not listed"}
- Listing note: ${hotel.listingNote || "Use the current inventory details shown in-app."}
- Policies: ${(hotel.policies || []).join(", ")}
- Rooms: ${roomSummary}`;
    })
    .join("\n");

const buildRecommendationPrompt = ({
  budget,
  location,
  preferences,
  inventoryContext,
}) => `You are AI BNB's recommendation concierge.
Use only the hotel inventory provided below. Never invent properties.

User preferences:
- Budget: ${budget || "Not specified"}
- Location: ${location || "Not specified"}
- Preferences: ${preferences || "Not specified"}

Hotel inventory:
${inventoryContext}

Return JSON with this exact structure:
{
  "summary": "short overview",
  "recommendations": [
    {
      "hotelName": "string",
      "city": "string",
      "priceFrom": number,
      "why": "string",
      "bestFor": "string"
    }
  ]
}

Return between 3 and 5 recommendations.`;

const buildChatPrompt = ({ messages, inventoryContext, selectedHotel }) => {
  const conversation = messages
    .map((message) => `${message.role === "user" ? "Traveler" : "Assistant"}: ${message.content}`)
    .join("\n");

  return `You are AI BNB's luxury hotel booking assistant.
Your job is to help the traveler find a stay, compare hotels, explain room options, and answer booking questions.
Use only the hotel inventory below. If something is unavailable, say so clearly instead of inventing.

Selected hotel context:
${selectedHotel ? JSON.stringify(selectedHotel, null, 2) : "No specific hotel selected."}

Available hotel inventory:
${inventoryContext}

Conversation:
${conversation}

Reply in plain text with:
- A warm concierge tone
- Short paragraphs or bullets when helpful
- Concrete hotel names from the inventory when recommending
- Clear next-step suggestions when relevant

End with 2 or 3 short follow-up suggestions in this format:
FOLLOW_UPS: suggestion one | suggestion two | suggestion three`;
};

const parseChatResponse = (text) => {
  const [replyPart, followUpPart] = text.split("FOLLOW_UPS:");
  const suggestions = (followUpPart || "")
    .split("|")
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, 3);

  return {
    reply: replyPart.trim(),
    suggestions,
  };
};

const buildPreviewRecommendation = ({
  budget,
  location,
  preferences,
  inventory = [],
  message,
}) => {
  const normalizedInventory = inventory
    .map((hotel) => normalizeHotelRecord(hotel))
    .filter(Boolean);

  const filtered = normalizedInventory
    .filter((hotel) => {
      const locationMatch = location
        ? String(hotel.city || "")
            .toLowerCase()
            .includes(String(location).toLowerCase())
        : true;
      const budgetMatch = budget ? getHotelMinPrice(hotel) <= Number(budget) : true;
      return locationMatch && budgetMatch;
    })
    .slice(0, 4);

  return {
    mode: "preview",
    message: message || getFallbackMessage(),
    summary:
      preferences || location
        ? `Here are a few AI BNB stays that roughly match ${location || "your destination"} and ${preferences || "your preferences"}.`
        : "Here are a few strong AI BNB stays from the current inventory.",
    recommendations: filtered.map((hotel) => ({
      hotelName: hotel.name || "AI BNB Stay",
      city: hotel.city || "Destination not specified",
      priceFrom: getHotelMinPrice(hotel),
      why: `Rated ${hotel.rating?.average || "N/A"}/5 with standout amenities like ${(hotel.amenities || [])
        .slice(0, 2)
        .join(" and ") || "curated stay features"}.`,
      bestFor: hotel.locationText || "A flexible city stay",
    })),
  };
};

const buildPreviewChat = ({ messages, inventory = [], selectedHotel, message }) => {
  const latestMessage = messages[messages.length - 1]?.content?.toLowerCase() || "";
  const normalizedInventory = inventory
    .map((hotel) => normalizeHotelRecord(hotel))
    .filter(Boolean);
  const spotlight = normalizeHotelRecord(selectedHotel) || normalizedInventory[0];

  if (
    /contact|phone|number|call|reception|front desk|frontdesk|email/.test(latestMessage) &&
    spotlight?.contact
  ) {
    const contactLines = [
      spotlight.contact.receptionPhone
        ? `Reception: ${spotlight.contact.receptionPhone}`
        : "",
      spotlight.contact.reservationsPhone
        ? `Reservations: ${spotlight.contact.reservationsPhone}`
        : "",
      spotlight.contact.email ? `Email: ${spotlight.contact.email}` : "",
      spotlight.contact.sourceUrl ? `Official source: ${spotlight.contact.sourceUrl}` : "",
    ]
      .filter(Boolean)
      .join(". ");

    return {
      mode: "preview",
      message: message || getFallbackMessage(),
      reply: contactLines
        ? `${spotlight.name} ke liye ${contactLines}.`
        : `${spotlight.name} ka direct contact abhi inventory me listed nahi hai.`,
      suggestions: [
        "Show the selected hotel details",
        "Compare nearby South Goa hotels",
        "Find another verified Goa stay",
      ],
    };
  }

  if (latestMessage.includes("budget") || latestMessage.includes("cheap")) {
    const budgetHotels = [...normalizedInventory]
      .sort((a, b) => getHotelMinPrice(a) - getHotelMinPrice(b))
      .slice(0, 3);

    return {
      mode: "preview",
      message: message || getFallbackMessage(),
      reply: `For a lower-budget stay, I’d start with ${budgetHotels
        .map((hotel) => `${hotel.name} in ${hotel.city} from Rs. ${getHotelMinPrice(hotel)}`)
        .join(", ") || "the cheapest currently available AI BNB stays"}.`,
      suggestions: ["Show budget stays in Goa", "Compare the cheapest rooms", "Find stays under Rs. 3000"],
    };
  }

  return {
    mode: "preview",
    message: message || getFallbackMessage(),
    reply: spotlight
      ? `${spotlight.name} looks like a strong match. It starts from Rs. ${getHotelMinPrice(spotlight)}, has a ${spotlight.rating?.average || "N/A"}/5 rating, and includes ${(spotlight.amenities || [])
          .slice(0, 3)
          .join(", ")}.`
      : "I can help you compare stays, narrow by budget, or explain which room to book.",
    suggestions: [
      "Find me a romantic weekend stay",
      "Which hotel is best for work trips?",
      "Compare premium options",
    ],
  };
};

const generateHotelRecommendations = async ({
  budget,
  location,
  preferences,
  inventory,
}) => {
  const inventoryContext = buildInventoryContext(inventory);
  const prompt = buildRecommendationPrompt({
    budget,
    location,
    preferences,
    inventoryContext,
  });

  const text = await callGemini({
    prompt,
    temperature: 0.45,
  }).catch((error) => {
    return {
      fallback: true,
      message: getFallbackMessage(error),
    };
  });

  if (!text || text?.fallback) {
    return buildPreviewRecommendation({
      budget,
      location,
      preferences,
      inventory,
      message: text?.message,
    });
  }

  return {
    mode: "live",
    prompt,
    result: safeJsonParse(text),
  };
};

const generateTravelChatResponse = async ({
  messages,
  inventory,
  selectedHotel,
}) => {
  const prompt = buildChatPrompt({
    messages,
    inventoryContext: buildInventoryContext(inventory),
    selectedHotel,
  });

  const text = await callGemini({
    prompt,
    temperature: 0.65,
  }).catch((error) => {
    return {
      fallback: true,
      message: getFallbackMessage(error),
    };
  });

  if (!text || text?.fallback) {
    return buildPreviewChat({
      messages,
      inventory,
      selectedHotel,
      message: text?.message,
    });
  }

  return {
    mode: "live",
    ...parseChatResponse(text),
  };
};

module.exports = {
  buildRecommendationPrompt,
  generateHotelRecommendations,
  generateTravelChatResponse,
};
