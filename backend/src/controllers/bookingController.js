const Booking = require("../models/Booking");
const Room = require("../models/Room");
const asyncHandler = require("../utils/asyncHandler");
const AppError = require("../utils/AppError");
const shouldUseLocalStore = require("../utils/shouldUseLocalStore");
const localStore = require("../services/localStore");

const calculateNights = (checkIn, checkOut) => {
  const oneDay = 1000 * 60 * 60 * 24;
  const diff = new Date(checkOut) - new Date(checkIn);
  return Math.ceil(diff / oneDay);
};

const createBooking = asyncHandler(async (req, res) => {
  const { roomId, checkIn, checkOut, guests, specialRequests } = req.body;

  if (!roomId || !checkIn || !checkOut || !guests) {
    throw new AppError("roomId, checkIn, checkOut, and guests are required.", 400);
  }

  const nights = calculateNights(checkIn, checkOut);

  if (nights <= 0) {
    throw new AppError("Check-out date must be after check-in date.", 400);
  }

  if (await shouldUseLocalStore()) {
    const room = localStore.getRoomById(roomId);

    if (!room || !room.isActive) {
      throw new AppError("Room not found.", 404);
    }

    if (guests > room.maxGuests) {
      throw new AppError("Guest count exceeds room capacity.", 400);
    }

    if (room.availableRooms < 1) {
      throw new AppError("Room is not available right now.", 400);
    }

    const booking = localStore.createBooking({
      userId: String(req.user._id),
      roomId,
      checkIn,
      checkOut,
      guests,
      totalPrice: nights * room.pricePerNight,
      specialRequests,
      paymentStatus: "pending",
      status: "pending",
    });

    res.status(201).json({
      success: true,
      message: "Booking created successfully",
      data: booking,
    });
    return;
  }

  const room = await Room.findById(roomId).populate("hotel");

  if (!room || !room.isActive) {
    throw new AppError("Room not found.", 404);
  }

  if (guests > room.maxGuests) {
    throw new AppError("Guest count exceeds room capacity.", 400);
  }

  if (room.availableRooms < 1) {
    throw new AppError("Room is not available right now.", 400);
  }

  const booking = await Booking.create({
    user: req.user._id,
    hotel: room.hotel._id,
    room: room._id,
    checkIn,
    checkOut,
    guests,
    totalPrice: nights * room.pricePerNight,
    specialRequests,
  });

  room.availableRooms -= 1;
  await room.save();

  res.status(201).json({
    success: true,
    message: "Booking created successfully",
    data: booking,
  });
});

const createExplicitBooking = asyncHandler(async (req, res) => {
  const { roomId, checkIn, checkOut, guests, specialRequests, paymentStatus, amount } = req.body;

  if (!roomId || !checkIn || !checkOut || !guests) {
    throw new AppError("roomId, checkIn, checkOut, and guests are required.", 400);
  }

  const nights = calculateNights(checkIn, checkOut);

  if (nights <= 0) {
    throw new AppError("Check-out date must be after check-in date.", 400);
  }

  if (await shouldUseLocalStore()) {
    const room = localStore.getRoomById(roomId);

    if (!room || !room.isActive) throw new AppError("Room not found.", 404);
    if (guests > room.maxGuests) throw new AppError("Guest count exceeds room capacity.", 400);
    if (room.availableRooms < 1) throw new AppError("Room is not available right now.", 400);

    const booking = localStore.createBooking({
      userId: String(req.user._id),
      roomId,
      checkIn,
      checkOut,
      guests,
      totalPrice: amount || nights * room.pricePerNight,
      specialRequests,
      paymentStatus: paymentStatus || "pending",
      status: paymentStatus === "paid" ? "confirmed" : "pending",
    });

    res.status(201).json({
      success: true,
      message: "Demo payment & booking successful",
      data: booking,
      demoPayment: true
    });
    return;
  }

  const room = await Room.findById(roomId).populate("hotel");

  if (!room || !room.isActive) throw new AppError("Room not found.", 404);
  if (guests > room.maxGuests) throw new AppError("Guest count exceeds room capacity.", 400);
  if (room.availableRooms < 1) throw new AppError("Room is not available right now.", 400);

  const booking = await Booking.create({
    user: req.user._id,
    hotel: room.hotel._id,
    room: room._id,
    checkIn,
    checkOut,
    guests,
    totalPrice: amount || nights * room.pricePerNight,
    specialRequests,
    paymentStatus: paymentStatus || "pending",
    status: paymentStatus === "paid" ? "confirmed" : "pending",
  });

  room.availableRooms -= 1;
  await room.save();

  res.status(201).json({
    success: true,
    message: "Demo payment & booking successful",
    data: booking,
    demoPayment: true
  });
});

const getMyBookings = asyncHandler(async (req, res) => {
  if (await shouldUseLocalStore()) {
    const bookings = localStore.getBookingsByUserId(String(req.user._id));

    res.status(200).json({
      success: true,
      count: bookings.length,
      data: bookings,
    });
    return;
  }

  const bookings = await Booking.find({ user: req.user._id })
    .populate("hotel", "name city images priceRange")
    .populate("room", "roomType pricePerNight")
    .sort({ createdAt: -1 });

  res.status(200).json({
    success: true,
    count: bookings.length,
    data: bookings,
  });
});

const getAllBookings = asyncHandler(async (req, res) => {
  const bookings = await Booking.find()
    .populate("user", "name email")
    .populate("hotel", "name city")
    .populate("room", "roomType pricePerNight")
    .sort({ createdAt: -1 });

  res.status(200).json({
    success: true,
    count: bookings.length,
    data: bookings,
  });
});

const updateBookingStatus = asyncHandler(async (req, res) => {
  const { status, paymentStatus, cancellationReason } = req.body;

  if (await shouldUseLocalStore()) {
    const booking = localStore.updateBookingStatus(req.params.id, {
      status,
      paymentStatus,
      cancellationReason,
    });
    if (!booking) throw new AppError("Booking not found.", 404);
    
    res.status(200).json({
      success: true,
      message: "Booking updated successfully",
      data: booking,
    });
    return;
  }

  const booking = await Booking.findById(req.params.id);

  if (!booking) {
    throw new AppError("Booking not found.", 404);
  }

  if (status) {
    if (status === "cancelled" && booking.status !== "cancelled") {
      await Room.findByIdAndUpdate(booking.room, { $inc: { availableRooms: 1 } });
    }

    booking.status = status;
  }

  if (paymentStatus) {
    booking.paymentStatus = paymentStatus;
  }

  if (typeof cancellationReason === "string") {
    booking.cancellationReason = cancellationReason.trim();
  }

  await booking.save();

  res.status(200).json({
    success: true,
    message: "Booking updated successfully",
    data: booking,
  });
});

module.exports = {
  createBooking,
  createExplicitBooking,
  getMyBookings,
  getAllBookings,
  updateBookingStatus,
};
