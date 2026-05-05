const mongoose = require("mongoose");

const hotelSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Hotel name is required"],
      trim: true,
    },
    description: {
      type: String,
      required: [true, "Hotel description is required"],
      trim: true,
    },
    city: {
      type: String,
      required: [true, "City is required"],
      trim: true,
      index: true,
    },
    state: {
      type: String,
      trim: true,
    },
    address: {
      type: String,
      required: [true, "Address is required"],
      trim: true,
    },
    locationText: {
      type: String,
      trim: true,
    },
    priceRange: {
      minPrice: {
        type: Number,
        required: [true, "Minimum price is required"],
      },
      maxPrice: {
        type: Number,
        required: [true, "Maximum price is required"],
      },
    },
    rating: {
      average: {
        type: Number,
        default: 0,
        min: 0,
        max: 5,
      },
      totalReviews: {
        type: Number,
        default: 0,
      },
    },
    amenities: [String],
    images: [String],
    policies: [String],
    contact: {
      receptionPhone: {
        type: String,
        trim: true,
      },
      reservationsPhone: {
        type: String,
        trim: true,
      },
      email: {
        type: String,
        trim: true,
      },
      sourceUrl: {
        type: String,
        trim: true,
      },
    },
    listingNote: {
      type: String,
      trim: true,
    },
    isFeatured: {
      type: Boolean,
      default: false,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model("Hotel", hotelSchema);
