const express = require("express");
const { recommendHotels, chatWithAssistant } = require("../controllers/aiController");

const router = express.Router();

router.post("/recommendations", recommendHotels);
router.post("/chat", chatWithAssistant);

module.exports = router;
