const Hotel = require("../models/Hotel");
const Room = require("../models/Room");
const asyncHandler = require("../utils/asyncHandler");
const AppError = require("../utils/AppError");
const shouldUseLocalStore = require("../utils/shouldUseLocalStore");
const localStore = require("../services/localStore");
const {
  buildRecommendationPrompt,
  generateHotelRecommendations,
  generateTravelChatResponse,
} = require("../services/geminiService");

const getInventory = async () => {
  if (await shouldUseLocalStore()) {
    const hotels = localStore.listHotels({
      limit: 12,
      sort: "ratingDesc",
    }).items;

    return hotels.map((hotel) => ({
      ...hotel,
      rooms: localStore.getHotelDetails(hotel._id)?.rooms || [],
    }));
  }

  const hotels = await Hotel.find({ isActive: true })
    .sort({ "rating.average": -1 })
    .limit(12)
    .lean();
  const hotelIds = hotels.map((hotel) => hotel._id);
  const rooms = await Room.find({
    hotel: { $in: hotelIds },
    isActive: true,
  }).lean();

  return hotels.map((hotel) => ({
    ...hotel,
    _id: String(hotel._id),
    rooms: rooms
      .filter((room) => String(room.hotel) === String(hotel._id))
      .map((room) => ({
        ...room,
        _id: String(room._id),
      })),
  }));
};

const getSelectedHotel = async (hotelId) => {
  if (!hotelId) return null;

  if (await shouldUseLocalStore()) {
    return localStore.getHotelDetails(hotelId);
  }

  const hotel = await Hotel.findById(hotelId).lean();

  if (!hotel) {
    return null;
  }

  const rooms = await Room.find({ hotel: hotel._id, isActive: true }).lean();

  return {
    hotel: {
      ...hotel,
      _id: String(hotel._id),
    },
    rooms: rooms.map((room) => ({
      ...room,
      _id: String(room._id),
    })),
  };
};

const recommendHotels = asyncHandler(async (req, res) => {
  const { budget, location, preferences } = req.body;
  const inventory = await getInventory();

  const prompt = buildRecommendationPrompt({
    budget,
    location,
    preferences,
    inventoryContext: inventory.map((hotel) => hotel.name).join(", "),
  });

  const result = await generateHotelRecommendations({
    budget,
    location,
    preferences,
    inventory,
  });

  res.status(200).json({
    success: true,
    prompt,
    data: result,
  });
});

const chatWithAssistant = asyncHandler(async (req, res) => {
  const { messages, selectedHotelId } = req.body;

  if (!Array.isArray(messages) || messages.length === 0) {
    throw new AppError("At least one message is required.", 400);
  }

  const inventory = await getInventory();
  const selectedHotel = await getSelectedHotel(selectedHotelId);

  const result = await generateTravelChatResponse({
    messages: messages.slice(-10),
    inventory,
    selectedHotel,
  });

  res.status(200).json({
    success: true,
    data: result,
  });
});

module.exports = {
  recommendHotels,
  chatWithAssistant,
};
