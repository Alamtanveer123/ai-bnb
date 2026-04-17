const express = require("express");
const {
  registerUser,
  loginUser,
  requestPasswordReset,
  resetPassword,
  getUserProfile,
  getGoogleClientConfig,
  googleAuth,
  startGoogleOAuth,
  handleGoogleCallback,
} = require("../controllers/authController");
const { protect } = require("../middleware/authMiddleware");

const router = express.Router();

router.post("/register", registerUser);
router.post("/login", loginUser);
router.post("/forgot-password", requestPasswordReset);
router.post("/reset-password", resetPassword);
router.post("/google", googleAuth);
router.get("/google-config", getGoogleClientConfig);
router.get("/google/start", startGoogleOAuth);
router.get("/google/callback", handleGoogleCallback);
router.get("/me", protect, getUserProfile);

module.exports = router;
