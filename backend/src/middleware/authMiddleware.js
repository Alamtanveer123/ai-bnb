const jwt = require("jsonwebtoken");
const User = require("../models/User");
const asyncHandler = require("../utils/asyncHandler");
const AppError = require("../utils/AppError");
const env = require("../config/env");
const shouldUseLocalStore = require("../utils/shouldUseLocalStore");
const localStore = require("../services/localStore");

const protect = asyncHandler(async (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    throw new AppError("Access denied. Token is missing.", 401);
  }

  const token = authHeader.split(" ")[1];
  const decoded = jwt.verify(token, env.jwtSecret);

  const user = (await shouldUseLocalStore())
    ? localStore.sanitizeUser(localStore.getUserById(decoded.userId))
    : await User.findById(decoded.userId).select("-password");

  if (!user) {
    throw new AppError("User no longer exists.", 401);
  }

  req.user = user;
  next();
});

const authorize = (...roles) => (req, res, next) => {
  if (!roles.includes(req.user.role)) {
    return next(new AppError("You do not have permission for this action.", 403));
  }

  next();
};

module.exports = {
  protect,
  authorize,
};
