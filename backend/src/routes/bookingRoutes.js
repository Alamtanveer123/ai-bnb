const express = require("express");
const {
  createBooking,
  getMyBookings,
  createExplicitBooking,
  updateBookingStatus
} = require("../controllers/bookingController");
const { protect } = require("../middleware/authMiddleware");

const router = express.Router();

router.use(protect);

router.post("/", createBooking);
router.post("/create", createExplicitBooking);
router.get("/mine", getMyBookings);
router.patch("/:id/status", updateBookingStatus);

module.exports = router;
