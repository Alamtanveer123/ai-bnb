const Hotel = require("../models/Hotel");
const Room = require("../models/Room");
const Review = require("../models/Review");
const asyncHandler = require("../utils/asyncHandler");
const AppError = require("../utils/AppError");
const shouldUseLocalStore = require("../utils/shouldUseLocalStore");
const localStore = require("../services/localStore");

const getHotels = asyncHandler(async (req, res) => {
  if (await shouldUseLocalStore()) {
    const { items, total, page, limit, totalPages } = localStore.listHotels(req.query);

    res.status(200).json({
      success: true,
      count: items.length,
      pagination: {
        page,
        limit,
        total,
        totalPages,
      },
      data: items,
    });
    return;
  }

  const {
    city,
    minPrice,
    maxPrice,
    rating,
    page = 1,
    limit = 10,
    sort = "latest",
  } = req.query;

  const filter = { isActive: true };

  if (city) {
    filter.city = { $regex: city, $options: "i" };
  }

  if (minPrice || maxPrice) {
    filter["priceRange.minPrice"] = {};

    if (minPrice) filter["priceRange.minPrice"].$gte = Number(minPrice);
    if (maxPrice) filter["priceRange.minPrice"].$lte = Number(maxPrice);
  }

  if (rating) {
    filter["rating.average"] = { $gte: Number(rating) };
  }

  const sortMap = {
    latest: { createdAt: -1 },
    priceAsc: { "priceRange.minPrice": 1 },
    priceDesc: { "priceRange.minPrice": -1 },
    ratingDesc: { "rating.average": -1 },
  };

  const currentPage = Number(page);
  const perPage = Number(limit);

  const [hotels, total] = await Promise.all([
    Hotel.find(filter)
      .sort(sortMap[sort] || sortMap.latest)
      .skip((currentPage - 1) * perPage)
      .limit(perPage)
      .lean(),
    Hotel.countDocuments(filter),
  ]);

  const hotelIds = hotels.map((hotel) => hotel._id);
  const rooms = await Room.find({
    hotel: { $in: hotelIds },
    isActive: true,
  }).lean();

  const roomSummaryByHotelId = rooms.reduce((summary, room) => {
    const hotelId = String(room.hotel);
    const current = summary[hotelId] || {
      availableRooms: 0,
      roomTypes: 0,
    };

    summary[hotelId] = {
      availableRooms: current.availableRooms + Number(room.availableRooms || 0),
      roomTypes: current.roomTypes + 1,
    };

    return summary;
  }, {});

  res.status(200).json({
    success: true,
    count: hotels.length,
    pagination: {
      page: currentPage,
      limit: perPage,
      total,
      totalPages: Math.ceil(total / perPage),
    },
    data: hotels.map((hotel) => ({
      ...hotel,
      availableRooms: roomSummaryByHotelId[String(hotel._id)]?.availableRooms || 0,
      roomTypes: roomSummaryByHotelId[String(hotel._id)]?.roomTypes || 0,
    })),
  });
});

const getHotelById = asyncHandler(async (req, res) => {
  if (await shouldUseLocalStore()) {
    const result = localStore.getHotelDetails(req.params.id);

    if (!result) {
      throw new AppError("Hotel not found.", 404);
    }

    res.status(200).json({
      success: true,
      data: result,
    });
    return;
  }

  const hotel = await Hotel.findById(req.params.id);

  if (!hotel || !hotel.isActive) {
    throw new AppError("Hotel not found.", 404);
  }

  const [rooms, reviews] = await Promise.all([
    Room.find({ hotel: hotel._id, isActive: true }),
    Review.find({ hotel: hotel._id })
      .populate("user", "name")
      .sort({ createdAt: -1 }),
  ]);

  res.status(200).json({
    success: true,
    data: {
      hotel,
      rooms,
      reviews,
    },
  });
});

const createHotel = asyncHandler(async (req, res) => {
  const hotel = await Hotel.create(req.body);

  res.status(201).json({
    success: true,
    message: "Hotel created successfully",
    data: hotel,
  });
});

const updateHotel = asyncHandler(async (req, res) => {
  const hotel = await Hotel.findByIdAndUpdate(req.params.id, req.body, {
    new: true,
    runValidators: true,
  });

  if (!hotel) {
    throw new AppError("Hotel not found.", 404);
  }

  res.status(200).json({
    success: true,
    message: "Hotel updated successfully",
    data: hotel,
  });
});

const deleteHotel = asyncHandler(async (req, res) => {
  const hotel = await Hotel.findById(req.params.id);

  if (!hotel) {
    throw new AppError("Hotel not found.", 404);
  }

  hotel.isActive = false;
  await hotel.save();

  res.status(200).json({
    success: true,
    message: "Hotel deleted successfully",
  });
});

module.exports = {
  getHotels,
  getHotelById,
  createHotel,
  updateHotel,
  deleteHotel,
};
