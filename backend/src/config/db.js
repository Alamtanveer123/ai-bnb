const mongoose = require("mongoose");
const env = require("./env");

mongoose.set("bufferCommands", false);

const connectDB = async () => {
  if (env.dataMode === "local") {
    console.log("DATA_MODE=local, skipping MongoDB connection.");
    return false;
  }

  if (!env.mongoUri) {
    if (env.dataMode === "mongo") {
      throw new Error("MONGO_URI must be configured when DATA_MODE=mongo.");
    }

    console.log("No MONGO_URI configured, using the local JSON data store.");
    return false;
  }

  try {
    await mongoose.connect(env.mongoUri, {
      serverSelectionTimeoutMS: 5000,
    });
    console.log("MongoDB connected successfully");
    return true;
  } catch (error) {
    if (env.dataMode === "mongo") {
      throw error;
    }

    console.error("MongoDB connection failed:", error.message);
    return false;
  }
};

module.exports = connectDB;
