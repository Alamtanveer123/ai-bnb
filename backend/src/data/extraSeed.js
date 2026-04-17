const newEntries = [
  { "name": "Hotel Paradise Inn", "city": "Delhi", "price": 1200, "rating": 4.2, "image": "https://source.unsplash.com/400x300/?hotel,room", "amenities": ["WiFi", "AC", "Parking"] },
  { "name": "Royal Stay Palace", "city": "Mumbai", "price": 2200, "rating": 4.5, "image": "https://source.unsplash.com/400x300/?hotel,luxury", "amenities": ["WiFi", "Pool", "Breakfast"] },
  { "name": "Comfort Residency", "city": "Lucknow", "price": 1500, "rating": 4.0, "image": "https://source.unsplash.com/400x300/?hotel,bedroom", "amenities": ["WiFi", "AC"] },
  { "name": "City Lights Hotel", "city": "Bangalore", "price": 1800, "rating": 4.3, "image": "https://source.unsplash.com/400x300/?hotel,interior", "amenities": ["WiFi", "Gym", "Parking"] },
  { "name": "Grand Royal Hotel", "city": "Hyderabad", "price": 2500, "rating": 4.6, "image": "https://source.unsplash.com/400x300/?hotel,lobby", "amenities": ["Pool", "Spa", "WiFi"] },
  { "name": "Sunrise Residency", "city": "Delhi", "price": 1300, "rating": 3.9, "image": "https://source.unsplash.com/400x300/?hotel,sunrise", "amenities": ["WiFi", "AC"] },
  { "name": "Blue Moon Hotel", "city": "Mumbai", "price": 2100, "rating": 4.1, "image": "https://source.unsplash.com/400x300/?hotel,night", "amenities": ["WiFi", "Parking"] },
  { "name": "Elite Stay Inn", "city": "Pune", "price": 1700, "rating": 4.4, "image": "https://source.unsplash.com/400x300/?hotel,luxury-room", "amenities": ["WiFi", "Gym"] },
  { "name": "Green Valley Hotel", "city": "Shimla", "price": 2000, "rating": 4.7, "image": "https://source.unsplash.com/400x300/?hotel,mountain", "amenities": ["View", "WiFi", "Breakfast"] },
  { "name": "Ocean Breeze Resort", "city": "Goa", "price": 3000, "rating": 4.8, "image": "https://source.unsplash.com/400x300/?hotel,beach", "amenities": ["Pool", "Beach", "Bar"] },
  { "name": "Urban Stay Hub", "city": "Delhi", "price": 1400, "rating": 4.0, "image": "https://source.unsplash.com/400x300/?hotel,urban", "amenities": ["WiFi", "Parking"] },
  { "name": "Luxury Nest Hotel", "city": "Mumbai", "price": 2600, "rating": 4.6, "image": "https://source.unsplash.com/400x300/?hotel,luxury-suite", "amenities": ["Pool", "Spa"] },
  { "name": "Budget Comfort Stay", "city": "Kanpur", "price": 900, "rating": 3.8, "image": "https://source.unsplash.com/400x300/?hotel,budget", "amenities": ["WiFi"] },
  { "name": "Silver Oak Residency", "city": "Jaipur", "price": 1600, "rating": 4.2, "image": "https://source.unsplash.com/400x300/?hotel,royal", "amenities": ["WiFi", "AC"] },
  { "name": "Golden Palace Hotel", "city": "Amritsar", "price": 1900, "rating": 4.5, "image": "https://source.unsplash.com/400x300/?hotel,heritage", "amenities": ["WiFi", "Breakfast"] },
  { "name": "Skyline Residency", "city": "Bangalore", "price": 2000, "rating": 4.3, "image": "https://source.unsplash.com/400x300/?hotel,skyline", "amenities": ["WiFi", "Gym"] },
  { "name": "Palm Tree Resort", "city": "Goa", "price": 2800, "rating": 4.7, "image": "https://source.unsplash.com/400x300/?hotel,resort", "amenities": ["Pool", "Beach"] },
  { "name": "Hilltop Retreat", "city": "Manali", "price": 2300, "rating": 4.6, "image": "https://source.unsplash.com/400x300/?hotel,hills", "amenities": ["View", "WiFi"] },
  { "name": "Metro Stay Hotel", "city": "Kolkata", "price": 1500, "rating": 4.1, "image": "https://source.unsplash.com/400x300/?hotel,city", "amenities": ["WiFi", "Parking"] },
  { "name": "Royal Orchid Hotel", "city": "Chennai", "price": 2100, "rating": 4.4, "image": "https://source.unsplash.com/400x300/?hotel,orchid", "amenities": ["Pool", "Gym"] },
  { "name": "The Cozy Corner", "city": "Lucknow", "price": 1100, "rating": 3.9, "image": "https://source.unsplash.com/400x300/?hotel,cozy", "amenities": ["WiFi"] },
  { "name": "Heritage Stay Inn", "city": "Jaipur", "price": 1700, "rating": 4.5, "image": "https://source.unsplash.com/400x300/?hotel,heritage-hotel", "amenities": ["WiFi", "Breakfast"] },
  { "name": "City Central Hotel", "city": "Delhi", "price": 1800, "rating": 4.2, "image": "https://source.unsplash.com/400x300/?hotel,central", "amenities": ["WiFi", "AC"] },
  { "name": "Sunset View Resort", "city": "Goa", "price": 3200, "rating": 4.9, "image": "https://source.unsplash.com/400x300/?hotel,sunset", "amenities": ["Pool", "Bar"] },
  { "name": "Budget Inn Express", "city": "Patna", "price": 800, "rating": 3.7, "image": "https://source.unsplash.com/400x300/?hotel,budget-room", "amenities": ["WiFi"] }
];

let baseHotelId = 70000000;
let baseRoomId = 80000000;

const extraHotels = [];
const extraRooms = [];

const validImages = [
  "https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=1200&q=80",
  "https://images.unsplash.com/photo-1551882547-ff40c63fe5fa?auto=format&fit=crop&w=1200&q=80",
  "https://images.unsplash.com/photo-1522798514-97ceb8c4f1c8?auto=format&fit=crop&w=1200&q=80",
  "https://images.unsplash.com/photo-1578683010236-d716f9a3f461?auto=format&fit=crop&w=1200&q=80",
  "https://images.unsplash.com/photo-1505693416388-ac5ce068fe85?auto=format&fit=crop&w=1200&q=80",
  "https://images.unsplash.com/photo-1512918728675-ed5a9ecdebfd?auto=format&fit=crop&w=1200&q=80",
  "https://images.unsplash.com/photo-1542314831-068cd1dbfeeb?auto=format&fit=crop&w=1200&q=80"
];

newEntries.forEach((entry, idx) => {
  const hotelId = `6800000000000000${(baseHotelId + idx).toString()}`;
  const roomId = `6900000000000000${(baseRoomId + idx).toString()}`;

  const minPrice = entry.price;
  const maxPrice = Math.floor(entry.price * 1.5);
  const randomImage = validImages[idx % validImages.length];
  
  extraHotels.push({
    _id: hotelId,
    name: entry.name,
    description: `Experience premium comfort at ${entry.name}. Modern aesthetic with great amenities.`,
    city: entry.city,
    state: entry.city,
    address: `Central Street, ${entry.city}`,
    locationText: `Prime location in ${entry.city}`,
    priceRange: { minPrice: minPrice, maxPrice: maxPrice },
    rating: { average: entry.rating, totalReviews: Math.floor(Math.random() * 200) + 20 },
    amenities: entry.amenities,
    images: [randomImage],
    policies: ["Couple friendly", "Check-in after 12 PM"],
    isFeatured: entry.rating >= 4.5,
    isActive: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  });

  extraRooms.push({
    _id: roomId,
    hotel: hotelId,
    roomType: "Premium Plus Room",
    description: "Designed for ultimate relaxation with sleek lighting and large windows.",
    maxGuests: 2,
    beds: 1,
    pricePerNight: entry.price,
    totalRooms: 10,
    availableRooms: 8,
    amenities: ["Comfort bed", "Wi-Fi", "TV", "Hot water"],
    images: [randomImage],
    isActive: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  });
});

module.exports = { extraHotels, extraRooms };
