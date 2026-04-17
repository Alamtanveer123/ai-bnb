const Hotel = require("../models/Hotel");
const env = require("../config/env");
const isDatabaseConnected = require("./isDatabaseConnected");

const shouldUseLocalStore = async () => {
  if (env.dataMode === "local") {
    return true;
  }

  if (env.dataMode === "mongo") {
    return false;
  }

  if (!isDatabaseConnected()) {
    return true;
  }

  try {
    const hasHotels = await Hotel.exists({});
    return !hasHotels;
  } catch (error) {
    return true;
  }
};

module.exports = shouldUseLocalStore;
