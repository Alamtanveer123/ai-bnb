const express = require("express");
const { getDashboardStats } = require("../controllers/adminController");
const {
  createHotel,
  updateHotel,
  deleteHotel,
} = require("../controllers/hotelController");
const {
  getAllBookings,
  updateBookingStatus,
} = require("../controllers/bookingController");
const { protect, authorize } = require("../middleware/authMiddleware");

const router = express.Router();

router.use(protect, authorize("admin"));

router.get("/dashboard", getDashboardStats);

router.post("/hotels", createHotel);
router.put("/hotels/:id", updateHotel);
router.delete("/hotels/:id", deleteHotel);

router.get("/bookings", getAllBookings);
router.patch("/bookings/:id/status", updateBookingStatus);

module.exports = router;
