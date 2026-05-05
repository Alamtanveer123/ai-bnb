const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const seedData = require("../data/seedData");

const DATA_FILE = path.resolve(__dirname, "../../storage/local-db.json");

let cache = null;
const LEGACY_GOA_HOTELS_TO_REMOVE = new Set([
  "Ocean Breeze Resort",
  "Palm Tree Resort",
  "Sunset View Resort",
]);
const LEGACY_EXTRA_HOTEL_ID_PATTERN = /^68000000000000007\d{7}$/;
const LEGACY_EXTRA_ROOM_ID_PATTERN = /^69000000000000008\d{7}$/;

const clone = (value) => JSON.parse(JSON.stringify(value));

const syncSeedCollection = (store, key) => {
  const existingEntries = store[key] || [];
  const seedEntries = seedData[key] || [];
  const seedIds = new Set(seedEntries.map((item) => item._id));
  const userEntries = existingEntries.filter((item) => !seedIds.has(item._id));
  const currentSeedEntries = existingEntries.filter((item) => seedIds.has(item._id));
  const hasSeedDiff =
    currentSeedEntries.length !== seedEntries.length ||
    seedEntries.some((item) => {
      const existing = currentSeedEntries.find((entry) => entry._id === item._id);
      return JSON.stringify(existing) !== JSON.stringify(item);
    });

  if (!hasSeedDiff) {
    return false;
  }

  store[key] = [...userEntries, ...clone(seedEntries)];
  return true;
};

const removeLegacyGoaEntries = (store) => {
  const legacyHotelIds = new Set(
    (store.hotels || [])
      .filter((hotel) => LEGACY_GOA_HOTELS_TO_REMOVE.has(hotel.name))
      .map((hotel) => hotel._id)
  );

  if (legacyHotelIds.size === 0) {
    return false;
  }

  store.hotels = (store.hotels || []).filter((hotel) => !legacyHotelIds.has(hotel._id));
  store.rooms = (store.rooms || []).filter((room) => !legacyHotelIds.has(room.hotel));
  store.reviews = (store.reviews || []).filter((review) => !legacyHotelIds.has(review.hotel));

  return true;
};

const removeLegacyExtraSeedEntries = (store) => {
  const legacyHotelIds = new Set(
    (store.hotels || [])
      .filter((hotel) => LEGACY_EXTRA_HOTEL_ID_PATTERN.test(String(hotel._id)))
      .map((hotel) => String(hotel._id))
  );

  const hotelCountBefore = (store.hotels || []).length;
  const roomCountBefore = (store.rooms || []).length;

  store.hotels = (store.hotels || []).filter(
    (hotel) => !legacyHotelIds.has(String(hotel._id))
  );
  store.rooms = (store.rooms || []).filter(
    (room) =>
      !legacyHotelIds.has(String(room.hotel)) &&
      !LEGACY_EXTRA_ROOM_ID_PATTERN.test(String(room._id))
  );

  return hotelCountBefore !== store.hotels.length || roomCountBefore !== store.rooms.length;
};

const syncSeedData = (store) => {
  let didChange = removeLegacyGoaEntries(store);
  didChange = removeLegacyExtraSeedEntries(store) || didChange;

  ["hotels", "rooms", "reviews"].forEach((key) => {
    didChange = syncSeedCollection(store, key) || didChange;
  });

  store.users = store.users || [];
  store.bookings = store.bookings || [];

  return didChange;
};

const ensureStore = () => {
  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });

  if (!fs.existsSync(DATA_FILE)) {
    fs.writeFileSync(DATA_FILE, JSON.stringify(seedData, null, 2));
  }
};

const loadStore = () => {
  if (cache) {
    return cache;
  }

  ensureStore();
  const store = JSON.parse(fs.readFileSync(DATA_FILE, "utf-8"));

  if (syncSeedData(store)) {
    fs.writeFileSync(DATA_FILE, JSON.stringify(store, null, 2));
  }

  cache = store;
  return cache;
};

const saveStore = (store) => {
  cache = store;
  fs.writeFileSync(DATA_FILE, JSON.stringify(store, null, 2));
};

const generateId = () => crypto.randomBytes(12).toString("hex");

const sanitizeUser = (user) => {
  if (!user) return null;
  const {
    password,
    resetPasswordCodeHash,
    resetPasswordExpiresAt,
    ...safeUser
  } = user;
  return safeUser;
};

const listHotels = ({
  city,
  minPrice,
  maxPrice,
  rating,
  page = 1,
  limit = 10,
  sort = "latest",
}) => {
  const store = loadStore();
  const roomSummaries = store.rooms.reduce((summary, room) => {
    if (!room.isActive) {
      return summary;
    }

    const current = summary[room.hotel] || {
      availableRooms: 0,
      roomTypes: 0,
    };

    summary[room.hotel] = {
      availableRooms: current.availableRooms + Number(room.availableRooms || 0),
      roomTypes: current.roomTypes + 1,
    };

    return summary;
  }, {});
  let hotels = store.hotels.filter((hotel) => hotel.isActive);

  if (city) {
    const cityTerm = city.toLowerCase();
    hotels = hotels.filter((hotel) => hotel.city.toLowerCase().includes(cityTerm));
  }

  if (minPrice) {
    hotels = hotels.filter((hotel) => hotel.priceRange.minPrice >= Number(minPrice));
  }

  if (maxPrice) {
    hotels = hotels.filter((hotel) => hotel.priceRange.minPrice <= Number(maxPrice));
  }

  if (rating) {
    hotels = hotels.filter((hotel) => hotel.rating.average >= Number(rating));
  }

  const sorters = {
    latest: (a, b) => new Date(b.createdAt) - new Date(a.createdAt),
    priceAsc: (a, b) => a.priceRange.minPrice - b.priceRange.minPrice,
    priceDesc: (a, b) => b.priceRange.minPrice - a.priceRange.minPrice,
    ratingDesc: (a, b) => b.rating.average - a.rating.average,
  };

  hotels = hotels.sort(sorters[sort] || sorters.latest);

  const currentPage = Number(page);
  const perPage = Number(limit);
  const total = hotels.length;
  const start = (currentPage - 1) * perPage;
  const items = hotels.slice(start, start + perPage).map((hotel) => ({
    ...hotel,
    availableRooms: roomSummaries[hotel._id]?.availableRooms || 0,
    roomTypes: roomSummaries[hotel._id]?.roomTypes || 0,
  }));

  return {
    items: clone(items),
    total,
    page: currentPage,
    limit: perPage,
    totalPages: Math.max(1, Math.ceil(total / perPage)),
  };
};

const getHotelDetails = (hotelId) => {
  const store = loadStore();
  const hotel = store.hotels.find((item) => item._id === hotelId && item.isActive);

  if (!hotel) {
    return null;
  }

  const rooms = store.rooms.filter((item) => item.hotel === hotelId && item.isActive);
  const reviews = store.reviews
    .filter((item) => item.hotel === hotelId)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  return clone({
    hotel,
    rooms,
    reviews,
  });
};

const getRoomById = (roomId) => {
  const store = loadStore();
  return clone(store.rooms.find((room) => room._id === roomId && room.isActive) || null);
};

const findUserByEmail = (email) => {
  const store = loadStore();
  return clone(
    store.users.find((user) => user.email.toLowerCase() === String(email).toLowerCase()) || null
  );
};

const findUserByGoogleId = (googleId) => {
  const store = loadStore();
  return clone(store.users.find((user) => user.googleId === String(googleId)) || null);
};

const getUserById = (userId) => {
  const store = loadStore();
  return clone(store.users.find((user) => user._id === String(userId)) || null);
};

const createUser = ({ name, email, password, phone }) => {
  const store = loadStore();
  const user = {
    _id: generateId(),
    name,
    email: email.toLowerCase(),
    password,
    phone: phone || "",
    avatar: "",
    googleId: "",
    authProvider: "local",
    resetPasswordCodeHash: "",
    resetPasswordExpiresAt: "",
    role: "user",
    preferences: {
      budget: "medium",
      preferredCities: [],
      amenities: [],
    },
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  store.users.push(user);
  saveStore(store);

  return sanitizeUser(user);
};

const upsertGoogleUser = ({ googleId, name, email, avatar }) => {
  const store = loadStore();
  let user =
    store.users.find((item) => item.googleId === String(googleId)) ||
    store.users.find((item) => item.email.toLowerCase() === String(email).toLowerCase());

  if (!user) {
    user = {
      _id: generateId(),
      name,
      email: email.toLowerCase(),
      password: "",
      phone: "",
      avatar: avatar || "",
      googleId: String(googleId),
      authProvider: "google",
      resetPasswordCodeHash: "",
      resetPasswordExpiresAt: "",
      role: "user",
      preferences: {
        budget: "medium",
        preferredCities: [],
        amenities: [],
      },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    store.users.push(user);
  } else {
    user.name = name || user.name;
    user.email = email.toLowerCase();
    user.avatar = avatar || user.avatar || "";
    user.googleId = String(googleId);
    user.authProvider = "google";
    user.resetPasswordCodeHash = user.resetPasswordCodeHash || "";
    user.resetPasswordExpiresAt = user.resetPasswordExpiresAt || "";
    user.updatedAt = new Date().toISOString();
  }

  saveStore(store);
  return sanitizeUser(user);
};

const savePasswordResetCode = ({ email, codeHash, expiresAt }) => {
  const store = loadStore();
  const user = store.users.find((item) => item.email.toLowerCase() === String(email).toLowerCase());

  if (!user) {
    return null;
  }

  user.resetPasswordCodeHash = codeHash;
  user.resetPasswordExpiresAt = expiresAt;
  user.updatedAt = new Date().toISOString();
  saveStore(store);

  return sanitizeUser(user);
};

const resetPasswordWithCode = ({ email, codeHash, newPasswordHash }) => {
  const store = loadStore();
  const user = store.users.find((item) => item.email.toLowerCase() === String(email).toLowerCase());

  if (!user) {
    return { status: "missing" };
  }

  if (!user.resetPasswordCodeHash || !user.resetPasswordExpiresAt) {
    return { status: "not_requested" };
  }

  if (new Date(user.resetPasswordExpiresAt) < new Date()) {
    return { status: "expired" };
  }

  if (user.resetPasswordCodeHash !== codeHash) {
    return { status: "invalid" };
  }

  user.password = newPasswordHash;
  user.authProvider = user.authProvider === "google" ? "local" : user.authProvider;
  user.resetPasswordCodeHash = "";
  user.resetPasswordExpiresAt = "";
  user.updatedAt = new Date().toISOString();
  saveStore(store);

  return { status: "updated", user: sanitizeUser(user) };
};

const createBooking = ({
  userId,
  roomId,
  checkIn,
  checkOut,
  guests,
  totalPrice,
  specialRequests,
  paymentStatus = "pending",
  status = paymentStatus === "paid" ? "confirmed" : "pending",
}) => {
  const store = loadStore();
  const room = store.rooms.find((item) => item._id === roomId && item.isActive);

  if (!room) {
    return null;
  }

  room.availableRooms -= 1;
  room.updatedAt = new Date().toISOString();

  const booking = {
    _id: generateId(),
    user: String(userId),
    hotel: room.hotel,
    room: room._id,
    checkIn,
    checkOut,
    guests,
    totalPrice,
    status,
    paymentStatus,
    specialRequests: specialRequests || "",
    cancellationReason: "",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  store.bookings.unshift(booking);
  saveStore(store);

  return clone(booking);
};

const getBookingsByUserId = (userId) => {
  const store = loadStore();

  return clone(
    store.bookings
      .filter((booking) => booking.user === String(userId))
      .map((booking) => {
        const hotel = store.hotels.find((item) => item._id === booking.hotel);
        const room = store.rooms.find((item) => item._id === booking.room);

        return {
          ...booking,
          hotel: hotel
            ? {
                _id: hotel._id,
                name: hotel.name,
                city: hotel.city,
                images: hotel.images,
                priceRange: hotel.priceRange,
              }
            : null,
          room: room
            ? {
                _id: room._id,
                roomType: room.roomType,
                pricePerNight: room.pricePerNight,
              }
            : null,
        };
      })
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
  );
};

const updateBookingStatus = (bookingId, { status, paymentStatus, cancellationReason }) => {
  const store = loadStore();
  const booking = store.bookings.find((item) => item._id === String(bookingId));

  if (!booking) return null;

  if (status) {
    if (status === "cancelled" && booking.status !== "cancelled") {
      const room = store.rooms.find((r) => r._id === booking.room);
      if (room) {
        room.availableRooms += 1;
        room.updatedAt = new Date().toISOString();
      }
    }
    booking.status = status;
  }

  if (paymentStatus) {
    booking.paymentStatus = paymentStatus;
  }

  if (typeof cancellationReason === "string") {
    booking.cancellationReason = cancellationReason.trim();
  }

  booking.updatedAt = new Date().toISOString();
  saveStore(store);

  return clone(booking);
};

module.exports = {
  listHotels,
  getHotelDetails,
  getRoomById,
  findUserByEmail,
  findUserByGoogleId,
  getUserById,
  createUser,
  upsertGoogleUser,
  savePasswordResetCode,
  resetPasswordWithCode,
  createBooking,
  getBookingsByUserId,
  updateBookingStatus,
  sanitizeUser,
};
