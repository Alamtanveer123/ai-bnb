const AppError = require("../utils/AppError");
const env = require("../config/env");

const handleCastError = (error) =>
  new AppError(`Invalid ${error.path}: ${error.value}`, 400);

const handleDuplicateFieldsError = (error) => {
  const duplicateField = Object.keys(error.keyValue || {})[0];
  return new AppError(`${duplicateField} already exists`, 409);
};

const handleValidationError = (error) => {
  const errors = Object.values(error.errors).map((item) => item.message);
  return new AppError(errors.join(", "), 400);
};

const errorHandler = (error, req, res, next) => {
  let currentError = error;

  if (!(currentError instanceof AppError)) {
    currentError = new AppError(
      currentError.message || "Internal server error",
      currentError.statusCode || 500
    );
  }

  if (error.name === "CastError") currentError = handleCastError(error);
  if (error.code === 11000) currentError = handleDuplicateFieldsError(error);
  if (error.name === "ValidationError") currentError = handleValidationError(error);
  if (error.name === "JsonWebTokenError")
    currentError = new AppError("Invalid token. Please login again.", 401);
  if (error.name === "TokenExpiredError")
    currentError = new AppError("Token expired. Please login again.", 401);

  res.status(currentError.statusCode || 500).json({
    success: false,
    message: currentError.message,
    stack: env.nodeEnv === "development" ? error.stack : undefined,
  });
};

const notFound = (req, res, next) => {
  next(new AppError(`Route not found: ${req.originalUrl}`, 404));
};

module.exports = {
  errorHandler,
  notFound,
};
