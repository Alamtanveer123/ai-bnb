import { Suspense, lazy, startTransition, useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  chatWithAi,
  getAiRecommendations,
  getGoogleConfig,
  getHotelDetails,
  getHotels,
  getMyBookings,
  getProfile,
  loginUser,
  requestPasswordReset,
  registerUser,
  resetPassword,
  createPaymentBooking,
  updateBookingStatus,
} from "./services/api";
import {
  destinationCards,
  destinationOptions,
  getDestinationBySlug,
} from "./data/destinationContent";

const PaymentPage = lazy(() => import("./features/bookings/components/PaymentPage"));

const cityOptions = [...new Set(["Bangalore", "Mumbai", "Delhi", "Gurgaon", "Goa", "Shimla", ...destinationOptions])];

const conciergePrompts = [
  "Find me a romantic weekend stay",
  "Which hotel is best for a work trip?",
  "Show premium hotels with breakfast",
];

const cancellationReasonOptions = [
  "Plans changed",
  "Found a better price",
  "Travel dates changed",
  "Booked by mistake",
  "Transport issue",
  "Other",
];

const defaultFilters = {
  city: "",
  minPrice: "",
  maxPrice: "",
  rating: "",
  sort: "latest",
  limit: 12,
};

const defaultAiSummary =
  "Tell the concierge what kind of escape you want and it will suggest the best AI BNB stays from the live inventory.";

const defaultHeroPrompt =
  "a calm luxury escape with strong design, smooth service, and memorable views";

const initialChatMessages = [
  {
    role: "assistant",
    content:
      "Welcome to AI BNB Concierge. I can suggest stays, compare hotels, and help you choose the right room.",
    suggestions: conciergePrompts,
  },
];

const getDefaultDates = () => {
  const checkIn = new Date();
  checkIn.setDate(checkIn.getDate() + 1);

  const checkOut = new Date();
  checkOut.setDate(checkOut.getDate() + 2);

  return {
    checkIn: checkIn.toISOString().slice(0, 10),
    checkOut: checkOut.toISOString().slice(0, 10),
  };
};

const readDestinationSlug = () =>
  new URLSearchParams(window.location.search).get("destination")?.toLowerCase() || "";

const getFiltersForDestination = (destination) =>
  destination
    ? {
        ...defaultFilters,
        city: destination.city,
        sort: "ratingDesc",
      }
    : { ...defaultFilters };

const getDestinationHref = (slug) => `${window.location.pathname}?destination=${slug}`;

const bookingIntentPattern =
  /\b(book|booking|reserve|reservation|confirm|checkout|pay|finalize|book it|book this)\b/i;
const selectedHotelPattern = /\b(this hotel|selected hotel|current hotel|ye hotel|is hotel)\b/i;
const wakePhrasePattern = /\bhey\s+ai\s*bnb\b/i;

const normaliseSearchText = (value = "") =>
  String(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const parseGuestsFromMessage = (message) => {
  const match = String(message).match(
    /(\d+)\s*(guest|guests|people|persons|travellers|travelers|adults)/i
  );

  if (!match) {
    return null;
  }

  return Math.min(Math.max(Number(match[1]), 1), 6);
};

const getSpeechRecognitionCtor = () =>
  window.SpeechRecognition || window.webkitSpeechRecognition || null;

const normaliseRecommendationPayload = (payload) => {
  if (payload?.result?.recommendations) {
    return {
      mode: payload.mode,
      summary: payload.result.summary || defaultAiSummary,
      recommendations: payload.result.recommendations,
      message: payload.message || "",
    };
  }

  return {
    mode: payload?.mode || "preview",
    summary: payload?.summary || payload?.message || defaultAiSummary,
    recommendations: payload?.recommendations || [],
    message: payload?.message || "",
  };
};

const formatHotelStartingPrice = (hotel) => {
  const minPrice = Number(hotel?.priceRange?.minPrice || 0);
  return minPrice > 0 ? `Rs. ${minPrice}/night` : "Call for rate";
};

const formatHotelRating = (hotel) => {
  const rating = Number(hotel?.rating?.average || 0);
  const totalReviews = Number(hotel?.rating?.totalReviews || 0);
  return rating > 0 && totalReviews > 0
    ? `${rating}/5 · ${totalReviews} reviews`
    : "Verified hotel listing";
};

const getDialHref = (phone = "") => `tel:${String(phone).replace(/[^\d+]/g, "")}`;
const voiceStopPattern = /^(stop|stop voice|stop assistant)$/i;
const transientRecognitionErrors = new Set(["aborted", "network"]);

const getVoiceRecognitionStatus = (error) => {
  if (error === "not-allowed" || error === "service-not-allowed") {
    return "Microphone permission do aur Chrome/Edge me dubara try karo.";
  }

  if (error === "no-speech") {
    return 'Say "Hey AI BNB" ya Talk button se direct bolo.';
  }

  if (error === "audio-capture") {
    return "Microphone detect nahi hua. Mic connect karke phir try karo.";
  }

  if (transientRecognitionErrors.has(error)) {
    return 'Voice connection break hui thi, assistant dubara "Hey AI BNB" sun raha hai...';
  }

  return "Voice issue aayi thi, assistant dubara listen karne ki koshish kar raha hai.";
};

function App() {
  const navRef = useRef(null);
  const detailPanelRef = useRef(null);
  const pendingHotelScrollRef = useRef(false);
  const recognitionRef = useRef(null);
  const voiceEnabledRef = useRef(false);
  const waitingForWakeCommandRef = useRef(false);
  const shouldRestartRecognitionRef = useRef(false);
  const resumeVoiceAfterSpeechRef = useRef(false);
  const stopRequestedRef = useRef(false);
  const voiceCommandTimeoutRef = useRef(null);
  const recognitionRestartTimeoutRef = useRef(null);
  const recognitionListeningRef = useRef(false);
  const [destinationSlug, setDestinationSlug] = useState(readDestinationSlug);
  const activeDestination = getDestinationBySlug(destinationSlug);
  const [showPayment, setShowPayment] = useState(false);
  const [filters, setFilters] = useState(() => getFiltersForDestination(activeDestination));
  const [heroPrompt, setHeroPrompt] = useState(
    activeDestination?.heroPrompt || defaultHeroPrompt
  );
  const [hotels, setHotels] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [hotelsLoading, setHotelsLoading] = useState(true);
  const [hotelsError, setHotelsError] = useState("");
  const [selectedHotel, setSelectedHotel] = useState(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [detailsError, setDetailsError] = useState("");
  const [aiSummary, setAiSummary] = useState(defaultAiSummary);
  const [aiRecommendations, setAiRecommendations] = useState([]);
  const [aiMode, setAiMode] = useState("preview");
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState("");
  const [chatOpen, setChatOpen] = useState(false);
  const [chatMessages, setChatMessages] = useState(initialChatMessages);
  const [chatInput, setChatInput] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState("");
  const [voiceSupported, setVoiceSupported] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [isVoiceSpeaking, setIsVoiceSpeaking] = useState(false);
  const [voiceStatus, setVoiceStatus] = useState("Voice assistant is off.");
  const [authMode, setAuthMode] = useState("login");
  const [authForm, setAuthForm] = useState({
    name: "",
    email: "",
    password: "",
    phone: "",
  });
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState("");
  const [resetStep, setResetStep] = useState("request");
  const [resetForm, setResetForm] = useState({
    email: "",
    code: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [resetLoading, setResetLoading] = useState(false);
  const [resetMessage, setResetMessage] = useState("");
  const [resetError, setResetError] = useState("");
  const [googleConfig, setGoogleConfig] = useState({
    clientId: "",
    enabled: false,
  });
  const [token, setToken] = useState(() => localStorage.getItem("aibnb_token") || "");
  const [user, setUser] = useState(() => {
    const value = localStorage.getItem("aibnb_user");
    return value ? JSON.parse(value) : null;
  });
  const [bookings, setBookings] = useState([]);
  const [bookingsLoading, setBookingsLoading] = useState(false);
  const [bookingMessage, setBookingMessage] = useState("");
  const [bookingError, setBookingError] = useState("");
  const [cancelBookingTarget, setCancelBookingTarget] = useState(null);
  const [cancelReason, setCancelReason] = useState(cancellationReasonOptions[0]);
  const [cancelReasonNotes, setCancelReasonNotes] = useState("");
  const [cancelLoading, setCancelLoading] = useState(false);
  const [bookingForm, setBookingForm] = useState({
    roomId: "",
    guests: 2,
    specialRequests: "",
    ...getDefaultDates(),
  });

  const recommendationCards = hotels.filter((hotel) => hotel.isFeatured).slice(0, 3);
  const selectedRoom = selectedHotel?.rooms.find((room) => room._id === bookingForm.roomId);
  const destinationHotelCount = hotels.length;
  const destinationRoomCount = hotels.reduce(
    (total, hotel) => total + Number(hotel.availableRooms || 0),
    0
  );
  const destinationPriceFrom =
    hotels.length > 0
      ? Math.min(...hotels.map((hotel) => Number(hotel.priceRange?.minPrice || 0)).filter(Boolean))
      : 0;

  const scrollToSelectedHotel = () => {
    const detailPanel = detailPanelRef.current;

    if (!detailPanel) {
      return;
    }

    const navOffset = navRef.current?.offsetHeight || 0;
    const top = detailPanel.getBoundingClientRect().top + window.scrollY - navOffset - 24;

    window.scrollTo({
      top: Math.max(top, 0),
      behavior: "smooth",
    });
  };

  const handleHotelSelect = (hotelId, options = {}) => {
    loadHotelDetails(hotelId, options);
  };

  const syncAuthState = (authData) => {
    setToken(authData.token);
    setUser(authData);
    localStorage.setItem("aibnb_token", authData.token);
    localStorage.setItem("aibnb_user", JSON.stringify(authData));
  };

  const clearAuthState = () => {
    setToken("");
    setUser(null);
    setBookings([]);
    localStorage.removeItem("aibnb_token");
    localStorage.removeItem("aibnb_user");
  };

  const resetForgotPasswordState = (email = "") => {
    setResetStep("request");
    setResetForm({
      email,
      code: "",
      newPassword: "",
      confirmPassword: "",
    });
    setResetMessage("");
    setResetError("");
  };

  const loadAiRecommendations = async (nextFilters = filters, nextPrompt = heroPrompt) => {
    setAiLoading(true);
    setAiError("");

    try {
      const response = await getAiRecommendations({
        budget: nextFilters.maxPrice || nextFilters.minPrice || "",
        location: nextFilters.city,
        preferences: nextPrompt,
      });

      const normalised = normaliseRecommendationPayload(response.data);
      setAiSummary(normalised.summary);
      setAiRecommendations(normalised.recommendations);
      setAiMode(normalised.mode);
    } catch (error) {
      setAiError(error.message);
    } finally {
      setAiLoading(false);
    }
  };

  const loadHotels = async (nextFilters = filters) => {
    setHotelsLoading(true);
    setHotelsError("");

    try {
      const response = await getHotels(nextFilters);

      startTransition(() => {
        setHotels(response.data);
        setPagination(response.pagination);
      });

      if (response.data.length > 0) {
        const activeId = selectedHotel?.hotel?._id;
        const matchingHotel = response.data.find((hotel) => hotel._id === activeId);

        if (!activeId || !matchingHotel) {
          await loadHotelDetails(response.data[0]._id);
        }
      } else {
        setSelectedHotel(null);
      }
    } catch (error) {
      setHotelsError(error.message);
    } finally {
      setHotelsLoading(false);
    }
  };

  const loadHotelDetails = async (hotelId, options = {}) => {
    pendingHotelScrollRef.current = Boolean(options.shouldScroll);
    setDetailsLoading(true);
    setDetailsError("");

    try {
      const response = await getHotelDetails(hotelId);
      setSelectedHotel(response.data);

      const firstRoom = response.data.rooms[0];
      setBookingForm((current) => ({
        ...current,
        roomId: firstRoom?._id || "",
      }));

      return response.data;
    } catch (error) {
      pendingHotelScrollRef.current = false;
      setDetailsError(error.message);
      return null;
    } finally {
      setDetailsLoading(false);
    }
  };

  const loadBookings = async (activeToken = token) => {
    if (!activeToken) return;

    setBookingsLoading(true);

    try {
      const response = await getMyBookings(activeToken);
      setBookings(response.data);
    } catch (error) {
      setBookingError(error.message);
    } finally {
      setBookingsLoading(false);
    }
  };

  const clearVoiceCommandWindow = () => {
    if (voiceCommandTimeoutRef.current) {
      window.clearTimeout(voiceCommandTimeoutRef.current);
      voiceCommandTimeoutRef.current = null;
    }

    waitingForWakeCommandRef.current = false;
  };

  const clearRecognitionRestartTimeout = () => {
    if (recognitionRestartTimeoutRef.current) {
      window.clearTimeout(recognitionRestartTimeoutRef.current);
      recognitionRestartTimeoutRef.current = null;
    }
  };

  const scheduleRecognitionRestart = (delay = 450) => {
    clearRecognitionRestartTimeout();
    recognitionRestartTimeoutRef.current = window.setTimeout(() => {
      recognitionRestartTimeoutRef.current = null;
      if (voiceEnabledRef.current && shouldRestartRecognitionRef.current) {
        startVoiceAssistant();
      }
    }, delay);
  };

  const setVoiceAssistantEnabled = (enabled) => {
    voiceEnabledRef.current = enabled;
    setVoiceEnabled(enabled);
  };

  const speakAssistantReply = (text) => {
    if (!voiceEnabledRef.current || !("speechSynthesis" in window)) {
      return;
    }

    const spokenText = String(text)
      .replace(/\s+/g, " ")
      .replace(/FOLLOW_UPS:.*/i, "")
      .trim()
      .slice(0, 260);

    if (!spokenText) {
      return;
    }

    setIsVoiceSpeaking(false);
    stopRequestedRef.current = false;
    window.speechSynthesis.cancel();

    if (recognitionRef.current) {
      shouldRestartRecognitionRef.current = false;
      resumeVoiceAfterSpeechRef.current = voiceEnabledRef.current;
      recognitionListeningRef.current = false;
      recognitionRef.current.stop();
    }

    setVoiceStatus("AI BNB is replying...");
    setIsVoiceSpeaking(true);

    const utterance = new SpeechSynthesisUtterance(spokenText);
    const availableVoices = window.speechSynthesis.getVoices();
    const preferredVoice =
      availableVoices.find((voice) => /en-IN/i.test(voice.lang)) ||
      availableVoices.find((voice) => /en-GB|en-US/i.test(voice.lang)) ||
      availableVoices[0];

    utterance.lang = "en-IN";
    utterance.voice = preferredVoice || null;
    utterance.rate = 1;
    utterance.pitch = 1.03;
    utterance.onend = () => {
      setIsVoiceSpeaking(false);
      if (stopRequestedRef.current) {
        stopRequestedRef.current = false;
        return;
      }
      if (voiceEnabledRef.current) {
        setVoiceStatus('Listening for "Hey AI BNB"...');
        if (resumeVoiceAfterSpeechRef.current) {
          resumeVoiceAfterSpeechRef.current = false;
          startVoiceAssistant();
        }
      }
    };
    utterance.onerror = () => {
      setIsVoiceSpeaking(false);
      if (stopRequestedRef.current) {
        stopRequestedRef.current = false;
        return;
      }
      if (voiceEnabledRef.current) {
        setVoiceStatus('Listening for "Hey AI BNB"...');
      }
    };

    window.speechSynthesis.resume();
    window.speechSynthesis.speak(utterance);
  };

  const appendAssistantMessage = ({
    content,
    suggestions = [],
    mode = aiMode,
    speak = true,
  }) => {
    setChatMessages((current) => [
      ...current,
      {
        role: "assistant",
        content,
        suggestions,
        mode,
      },
    ]);

    if (speak) {
      speakAssistantReply(content);
    }
  };

  const getMatchedHotelFromMessage = (messageText) => {
    const normalizedMessage = normaliseSearchText(messageText);

    if (selectedHotel && selectedHotelPattern.test(normalizedMessage)) {
      return selectedHotel.hotel;
    }

    return (
      hotels.find((hotel) =>
        normalizedMessage.includes(normaliseSearchText(hotel.name))
      ) || null
    );
  };

  const getHotelContextForMessage = async (messageText, options = {}) => {
    const matchedHotel = getMatchedHotelFromMessage(messageText);

    if (matchedHotel) {
      if (selectedHotel?.hotel?._id === matchedHotel._id) {
        return {
          hotel: matchedHotel,
          details: selectedHotel,
        };
      }

      const details = await loadHotelDetails(matchedHotel._id, options);
      return {
        hotel: matchedHotel,
        details,
      };
    }

    if (selectedHotel) {
      return {
        hotel: selectedHotel.hotel,
        details: selectedHotel,
      };
    }

    return {
      hotel: null,
      details: null,
    };
  };

  const maybeHandleChatBooking = async (messageText) => {
    if (!bookingIntentPattern.test(messageText)) {
      return {
        handled: false,
      };
    }

    const { hotel, details } = await getHotelContextForMessage(messageText, {
      shouldScroll: true,
    });

    if (!hotel || !details) {
      return {
        handled: true,
        content:
          "Booking start karne ke liye hotel choose karna hoga. Kisi hotel ka naam likho ya pehle destination/hotel card open karo.",
        suggestions: ["Book the selected hotel", "Show Nainital stays", "Find budget rooms"],
      };
    }

    const guests = parseGuestsFromMessage(messageText) || Number(bookingForm.guests || 2);
    const room = [...details.rooms]
      .filter((item) => item.availableRooms > 0 && guests <= item.maxGuests)
      .sort((a, b) => a.pricePerNight - b.pricePerNight)[0];

    if (!room) {
      return {
        handled: true,
        content: `${hotel.name} me abhi aapke request ke hisaab se koi room available nahi mila. Dusra room type ya dusra hotel try karte hain.`,
        suggestions: ["Show other room types", "Find another hotel", "Compare nearby stays"],
      };
    }

    setBookingForm((current) => ({
      ...current,
      roomId: room._id,
      guests,
    }));
    setBookingError("");
    setBookingMessage("");

    if (!token) {
      window.location.hash = "#account";

      return {
        handled: true,
        content: `${hotel.name} ka ${room.roomType} ${guests} guests ke liye ready hai. Booking complete karne ke liye pehle login karo, phir chat me dubara "book this hotel" bolo ya direct payment open kar lo.`,
        suggestions: ["Login and book this stay", "Show booking details", "Pick another hotel"],
      };
    }

    setShowPayment(true);

    return {
      handled: true,
      content: `${hotel.name} ka ${room.roomType} select kar diya hai. Payment window khul rahi hai, wahan se booking complete kar do.`,
      suggestions: ["Proceed with payment", "Change room type", "Update guest count"],
    };
  };

  const processVoiceTranscript = async (transcript) => {
    const cleanedTranscript = String(transcript).trim();

    if (!cleanedTranscript) {
      return;
    }

    if (voiceStopPattern.test(cleanedTranscript)) {
      stopVoiceAssistant();
      return;
    }

    const directCommand = cleanedTranscript.replace(wakePhrasePattern, "").trim();

    if (wakePhrasePattern.test(cleanedTranscript) && directCommand) {
      clearVoiceCommandWindow();
      setVoiceStatus("Processing your request...");
      await sendChatMessage(directCommand, { fromVoice: true });
      return;
    }

    if (wakePhrasePattern.test(cleanedTranscript)) {
      clearVoiceCommandWindow();
      waitingForWakeCommandRef.current = true;
      setVoiceStatus("Wake phrase heard. Boliye, main sun raha hoon...");
      speakAssistantReply("Yes, I am listening.");

      voiceCommandTimeoutRef.current = window.setTimeout(() => {
        clearVoiceCommandWindow();
        if (voiceEnabledRef.current) {
          setVoiceStatus('Listening for "Hey AI BNB"...');
        }
      }, 8000);
      return;
    }

    if (waitingForWakeCommandRef.current) {
      clearVoiceCommandWindow();
      setVoiceStatus("Processing your request...");
      await sendChatMessage(cleanedTranscript, { fromVoice: true });
    }
  };

  const startVoiceAssistant = () => {
    const SpeechRecognition = getSpeechRecognitionCtor();

    if (!SpeechRecognition || !voiceEnabledRef.current) {
      return;
    }

    if (recognitionListeningRef.current) {
      return;
    }

    if (!recognitionRef.current) {
      const recognition = new SpeechRecognition();
      recognition.lang = "en-IN";
      recognition.interimResults = false;
      recognition.continuous = true;

      recognition.onresult = async (event) => {
        const latest = event.results[event.results.length - 1];
        const transcript = latest?.[0]?.transcript || "";
        await processVoiceTranscript(transcript);
      };

      recognition.onerror = (event) => {
        recognitionListeningRef.current = false;

        if (stopRequestedRef.current || !voiceEnabledRef.current) {
          return;
        }

        if (event.error === "not-allowed" || event.error === "service-not-allowed") {
          setVoiceAssistantEnabled(false);
          shouldRestartRecognitionRef.current = false;
          clearRecognitionRestartTimeout();
        } else if (transientRecognitionErrors.has(event.error)) {
          if (recognitionRef.current === recognition) {
            recognitionRef.current = null;
          }
          scheduleRecognitionRestart();
        } else if (event.error !== "no-speech" && event.error !== "audio-capture") {
          if (recognitionRef.current === recognition) {
            recognitionRef.current = null;
          }
          scheduleRecognitionRestart(650);
        }

        setVoiceStatus(getVoiceRecognitionStatus(event.error));
      };

      recognition.onend = () => {
        recognitionListeningRef.current = false;

        if (recognitionRef.current !== recognition) {
          return;
        }

        if (voiceEnabledRef.current && shouldRestartRecognitionRef.current) {
          try {
            clearRecognitionRestartTimeout();
            recognition.start();
            recognitionListeningRef.current = true;
            setVoiceStatus('Listening for "Hey AI BNB"...');
          } catch (error) {
            recognitionRef.current = null;
            scheduleRecognitionRestart();
            setVoiceStatus("Voice reconnect ho rahi hai...");
          }
        }
      };

      recognitionRef.current = recognition;
    }

    shouldRestartRecognitionRef.current = true;
    clearRecognitionRestartTimeout();

    try {
      recognitionRef.current.start();
      recognitionListeningRef.current = true;
      setVoiceStatus('Listening for "Hey AI BNB"...');
    } catch (error) {
      recognitionListeningRef.current = false;
      if (String(error?.message || "").includes("start")) {
        scheduleRecognitionRestart(300);
      } else {
        recognitionRef.current = null;
        setVoiceStatus("Voice assistant start nahi ho paaya.");
      }
    }
  };

  const stopVoiceAssistant = () => {
    setVoiceAssistantEnabled(false);
    clearVoiceCommandWindow();
    clearRecognitionRestartTimeout();
    shouldRestartRecognitionRef.current = false;
    waitingForWakeCommandRef.current = false;
    resumeVoiceAfterSpeechRef.current = false;
    stopRequestedRef.current = true;
    recognitionListeningRef.current = false;
    setIsVoiceSpeaking(false);

    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }

    if (recognitionRef.current) {
      const activeRecognition = recognitionRef.current;
      recognitionRef.current = null;
      activeRecognition.stop();
    }

    setVoiceStatus("Voice assistant is off.");
  };

  const startManualVoiceCapture = () => {
    const SpeechRecognition = getSpeechRecognitionCtor();

    if (!SpeechRecognition) {
      setVoiceStatus("Voice input ke liye Chrome ya Edge use karo.");
      return;
    }

    setVoiceAssistantEnabled(true);
    setChatOpen(true);
    setChatError("");
    clearVoiceCommandWindow();
    clearRecognitionRestartTimeout();
    shouldRestartRecognitionRef.current = false;
    recognitionListeningRef.current = false;
    setIsVoiceSpeaking(false);

    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }

    if (recognitionRef.current) {
      recognitionRef.current.stop();
    }

    const recognition = new SpeechRecognition();
    recognition.lang = "en-IN";
    recognition.interimResults = false;
    recognition.continuous = false;
    setVoiceStatus("Listening now... bolo.");

    recognition.onresult = async (event) => {
      const transcript = event.results[0]?.[0]?.transcript || "";
      if (!transcript.trim()) {
        setVoiceStatus("Kuch sunai nahi diya. Dubara try karo.");
        return;
      }

      setVoiceStatus("Processing your request...");
      await sendChatMessage(transcript, { fromVoice: true });
    };

    recognition.onerror = (event) => {
      if (stopRequestedRef.current || !voiceEnabledRef.current) {
        return;
      }

      setVoiceStatus(
        event.error === "not-allowed" || event.error === "service-not-allowed"
          ? "Microphone permission do, tab voice assistant kaam karega."
          : event.error === "audio-capture"
          ? "Microphone detect nahi hua. Mic connect karke phir try karo."
          : "Voice command capture nahi hua. Dubara try karo."
      );
    };

    recognition.onend = () => {
      if (voiceEnabledRef.current) {
        startVoiceAssistant();
      }
    };

    try {
      recognition.start();
    } catch (error) {
      setVoiceStatus("Voice input start nahi ho paaya.");
    }
  };

  const toggleVoiceAssistant = () => {
    if (!voiceSupported) {
      setVoiceStatus("Voice assistant ke liye Chrome ya Edge browser use karo.");
      return;
    }

    const nextEnabled = !voiceEnabledRef.current;
    setVoiceAssistantEnabled(nextEnabled);
    setChatOpen(true);

    if (nextEnabled) {
      startVoiceAssistant();
    } else {
      stopVoiceAssistant();
    }
  };

  const sendChatMessage = async (messageText, options = {}) => {
    const trimmed = messageText.trim();

    if (!trimmed || chatLoading) return;

    const nextMessages = [...chatMessages, { role: "user", content: trimmed }];
    setChatMessages(nextMessages);
    setChatInput("");
    setChatLoading(true);
    setChatError("");
    setChatOpen(true);

    try {
      const bookingResult = await maybeHandleChatBooking(trimmed);

      if (bookingResult.handled) {
        appendAssistantMessage({
          content: bookingResult.content,
          suggestions: bookingResult.suggestions,
          speak: options.fromVoice !== false,
        });
        return;
      }

      const { hotel } = await getHotelContextForMessage(trimmed);
      const response = await chatWithAi({
        messages: nextMessages,
        selectedHotelId: hotel?._id || selectedHotel?.hotel?._id,
      });

      appendAssistantMessage({
        content: response.data.reply,
        suggestions: response.data.suggestions || [],
        mode: response.data.mode,
        speak: options.fromVoice !== false,
      });
    } catch (error) {
      setChatError(error.message);
      appendAssistantMessage({
        content:
          "The concierge could not answer right now. Please try again in a moment.",
        suggestions: conciergePrompts,
        speak: options.fromVoice !== false,
      });
    } finally {
      setChatLoading(false);
    }
  };

  useEffect(() => {
    const handlePopState = () => {
      setDestinationSlug(readDestinationSlug());
    };

    window.addEventListener("popstate", handlePopState);

    return () => {
      window.removeEventListener("popstate", handlePopState);
    };
  }, []);

  useEffect(() => {
    const nextFilters = getFiltersForDestination(activeDestination);
    const nextPrompt = activeDestination?.heroPrompt || defaultHeroPrompt;

    setFilters(nextFilters);
    setHeroPrompt(nextPrompt);
    setBookingMessage("");
    setBookingError("");
    setSelectedHotel(null);

    const bootstrap = async () => {
      await Promise.all([loadHotels(nextFilters), loadAiRecommendations(nextFilters, nextPrompt)]);
    };

    bootstrap();
  }, [destinationSlug]);

  useEffect(() => {
    setVoiceSupported(Boolean(getSpeechRecognitionCtor()));
  }, []);

  useEffect(() => {
    voiceEnabledRef.current = voiceEnabled;
  }, [voiceEnabled]);

  useEffect(() => {
    if (!selectedHotel || !pendingHotelScrollRef.current) {
      return undefined;
    }

    pendingHotelScrollRef.current = false;

    const frameId = window.requestAnimationFrame(() => {
      scrollToSelectedHotel();
    });

    return () => window.cancelAnimationFrame(frameId);
  }, [selectedHotel]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const authToken = params.get("authToken");
    const authErrorMessage = params.get("authError");

    if (authToken) {
      setToken(authToken);
      localStorage.setItem("aibnb_token", authToken);
      params.delete("authToken");
      params.delete("authProvider");
      const nextUrl = `${window.location.pathname}${
        params.toString() ? `?${params.toString()}` : ""
      }`;
      window.history.replaceState({}, "", nextUrl);
    }

    if (authErrorMessage) {
      setAuthError(authErrorMessage);
      params.delete("authError");
      const nextUrl = `${window.location.pathname}${
        params.toString() ? `?${params.toString()}` : ""
      }`;
      window.history.replaceState({}, "", nextUrl);
    }
  }, []);

  useEffect(() => {
    return () => {
      clearVoiceCommandWindow();
      clearRecognitionRestartTimeout();
      shouldRestartRecognitionRef.current = false;
      waitingForWakeCommandRef.current = false;
      resumeVoiceAfterSpeechRef.current = false;
      recognitionListeningRef.current = false;

      if ("speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }

      if (recognitionRef.current) {
        const activeRecognition = recognitionRef.current;
        recognitionRef.current = null;
        activeRecognition.stop();
      }
    };
  }, []);

  useEffect(() => {
    const fetchGoogleConfig = async () => {
      try {
        const response = await getGoogleConfig();
        setGoogleConfig(response.data);
      } catch (error) {
        setGoogleConfig({
          clientId: "",
          enabled: false,
        });
      }
    };

    fetchGoogleConfig();
  }, []);

  useEffect(() => {
    if (!token) return;

    const hydrateUser = async () => {
      try {
        const response = await getProfile(token);
        const safeUser = {
          ...response.data,
          token,
        };
        setUser(safeUser);
        localStorage.setItem("aibnb_user", JSON.stringify(safeUser));
        await loadBookings(token);
      } catch (error) {
        clearAuthState();
      }
    };

    hydrateUser();
  }, [token]);

  const submitSearch = async (event) => {
    event.preventDefault();
    await Promise.all([loadHotels(filters), loadAiRecommendations(filters, heroPrompt)]);
  };

  const submitAuth = async (event) => {
    event.preventDefault();
    setAuthLoading(true);
    setAuthError("");

    try {
      const response =
        authMode === "register"
          ? await registerUser(authForm)
          : await loginUser({
              email: authForm.email,
              password: authForm.password,
            });

      syncAuthState(response.data);
      setAuthForm({
        name: "",
        email: "",
        password: "",
        phone: "",
      });
      setAuthMode("login");
    } catch (error) {
      setAuthError(error.message);
    } finally {
      setAuthLoading(false);
    }
  };

  const submitForgotPassword = async (event) => {
    event.preventDefault();
    setResetLoading(true);
    setResetError("");
    setResetMessage("");

    try {
      if (resetStep === "request") {
        const response = await requestPasswordReset({
          email: resetForm.email,
        });

        setResetMessage(response.message);
        setResetStep("verify");
      } else {
        if (resetForm.newPassword !== resetForm.confirmPassword) {
          throw new Error("New password and confirm password must match.");
        }

        const response = await resetPassword({
          email: resetForm.email,
          code: resetForm.code,
          newPassword: resetForm.newPassword,
        });

        setResetMessage(response.message);
        setAuthMode("login");
        setAuthForm((current) => ({
          ...current,
          email: resetForm.email,
          password: "",
        }));
        resetForgotPasswordState(resetForm.email);
      }
    } catch (error) {
      setResetError(error.message);
    } finally {
      setResetLoading(false);
    }
  };

  const submitBooking = async (event) => {
    event.preventDefault();

    if (!token) {
      setBookingError("Login or create an account to confirm a booking.");
      return;
    }

    setBookingError("");
    setBookingMessage("");
    setShowPayment(true);
  };

  const handlePaymentComplete = async (paymentData) => {
    try {
      const response = await createPaymentBooking(token, {
        roomId: bookingForm.roomId,
        checkIn: bookingForm.checkIn,
        checkOut: bookingForm.checkOut,
        guests: Number(bookingForm.guests),
        specialRequests: bookingForm.specialRequests,
        paymentStatus: paymentData.paymentStatus,
        amount: paymentData.amount
      });

      setBookingMessage(response.message);
      setBookingForm((current) => ({
        ...current,
        guests: 2,
        specialRequests: "",
        ...getDefaultDates(),
      }));
      await Promise.all([loadHotelDetails(selectedHotel.hotel._id), loadBookings()]);
      return response;
    } catch (error) {
      setBookingError(error.message);
      throw error;
    }
  };

  const resetCancellationDialog = () => {
    setCancelBookingTarget(null);
    setCancelReason(cancellationReasonOptions[0]);
    setCancelReasonNotes("");
    setCancelLoading(false);
  };

  const openCancelBookingDialog = (booking) => {
    setCancelBookingTarget(booking);
    setCancelReason(cancellationReasonOptions[0]);
    setCancelReasonNotes("");
  };

  const handleCancelBooking = async () => {
    if (!token || !cancelBookingTarget) return;

    setCancelLoading(true);

    try {
      const reason =
        cancelReason === "Other" && cancelReasonNotes.trim()
          ? `Other: ${cancelReasonNotes.trim()}`
          : cancelReason;

      await updateBookingStatus(token, cancelBookingTarget._id, {
        status: "cancelled",
        paymentStatus: "refunded",
        cancellationReason: reason,
      });
      await loadBookings();
      resetCancellationDialog();
    } catch (error) {
      setBookingError(error.message || "Failed to cancel booking");
      setCancelLoading(false);
    }
  };

  const checkInDate = new Date(bookingForm.checkIn);
  const checkOutDate = new Date(bookingForm.checkOut);
  const nights = Math.max(Math.ceil((checkOutDate - checkInDate) / (1000 * 60 * 60 * 24)), 1);
  const computedPrice = selectedRoom ? selectedRoom.pricePerNight * nights : 0;

  return (
    <div className="site-shell">
      {showPayment && selectedHotel && selectedRoom && (
        <Suspense
          fallback={
            <div className="payment-overlay">
              <div className="payment-card">
                <p>Loading payment experience...</p>
              </div>
            </div>
          }
        >
          <PaymentPage
            bookingDetails={bookingForm}
            selectedHotel={selectedHotel}
            selectedRoom={selectedRoom}
            totalPrice={computedPrice}
            onCancel={() => setShowPayment(false)}
            onComplete={handlePaymentComplete}
          />
        </Suspense>
      )}
      <header className="reference-nav" ref={navRef}>
        <div className="nav-brand">
          <a href={window.location.pathname}>
            <span>AI BNB</span>
          </a>
          <small>
            {activeDestination
              ? `${activeDestination.title} stays, activities, and booking`
              : "Luxury escapes, guided by AI"}
          </small>
        </div>

        <nav className="nav-links">
          {activeDestination ? (
            <>
              <a href={window.location.pathname}>Home</a>
              <a href="#destination-stays">Hotels</a>
              <a href="#destination-booking">Booking</a>
            </>
          ) : (
            <>
              <a href="#discover">Hotels</a>
              <a href="#destinations">Destinations</a>
              <a href="#booking">Booking</a>
            </>
          )}
          <a href="#account">Account</a>
        </nav>

        <div className="nav-actions">
          {user ? <span className="nav-user">Hi, {user.name.split(" ")[0]}</span> : null}
          <button
            type="button"
            className="icon-button"
            onClick={() => setChatOpen((current) => !current)}
            aria-label="Open concierge"
          >
            ✦
          </button>
          {user ? (
            <button type="button" className="icon-button ghost" onClick={clearAuthState}>
              Logout
            </button>
          ) : (
            <button type="button" className="icon-button ghost" onClick={() => setChatOpen(true)}>
              Ask AI
            </button>
          )}
        </div>
      </header>

      <main className="page-layout">
        {activeDestination ? (
          <>
            <motion.section
              initial={{opacity: 0, y: 20}}
              animate={{opacity: 1, y: 0}}
              className="destination-hero"
            >
              <div
                className="destination-hero-background"
                style={{
                  backgroundImage: `linear-gradient(180deg, rgba(8, 18, 18, 0.2), rgba(9, 9, 11, 0.92) 84%), url(${activeDestination.image})`,
                }}
              />
              <div className="destination-hero-content">
                <div className="destination-copy-stack">
                  <p className="section-tag light">{activeDestination.eyebrow}</p>
                  <h1>{activeDestination.title}</h1>
                  <p>{activeDestination.overview}</p>
                  <div className="destination-stat-row">
                    <div className="destination-stat-card">
                      <span>Hotels available</span>
                      <strong>{destinationHotelCount}</strong>
                    </div>
                    <div className="destination-stat-card">
                      <span>Rooms available</span>
                      <strong>{destinationRoomCount}</strong>
                    </div>
                    <div className="destination-stat-card">
                      <span>Starting price</span>
                      <strong>{destinationPriceFrom ? `Rs. ${destinationPriceFrom}` : "Updating"}</strong>
                    </div>
                  </div>
                </div>

                <aside className="destination-hero-panel">
                  <span className="section-tag">Trip Snapshot</span>
                  <h3>{activeDestination.bestFor}</h3>
                  <p>{activeDestination.travelWindow}</p>
                  <div className="destination-hero-actions">
                    <button
                      type="button"
                      className="primary-cta"
                      onClick={() => {
                        const nextFilters = getFiltersForDestination(activeDestination);
                        setFilters(nextFilters);
                        loadHotels(nextFilters);
                        loadAiRecommendations(nextFilters, activeDestination.heroPrompt);
                        window.location.hash = "#destination-stays";
                      }}
                    >
                      View stays
                    </button>
                    <button type="button" className="text-button" onClick={() => setChatOpen(true)}>
                      Ask concierge
                    </button>
                  </div>
                </aside>
              </div>
            </motion.section>

            <section className="destination-showcase">
              <article className="reference-section light">
                <div className="section-heading center">
                  <div>
                    <p className="section-tag">What To Explore</p>
                    <h2>{activeDestination.title} experiences</h2>
                  </div>
                </div>

                <div className="destination-explore-grid">
                  {activeDestination.exploreSpots.map((spot) => (
                    <article key={spot.name} className="destination-explore-card">
                      <strong>{spot.name}</strong>
                      <p>{spot.detail}</p>
                    </article>
                  ))}
                </div>
              </article>

              <article className="reference-section" id="destination-stays">
                <div className="section-heading center">
                  <div>
                    <p className="section-tag">Stay & Book</p>
                    <h2>{activeDestination.title} hotels with live room availability</h2>
                  </div>
                </div>

                {aiError ? <p className="inline-banner error">{aiError}</p> : null}
                {hotelsError ? <p className="inline-banner error">{hotelsError}</p> : null}

                <div className="destination-hotel-grid">
                  {hotels.map((hotel) => (
                    <article
                      key={hotel._id}
                      className={`destination-hotel-card ${
                        selectedHotel?.hotel?._id === hotel._id ? "is-active" : ""
                      }`}
                    >
                      <img src={hotel.images[0]} alt={hotel.name} />
                      <div className="destination-hotel-copy">
                        <div>
                          <strong>{hotel.name}</strong>
                          <p>
                            {hotel.locationText} · {hotel.city}
                          </p>
                        </div>
                        <div className="destination-hotel-meta">
                          <span>{hotel.roomTypes || 0} room types</span>
                          <span>{hotel.availableRooms || 0} rooms available</span>
                          <span>{formatHotelStartingPrice(hotel)}</span>
                        </div>
                        {hotel.contact ? (
                          <div className="hotel-contact-block">
                            {hotel.contact.receptionPhone ? (
                              <a href={getDialHref(hotel.contact.receptionPhone)}>
                                Reception: {hotel.contact.receptionPhone}
                              </a>
                            ) : null}
                            {hotel.contact.email ? (
                              <a href={`mailto:${hotel.contact.email}`}>{hotel.contact.email}</a>
                            ) : null}
                            {hotel.contact.sourceUrl ? (
                              <a
                                href={hotel.contact.sourceUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="hotel-source-link"
                              >
                                Official source
                              </a>
                            ) : null}
                          </div>
                        ) : null}
                        {hotel.listingNote ? (
                          <p className="hotel-listing-note">{hotel.listingNote}</p>
                        ) : null}
                        <button
                          type="button"
                          className="primary-cta wide"
                          onClick={() => handleHotelSelect(hotel._id, { shouldScroll: true })}
                        >
                          Book now
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              </article>
            </section>
          </>
        ) : (
          <>
            <motion.section initial={{opacity: 0, y: 20}} animate={{opacity: 1, y: 0}} className="hero-reference">
              <div className="hero-background" />
              <div className="hero-content">
                <p className="section-tag light">Curated Sanctuary Excellence</p>
                <h1>
                  Where would you
                  <br />
                  like to escape?
                </h1>

                <form className="hero-searchbar" onSubmit={submitSearch}>
                  <div className="hero-search-main">
                    <span className="sparkle">✦</span>
                    <input
                      value={heroPrompt}
                      onChange={(event) => setHeroPrompt(event.target.value)}
                      placeholder="Find me a cozy luxury stay with fast Wi-Fi and sunset views..."
                    />
                  </div>

                  <div className="hero-filter-row">
                    <input
                      list="city-list"
                      placeholder="City"
                      value={filters.city}
                      onChange={(event) =>
                        setFilters((current) => ({ ...current, city: event.target.value }))
                      }
                    />
                    <datalist id="city-list">
                      {cityOptions.map((city) => (
                        <option key={city} value={city} />
                      ))}
                    </datalist>
                    <input
                      type="number"
                      placeholder="Max budget"
                      value={filters.maxPrice}
                      onChange={(event) =>
                        setFilters((current) => ({ ...current, maxPrice: event.target.value }))
                      }
                    />
                    <select
                      value={filters.rating}
                      onChange={(event) =>
                        setFilters((current) => ({ ...current, rating: event.target.value }))
                      }
                    >
                      <option value="">Any rating</option>
                      <option value="4">4+</option>
                      <option value="4.5">4.5+</option>
                    </select>
                    <button type="submit" className="primary-cta">
                      Search AI
                    </button>
                  </div>
                </form>

                <div className="hero-pills">
                  {cityOptions.slice(0, 4).map((city) => (
                    <button
                      key={city}
                      type="button"
                      onClick={() => {
                        const nextFilters = { ...filters, city };
                        setFilters(nextFilters);
                        loadHotels(nextFilters);
                        loadAiRecommendations(nextFilters, heroPrompt);
                      }}
                    >
                      {city}
                    </button>
                  ))}
                </div>
              </div>

              <aside className="assistant-preview">
                <div className="assistant-head">
                  <div>
                    <strong>Sanctuary Assistant</strong>
                    <span>{aiMode === "live" ? "Gemini live" : "Gemini preview mode"}</span>
                  </div>
                  <button type="button" onClick={() => setChatOpen(true)}>
                    Open
                  </button>
                </div>

                <p>{aiLoading ? "Generating recommendations..." : aiSummary}</p>

                <div className="assistant-mini-list">
                  {(aiRecommendations.length > 0 ? aiRecommendations : recommendationCards).slice(0, 3).map(
                    (item) => (
                      <button
                        type="button"
                        key={item.hotelName || item._id}
                        className="assistant-mini-card"
                        onClick={() => {
                          const hotelId =
                            hotels.find((hotel) => hotel.name === item.hotelName)?._id || item._id;

                          if (hotelId) {
                            handleHotelSelect(hotelId, { shouldScroll: true });
                          }

                          setChatOpen(true);
                        }}
                      >
                        <strong>{item.hotelName || item.name}</strong>
                        <span>{item.city || item.locationText || "AI BNB Pick"}</span>
                      </button>
                    )
                  )}
                </div>
              </aside>
            </motion.section>

            <motion.section initial={{opacity: 0, y: 20}} whileInView={{opacity: 1, y: 0}} viewport={{once: true, amount: 0.2}} className="reference-section" id="discover">
              <div className="section-heading center">
                <div>
                  <p className="section-tag">Curated for You</p>
                  <h2>AI Personal Recommendations</h2>
                </div>
              </div>

              {aiError ? <p className="inline-banner error">{aiError}</p> : null}
              {hotelsError ? <p className="inline-banner error">{hotelsError}</p> : null}

              <div className="recommendation-grid">
                {(recommendationCards.length > 0 ? recommendationCards : hotels.slice(0, 3)).map((hotel) => (
                  <article
                    key={hotel._id}
                    className={`reference-card ${
                      selectedHotel?.hotel?._id === hotel._id ? "is-active" : ""
                    }`}
                    onClick={() => handleHotelSelect(hotel._id, { shouldScroll: true })}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        handleHotelSelect(hotel._id, { shouldScroll: true });
                      }
                    }}
                    role="button"
                    tabIndex={0}
                    aria-label={`Open details for ${hotel.name}`}
                  >
                    <div className="reference-card-media">
                      <img src={hotel.images[0]} alt={hotel.name} />
                      <span className="recommendation-badge">
                        {hotel.isFeatured ? "AI Top Pick" : "Curated"}
                      </span>
                    </div>

                    <div className="reference-card-body">
                      <div>
                        <h3>{hotel.name}</h3>
                        <p>
                          {hotel.city}, {hotel.state}
                        </p>
                      </div>

                      <div className="amenity-row">
                        {hotel.amenities.slice(0, 2).map((amenity) => (
                          <span key={amenity}>{amenity}</span>
                        ))}
                      </div>

                      <div className="reference-card-footer">
                        <strong>Rs. {hotel.priceRange.minPrice}/night</strong>
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            handleHotelSelect(hotel._id, { shouldScroll: true });
                          }}
                        >
                          View Details
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </motion.section>

            <motion.section initial={{opacity: 0, y: 20}} whileInView={{opacity: 1, y: 0}} viewport={{once: true, amount: 0.2}} className="reference-section light" id="destinations">
              <div className="section-heading center">
                <div>
                  <p className="section-tag">Explore</p>
                  <h2>Explore Destinations</h2>
                </div>
              </div>

              <div className="destination-bento">
                {destinationCards.map((card) => (
                  <a
                    key={card.slug}
                    href={getDestinationHref(card.slug)}
                    target="_blank"
                    rel="noreferrer"
                    className={`destination-tile ${card.large ? "destination-large" : ""}`}
                  >
                    <img src={card.image} alt={card.title} />
                    <div className="destination-overlay">
                      <strong>{card.title}</strong>
                      <span>{card.subtitle}</span>
                      <small>Open guide and booking tab</small>
                    </div>
                  </a>
                ))}
              </div>
            </motion.section>

            <motion.section initial={{opacity: 0, y: 20}} whileInView={{opacity: 1, y: 0}} viewport={{once: true, amount: 0.2}} className="experience-grid" id="booking">
              <article className="experience-copy">
                <p className="section-tag">Effortless AI Booking Experience</p>
                <h2>Design-forward booking with a live hotel stack behind it.</h2>
                <ul>
                  <li>Search stays by city, rating, and budget from a live catalog.</li>
                  <li>Use the Gemini concierge to compare hotels and room styles.</li>
                  <li>Open hotel details, pick a room, and confirm bookings instantly.</li>
                </ul>
              </article>

              <article className="experience-widget">
                <div className="experience-widget-head">
                  <strong>Concierge Snapshot</strong>
                  <span>{pagination?.total || hotels.length} live stays</span>
                </div>

                <div className="experience-dialog">
                  <div className="bubble assistant">
                    {aiSummary}
                  </div>
                  <div className="bubble user">
                    {heroPrompt}
                  </div>
                </div>

                <div className="experience-actions">
                  {conciergePrompts.map((prompt) => (
                    <button key={prompt} type="button" onClick={() => sendChatMessage(prompt)}>
                      {prompt}
                    </button>
                  ))}
                </div>
              </article>
            </motion.section>
          </>
        )}

        <section className="detail-layout" id={activeDestination ? "destination-booking" : undefined}>
          <section className="detail-panel" ref={detailPanelRef}>
            <div className="section-heading">
              <div>
                <p className="section-tag">
                  {activeDestination ? `${activeDestination.title} booking` : "Selected Stay"}
                </p>
                <h2>
                  {selectedHotel
                    ? selectedHotel.hotel.name
                    : activeDestination
                    ? `Choose a ${activeDestination.title} stay`
                    : "Choose a stay"}
                </h2>
              </div>
              {pagination ? (
                <span className="meta-pill">
                  {activeDestination
                    ? `${destinationHotelCount} hotels · ${destinationRoomCount} rooms`
                    : `${pagination.total} hotels found`}
                </span>
              ) : null}
            </div>

            {detailsLoading ? <p className="inline-banner muted">Loading stay details...</p> : null}
            {detailsError ? <p className="inline-banner error">{detailsError}</p> : null}

            {selectedHotel ? (
              <div className="detail-stack">
                <div className="detail-hero">
                  <img src={selectedHotel.hotel.images[0]} alt={selectedHotel.hotel.name} />
                  <div className="detail-hero-copy">
                    <span className="rating-pill">
                      {formatHotelRating(selectedHotel.hotel)}
                    </span>
                    <p>{selectedHotel.hotel.description}</p>
                  </div>
                </div>

                <div className="detail-info-grid">
                  <div>
                    <span>Address</span>
                    <strong>{selectedHotel.hotel.address}</strong>
                  </div>
                  <div>
                    <span>Location</span>
                    <strong>{selectedHotel.hotel.locationText}</strong>
                  </div>
                  {selectedHotel.hotel.contact?.receptionPhone ? (
                    <div>
                      <span>Reception</span>
                      <strong>
                        <a href={getDialHref(selectedHotel.hotel.contact.receptionPhone)}>
                          {selectedHotel.hotel.contact.receptionPhone}
                        </a>
                      </strong>
                    </div>
                  ) : null}
                  {selectedHotel.hotel.contact?.reservationsPhone ? (
                    <div>
                      <span>Reservations</span>
                      <strong>
                        <a href={getDialHref(selectedHotel.hotel.contact.reservationsPhone)}>
                          {selectedHotel.hotel.contact.reservationsPhone}
                        </a>
                      </strong>
                    </div>
                  ) : null}
                  {selectedHotel.hotel.contact?.email ? (
                    <div>
                      <span>Email</span>
                      <strong>
                        <a href={`mailto:${selectedHotel.hotel.contact.email}`}>
                          {selectedHotel.hotel.contact.email}
                        </a>
                      </strong>
                    </div>
                  ) : null}
                  {selectedHotel.hotel.contact?.sourceUrl ? (
                    <div>
                      <span>Verified via</span>
                      <strong>
                        <a
                          href={selectedHotel.hotel.contact.sourceUrl}
                          target="_blank"
                          rel="noreferrer"
                        >
                          Official hotel page
                        </a>
                      </strong>
                    </div>
                  ) : null}
                  <div>
                    <span>Policies</span>
                    <strong>{selectedHotel.hotel.policies[0]}</strong>
                  </div>
                  <div>
                    <span>Highlights</span>
                    <strong>{selectedHotel.hotel.amenities.slice(0, 3).join(", ")}</strong>
                  </div>
                </div>
                {selectedHotel.hotel.listingNote ? (
                  <p className="detail-note">{selectedHotel.hotel.listingNote}</p>
                ) : null}

                <div className="detail-amenities">
                  {selectedHotel.hotel.amenities.map((amenity) => (
                    <span key={amenity}>{amenity}</span>
                  ))}
                </div>

                <form className="booking-panel" onSubmit={submitBooking}>
                  <div className="section-heading compact">
                    <div>
                      <p className="section-tag">Reserve</p>
                      <h3>Book this stay</h3>
                    </div>
                  </div>

                  <div className="field-grid two">
                    <label>
                      <span>Room type</span>
                      <select
                        value={bookingForm.roomId}
                        onChange={(event) =>
                          setBookingForm((current) => ({
                            ...current,
                            roomId: event.target.value,
                          }))
                        }
                      >
                        {selectedHotel.rooms.map((room) => (
                          <option key={room._id} value={room._id}>
                            {room.roomType} · Rs. {room.pricePerNight}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label>
                      <span>Guests</span>
                      <input
                        type="number"
                        min="1"
                        max={selectedRoom?.maxGuests || 6}
                        value={bookingForm.guests}
                        onChange={(event) =>
                          setBookingForm((current) => ({
                            ...current,
                            guests: event.target.value,
                          }))
                        }
                      />
                    </label>

                    <label>
                      <span>Check-in</span>
                      <input
                        type="date"
                        value={bookingForm.checkIn}
                        onChange={(event) =>
                          setBookingForm((current) => ({
                            ...current,
                            checkIn: event.target.value,
                          }))
                        }
                      />
                    </label>

                    <label>
                      <span>Check-out</span>
                      <input
                        type="date"
                        value={bookingForm.checkOut}
                        onChange={(event) =>
                          setBookingForm((current) => ({
                            ...current,
                            checkOut: event.target.value,
                          }))
                        }
                      />
                    </label>
                  </div>

                  <label className="full-label">
                    <span>Special requests</span>
                    <textarea
                      rows="3"
                      placeholder="Late check-in, airport pickup, quiet room..."
                      value={bookingForm.specialRequests}
                      onChange={(event) =>
                        setBookingForm((current) => ({
                          ...current,
                          specialRequests: event.target.value,
                        }))
                      }
                    />
                  </label>

                  {selectedRoom ? (
                    <div className="booking-summary-card">
                      <span>{selectedRoom.availableRooms} rooms left</span>
                      <strong>Rs. {selectedRoom.pricePerNight} per night</strong>
                    </div>
                  ) : null}

                  {bookingMessage ? <p className="inline-banner success">{bookingMessage}</p> : null}
                  {bookingError ? <p className="inline-banner error">{bookingError}</p> : null}

                  <button type="submit" className="primary-cta wide">
                    Confirm booking
                  </button>
                </form>

                <div className="review-grid">
                  {selectedHotel.reviews.map((review) => (
                    <article key={review._id} className="review-card">
                      <div className="review-card-top">
                        <strong>{review.user.name}</strong>
                        <span>{review.rating}/5</span>
                      </div>
                      <p>{review.comment}</p>
                    </article>
                  ))}
                </div>
              </div>
            ) : (
              <p className="inline-banner muted">
                {activeDestination
                  ? `Pick a ${activeDestination.title} hotel above to see room availability and book it here.`
                  : "Pick a hotel from the recommendation cards above to see rooms and booking options."}
              </p>
            )}
          </section>

          <aside className="detail-sidebar">
            <section className="sidebar-panel" id="account">
              <div className="section-heading">
                <div>
                  <p className="section-tag">Account</p>
                  <h2>{user ? "Your profile" : "Login or register"}</h2>
                </div>
              </div>

              {user ? (
                <div className="profile-grid">
                  <div>
                    <span>Name</span>
                    <strong>{user.name}</strong>
                  </div>
                  <div>
                    <span>Email</span>
                    <strong>{user.email}</strong>
                  </div>
                  <div>
                    <span>Provider</span>
                    <strong>{user.authProvider || "local"}</strong>
                  </div>
                  <div>
                    <span>Budget</span>
                    <strong>{user.preferences?.budget || "medium"}</strong>
                  </div>
                </div>
              ) : authMode === "forgot" ? (
                <form className="auth-panel" onSubmit={submitForgotPassword}>
                  <div className="auth-switch single">
                    <button type="button" className="active">
                      Forgot password
                    </button>
                  </div>

                  <label>
                    <span>Email</span>
                    <input
                      type="email"
                      value={resetForm.email}
                      onChange={(event) =>
                        setResetForm((current) => ({
                          ...current,
                          email: event.target.value,
                        }))
                      }
                    />
                  </label>

                  {resetStep === "verify" ? (
                    <>
                      <label>
                        <span>Verification code</span>
                        <input
                          value={resetForm.code}
                          onChange={(event) =>
                            setResetForm((current) => ({
                              ...current,
                              code: event.target.value,
                            }))
                          }
                        />
                      </label>

                      <label>
                        <span>New password</span>
                        <input
                          type="password"
                          value={resetForm.newPassword}
                          onChange={(event) =>
                            setResetForm((current) => ({
                              ...current,
                              newPassword: event.target.value,
                            }))
                          }
                        />
                      </label>

                      <label>
                        <span>Confirm password</span>
                        <input
                          type="password"
                          value={resetForm.confirmPassword}
                          onChange={(event) =>
                            setResetForm((current) => ({
                              ...current,
                              confirmPassword: event.target.value,
                            }))
                          }
                        />
                      </label>
                    </>
                  ) : null}

                  {resetMessage ? <p className="inline-banner success">{resetMessage}</p> : null}
                  {resetError ? <p className="inline-banner error">{resetError}</p> : null}

                  <button type="submit" className="primary-cta wide" disabled={resetLoading}>
                    {resetLoading
                      ? "Please wait..."
                      : resetStep === "request"
                      ? "Send verification code"
                      : "Set new password"}
                  </button>

                  {resetStep === "verify" ? (
                    <button
                      type="button"
                      className="text-button align-left"
                      onClick={() => {
                        setResetStep("request");
                        setResetMessage("");
                        setResetError("");
                      }}
                    >
                      Send a new code
                    </button>
                  ) : null}

                  <button
                    type="button"
                    className="text-button align-left"
                    onClick={() => {
                      setAuthMode("login");
                      resetForgotPasswordState(authForm.email || resetForm.email);
                    }}
                  >
                    Back to login
                  </button>
                </form>
              ) : (
                <form className="auth-panel" onSubmit={submitAuth}>
                  <div className="auth-switch">
                    <button
                      type="button"
                      className={authMode === "login" ? "active" : ""}
                      onClick={() => setAuthMode("login")}
                    >
                      Login
                    </button>
                    <button
                      type="button"
                      className={authMode === "register" ? "active" : ""}
                      onClick={() => setAuthMode("register")}
                    >
                      Register
                    </button>
                  </div>

                  {authMode === "register" ? (
                    <label>
                      <span>Name</span>
                      <input
                        value={authForm.name}
                        onChange={(event) =>
                          setAuthForm((current) => ({
                            ...current,
                            name: event.target.value,
                          }))
                        }
                      />
                    </label>
                  ) : null}

                  <label>
                    <span>Email</span>
                    <input
                      type="email"
                      value={authForm.email}
                      onChange={(event) =>
                        setAuthForm((current) => ({
                          ...current,
                          email: event.target.value,
                        }))
                      }
                    />
                  </label>

                  {authMode === "register" ? (
                    <label>
                      <span>Phone</span>
                      <input
                        value={authForm.phone}
                        onChange={(event) =>
                          setAuthForm((current) => ({
                            ...current,
                            phone: event.target.value,
                          }))
                        }
                      />
                    </label>
                  ) : null}

                  <label>
                    <span>Password</span>
                    <input
                      type="password"
                      value={authForm.password}
                      onChange={(event) =>
                        setAuthForm((current) => ({
                          ...current,
                          password: event.target.value,
                        }))
                      }
                    />
                  </label>

                  {authError ? <p className="inline-banner error">{authError}</p> : null}

                  {authMode === "login" ? (
                    <button
                      type="button"
                      className="text-button align-left"
                      onClick={() => {
                        setAuthMode("forgot");
                        resetForgotPasswordState(authForm.email);
                        setAuthError("");
                      }}
                    >
                      Forgot password?
                    </button>
                  ) : null}

                  {googleConfig.enabled ? (
                    <button
                      type="button"
                      className="google-cta"
                      onClick={() => {
                        window.location.href = "/api/auth/google/start";
                      }}
                    >
                      <span>G</span>
                      Continue with Google
                    </button>
                  ) : null}

                  <button type="submit" className="primary-cta wide" disabled={authLoading}>
                    {authLoading
                      ? "Please wait..."
                      : authMode === "register"
                      ? "Create account"
                      : "Login"}
                  </button>
                </form>
              )}
            </section>

            <section className="sidebar-panel">
              <div className="section-heading">
                <div>
                  <p className="section-tag">Trips</p>
                  <h2>My bookings</h2>
                </div>
                {user ? (
                  <button type="button" className="text-button" onClick={() => loadBookings()}>
                    Refresh
                  </button>
                ) : null}
              </div>

              {!user ? (
                <p className="inline-banner muted">Sign in to see your saved trips.</p>
              ) : bookingsLoading ? (
                <p className="inline-banner muted">Loading your bookings...</p>
              ) : bookings.length === 0 ? (
                <p className="inline-banner muted">No bookings yet. Your next escape can start here.</p>
              ) : (
                <div className="booking-list">
                  {bookings.map((booking) => (
                    <article key={booking._id} className="booking-card-small">
                      <img src={booking.hotel?.images?.[0]} alt={booking.hotel?.name} />
                      <div>
                        <strong>{booking.hotel?.name}</strong>
                        <span>
                          {booking.hotel?.city} · {booking.room?.roomType}
                        </span>
                        <span>
                          {booking.checkIn.slice(0, 10)} to {booking.checkOut.slice(0, 10)}
                        </span>
                      </div>
                      <div className="booking-card-meta">
                        <div style={{display: 'flex', flexDirection: 'column', gap: '4px'}}>
                          <span>{booking.status}</span>
                          {booking.cancellationReason ? (
                            <span style={{fontSize: '0.78rem', color: 'var(--muted)', maxWidth: '180px'}}>
                              Reason: {booking.cancellationReason}
                            </span>
                          ) : null}
                          {booking.status === "cancelled" ? null : (
                            <button className="text-button" style={{color: 'var(--danger)', fontSize: '0.8rem'}} onClick={() => openCancelBookingDialog(booking)}>Cancel Booking</button>
                          )}
                        </div>
                        <strong>Rs. {booking.totalPrice}</strong>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          </aside>
        </section>
      </main>

      {cancelBookingTarget ? (
        <div className="cancel-overlay">
          <div className="cancel-card">
            <div className="payment-header">
              <h2>Cancel booking?</h2>
              <button type="button" className="text-button" onClick={resetCancellationDialog}>
                Close
              </button>
            </div>

            <p className="inline-banner muted">
              Select a cancellation reason before you refund this booking.
            </p>

            <div className="cancel-reason-grid">
              {cancellationReasonOptions.map((reason) => (
                <button
                  key={reason}
                  type="button"
                  className={`reason-option ${cancelReason === reason ? "active" : ""}`}
                  onClick={() => setCancelReason(reason)}
                >
                  {reason}
                </button>
              ))}
            </div>

            {cancelReason === "Other" ? (
              <textarea
                className="cancel-textarea"
                rows="4"
                placeholder="Batayiye cancellation ka exact reason..."
                value={cancelReasonNotes}
                onChange={(event) => setCancelReasonNotes(event.target.value)}
              />
            ) : null}

            <div className="cancel-actions">
              <button type="button" className="text-button" onClick={resetCancellationDialog}>
                Keep booking
              </button>
              <button
                type="button"
                className="primary-cta"
                disabled={cancelLoading || (cancelReason === "Other" && !cancelReasonNotes.trim())}
                onClick={handleCancelBooking}
              >
                {cancelLoading ? "Cancelling..." : "Confirm cancellation"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <button
        type="button"
        className="chat-fab"
        onClick={() => setChatOpen((current) => !current)}
        aria-label="Toggle AI concierge"
      >
        ✦
      </button>

      <aside className={`chat-widget ${chatOpen ? "open" : ""}`}>
        <div className="chat-header">
          <div className="chat-header-copy">
            <strong>AI Concierge</strong>
            <span>{aiMode === "live" ? "Gemini live" : "Gemini preview mode"}</span>
            {selectedHotel ? (
              <small className="chat-active-hotel">{selectedHotel.hotel.name}</small>
            ) : null}
          </div>
          <div className="chat-header-actions">
            <button
              type="button"
              className={`voice-toggle ${voiceEnabled ? "active" : ""}`}
              onClick={toggleVoiceAssistant}
            >
              {voiceEnabled ? "Wake mode on" : "Wake mode"}
            </button>
            {voiceEnabled || isVoiceSpeaking ? (
              <button type="button" className="voice-stop-button" onClick={stopVoiceAssistant}>
                Stop
              </button>
            ) : null}
            <button type="button" onClick={() => setChatOpen(false)}>
              Close
            </button>
          </div>
        </div>

        <div className="chat-status-bar">
          <span>{voiceSupported ? voiceStatus : "Voice assistant is not supported in this browser."}</span>
          {voiceEnabled || isVoiceSpeaking ? (
            <button type="button" className="voice-stop-button status" onClick={stopVoiceAssistant}>
              Stop assistant
            </button>
          ) : null}
        </div>

        <div className="chat-quick-actions">
          <button type="button" onClick={() => sendChatMessage("Compare the current hotel's room types")}>
            Compare rooms
          </button>
          <button type="button" onClick={() => sendChatMessage("Book this hotel")}>
            Book from chat
          </button>
          <button type="button" onClick={() => sendChatMessage("Summarize the selected hotel for me")}>
            Hotel summary
          </button>
        </div>

        <div className="chat-messages">
          {chatMessages.map((message, index) => (
            <article
              key={`${message.role}-${index}`}
              className={`chat-bubble ${message.role === "user" ? "user" : "assistant"}`}
            >
              <span className="chat-bubble-label">
                {message.role === "user" ? "You" : "AI BNB"}
              </span>
              <p>{message.content}</p>
              {message.suggestions?.length ? (
                <div className="chat-suggestions">
                  {message.suggestions.map((suggestion) => (
                    <button
                      key={suggestion}
                      type="button"
                      onClick={() => sendChatMessage(suggestion)}
                    >
                      {suggestion}
                    </button>
                  ))}
                </div>
              ) : null}
            </article>
          ))}

          {chatLoading ? (
            <div className="chat-bubble assistant loading">
              <p>Thinking through the best options for you...</p>
            </div>
          ) : null}

          {chatError ? <p className="inline-banner error">{chatError}</p> : null}
        </div>

        <form
          className="chat-input-row"
          onSubmit={(event) => {
            event.preventDefault();
            sendChatMessage(chatInput);
          }}
        >
          <input
            value={chatInput}
            onChange={(event) => setChatInput(event.target.value)}
            placeholder="Ask about hotels, say 'book this hotel', or use voice..."
          />
          <button
            type="button"
            className={`voice-toggle compact ${voiceEnabled ? "active" : ""}`}
            onClick={startManualVoiceCapture}
          >
            Talk
          </button>
          <button type="submit" className="primary-cta" disabled={chatLoading}>
            Send
          </button>
        </form>
      </aside>
    </div>
  );
}

export default App;
