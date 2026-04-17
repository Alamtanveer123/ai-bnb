export const destinationCards = [
  {
    slug: "mussoorie",
    title: "Mussoorie",
    city: "Mussoorie",
    state: "Uttarakhand",
    subtitle: "Mist, hilltop villas, and pine air",
    eyebrow: "Colonial hill retreat",
    overview:
      "Mussoorie is ideal for slow café mornings, valley drives, Mall Road walks, and cozy hill stays with broad sunset views.",
    heroPrompt:
      "a scenic Mussoorie stay near Mall Road with valley views, breakfast, and a cozy heater-ready room",
    image:
      "https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=1200&q=80",
    large: true,
    travelWindow: "March to June and September to December",
    bestFor: "Weekend escapes, couples, and family hill holidays",
    exploreSpots: [
      {
        name: "Mall Road Walk",
        detail: "Browse cafés, local shopping, and evening lights across the ridge.",
      },
      {
        name: "Gun Hill Ropeway",
        detail: "Catch sweeping town and valley views from one of Mussoorie's classic viewpoints.",
      },
      {
        name: "Landour Loop",
        detail: "Spend a slower day around bakeries, quiet roads, and old hillside homes.",
      },
      {
        name: "Kempty Falls Trip",
        detail: "Plan a half-day outing for a classic family-friendly Mussoorie stop.",
      },
    ],
  },
  {
    slug: "nainital",
    title: "Nainital",
    city: "Nainital",
    state: "Uttarakhand",
    subtitle: "Lake views and peaceful hideaways",
    eyebrow: "Lakefront mountain escape",
    overview:
      "Nainital works best for boating, viewpoint hopping, relaxed lake evenings, and scenic stays close to the promenade.",
    heroPrompt:
      "a peaceful Nainital stay with lake views, bonfire evenings, and easy access to the promenade",
    image:
      "https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=1200&q=80",
    travelWindow: "March to June and October to December",
    bestFor: "Lake breaks, couples, and soft adventure trips",
    exploreSpots: [
      {
        name: "Naini Lake Boating",
        detail: "Start with paddle or row boats for the signature Nainital experience.",
      },
      {
        name: "Snow View Point",
        detail: "Take the ropeway or drive up for panoramic Himalayan views on clear days.",
      },
      {
        name: "Tiffin Top",
        detail: "A light trek and picnic stop with broad hill and town scenery.",
      },
      {
        name: "Mallital Food Trail",
        detail: "Explore local snacks, bakeries, and shopping around the main market stretch.",
      },
    ],
  },
  {
    slug: "rishikesh",
    title: "Rishikesh",
    city: "Rishikesh",
    state: "Uttarakhand",
    subtitle: "Riverfront calm and wellness stays",
    eyebrow: "Wellness and adventure base",
    overview:
      "Rishikesh blends yoga, riverside cafés, rafting, evening aarti, and laid-back stays around Tapovan and the ghats.",
    heroPrompt:
      "a relaxing Rishikesh stay with river views, yoga access, and calm spaces close to the ghats",
    image:
      "https://images.unsplash.com/photo-1528127269322-539801943592?auto=format&fit=crop&w=1200&q=80",
    travelWindow: "September to April",
    bestFor: "Wellness trips, rafting weekends, and digital detox stays",
    exploreSpots: [
      {
        name: "Laxman Jhula and Tapovan",
        detail: "Walk the suspended bridges, browse cafés, and enjoy the riverfront vibe.",
      },
      {
        name: "Ganga Aarti",
        detail: "Plan your evening around the aarti for a memorable spiritual stop.",
      },
      {
        name: "River Rafting",
        detail: "Book rafting stretches based on your comfort level and season conditions.",
      },
      {
        name: "Yoga and Wellness Classes",
        detail: "Join a morning class, sound healing session, or spa treatment nearby.",
      },
    ],
  },
  {
    slug: "auli",
    title: "Auli",
    city: "Auli",
    state: "Uttarakhand",
    subtitle: "Snow peaks and scenic mountain lodges",
    eyebrow: "Snowline mountain retreat",
    overview:
      "Auli is best for winter snow views, ropeway rides, easy hikes, and lodge stays built around mountain panoramas.",
    heroPrompt:
      "a premium Auli mountain lodge with snow views, heater, and easy access to ropeway or ski points",
    image:
      "https://images.unsplash.com/photo-1516483638261-f4dbaf036963?auto=format&fit=crop&w=1200&q=80",
    travelWindow: "December to March for snow, April to June for green mountain views",
    bestFor: "Snow trips, winter couples' escapes, and scenic mountain stays",
    exploreSpots: [
      {
        name: "Auli Ropeway",
        detail: "Take in wide Himalayan frames and an easy scenic ride into the slopes area.",
      },
      {
        name: "Ski and Snow Sessions",
        detail: "Choose beginner or guided winter sessions depending on the season.",
      },
      {
        name: "Gorson Bugyal",
        detail: "Plan a meadow hike for one of the best open mountain landscapes nearby.",
      },
      {
        name: "Sunrise Viewpoints",
        detail: "Keep one early morning free for clear peak views from the upper ridge.",
      },
    ],
  },
];

export const destinationOptions = destinationCards.map((destination) => destination.city);

export const getDestinationBySlug = (slug) =>
  destinationCards.find((destination) => destination.slug === String(slug).toLowerCase()) || null;
