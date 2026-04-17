const API_BASE = (import.meta.env.VITE_API_BASE_URL || "/api").replace(/\/$/, "");

const buildHeaders = (token, hasJsonBody = false) => {
  const headers = {};

  if (hasJsonBody) {
    headers["Content-Type"] = "application/json";
  }

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  return headers;
};

const request = async (path, options = {}) => {
  const response = await fetch(`${API_BASE}${path}`, options);
  const rawBody = await response.text();
  let data = null;

  if (rawBody) {
    try {
      data = JSON.parse(rawBody);
    } catch (error) {
      data = { message: rawBody };
    }
  }

  if (!response.ok) {
    throw new Error(data?.message || `Request failed with status ${response.status}`);
  }

  return data;
};

export const getHotels = async (filters) => {
  const params = new URLSearchParams();

  Object.entries(filters).forEach(([key, value]) => {
    if (value !== "" && value !== null && value !== undefined) {
      params.set(key, value);
    }
  });

  const query = params.toString();
  return request(`/hotels${query ? `?${query}` : ""}`);
};

export const getHotelDetails = async (hotelId) => request(`/hotels/${hotelId}`);

export const registerUser = async (payload) =>
  request("/auth/register", {
    method: "POST",
    headers: buildHeaders(null, true),
    body: JSON.stringify(payload),
  });

export const loginUser = async (payload) =>
  request("/auth/login", {
    method: "POST",
    headers: buildHeaders(null, true),
    body: JSON.stringify(payload),
  });

export const getProfile = async (token) =>
  request("/auth/me", {
    headers: buildHeaders(token),
  });

export const getGoogleConfig = async () => request("/auth/google-config");

export const requestPasswordReset = async (payload) =>
  request("/auth/forgot-password", {
    method: "POST",
    headers: buildHeaders(null, true),
    body: JSON.stringify(payload),
  });

export const resetPassword = async (payload) =>
  request("/auth/reset-password", {
    method: "POST",
    headers: buildHeaders(null, true),
    body: JSON.stringify(payload),
  });

export const getAiRecommendations = async (payload) =>
  request("/ai/recommendations", {
    method: "POST",
    headers: buildHeaders(null, true),
    body: JSON.stringify(payload),
  });

export const chatWithAi = async (payload) =>
  request("/ai/chat", {
    method: "POST",
    headers: buildHeaders(null, true),
    body: JSON.stringify(payload),
  });

export const createBooking = async (token, payload) =>
  request("/bookings", {
    method: "POST",
    headers: buildHeaders(token, true),
    body: JSON.stringify(payload),
  });

export const createPaymentBooking = async (token, payload) =>
  request("/bookings/create", {
    method: "POST",
    headers: buildHeaders(token, true),
    body: JSON.stringify(payload),
  });

export const getMyBookings = async (token) =>
  request("/bookings/mine", {
    headers: buildHeaders(token),
  });

export const updateBookingStatus = async (token, bookingId, payload) =>
  request(`/bookings/${bookingId}/status`, {
    method: "PATCH",
    headers: buildHeaders(token, true),
    body: JSON.stringify(payload),
  });
