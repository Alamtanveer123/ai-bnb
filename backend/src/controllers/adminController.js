const User = require("../models/User");
const Hotel = require("../models/Hotel");
const Booking = require("../models/Booking");
const asyncHandler = require("../utils/asyncHandler");

const getDashboardStats = asyncHandler(async (req, res) => {
  const [totalUsers, totalHotels, totalBookings, revenueData, bookingStatusData] =
    await Promise.all([
      User.countDocuments(),
      Hotel.countDocuments({ isActive: true }),
      Booking.countDocuments(),
      Booking.aggregate([
        {
          $match: {
            paymentStatus: "paid",
          },
        },
        {
          $group: {
            _id: null,
            totalRevenue: { $sum: "$totalPrice" },
          },
        },
      ]),
      Booking.aggregate([
        {
          $group: {
            _id: "$status",
            count: { $sum: 1 },
          },
        },
      ]),
    ]);

  res.status(200).json({
    success: true,
    data: {
      totalUsers,
      totalHotels,
      totalBookings,
      totalRevenue: revenueData[0]?.totalRevenue || 0,
      bookingStatusBreakdown: bookingStatusData,
    },
  });
});

module.exports = {
  getDashboardStats,
};
