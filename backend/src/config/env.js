const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const dotenv = require("dotenv");

const backendRoot = path.resolve(__dirname, "../..");
const projectRoot = path.resolve(backendRoot, "..");

const envFiles = [
  path.join(backendRoot, ".env"),
  path.join(projectRoot, ".env"),
];

envFiles.forEach((filePath) => {
  if (fs.existsSync(filePath)) {
    dotenv.config({ path: filePath, override: false });
  }
});

const nodeEnv = process.env.NODE_ENV || "development";
const isProduction = nodeEnv === "production";
const hasJwtSecret = Boolean(process.env.JWT_SECRET);

if (isProduction && !hasJwtSecret) {
  throw new Error("JWT_SECRET must be configured in production.");
}

if (!isProduction && !hasJwtSecret) {
  console.warn(
    "JWT_SECRET is not set. Using a temporary in-memory secret for development."
  );
}

const parseOrigins = (value) =>
  String(value || "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

const fallbackClientUrl = "http://localhost:5173";
const clientUrls = parseOrigins(process.env.CLIENT_URLS || process.env.CLIENT_URL);
const defaultDevClientUrls = [
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "http://localhost:4173",
  "http://127.0.0.1:4173",
];
const normalizedClientUrls =
  clientUrls.length > 0
    ? [...new Set([...clientUrls, ...(!isProduction ? defaultDevClientUrls : [])])]
    : !isProduction
    ? defaultDevClientUrls
    : [fallbackClientUrl];
const configuredDataMode = String(process.env.DATA_MODE || "auto").toLowerCase();
const dataMode = ["auto", "local", "mongo"].includes(configuredDataMode)
  ? configuredDataMode
  : "auto";
const port = Number(process.env.PORT || 8000);
const host = process.env.HOST || "127.0.0.1";

module.exports = {
  nodeEnv,
  isProduction,
  port,
  host,
  dataMode,
  mongoUri: process.env.MONGO_URI || "",
  jwtSecret: process.env.JWT_SECRET || crypto.randomBytes(32).toString("hex"),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "7d",
  clientUrl: normalizedClientUrls[0],
  clientUrls: normalizedClientUrls,
  googleClientId: process.env.GOOGLE_CLIENT_ID || "",
  googleClientSecret: process.env.GOOGLE_CLIENT_SECRET || "",
  googleRedirectUri:
    process.env.GOOGLE_REDIRECT_URI ||
    `http://${host}:${port}/api/auth/google/callback`,
  smtpHost: process.env.SMTP_HOST || "",
  smtpPort: process.env.SMTP_PORT || "",
  smtpUser: process.env.SMTP_USER || "",
  smtpPass: process.env.SMTP_PASS || "",
  smtpFrom: process.env.SMTP_FROM || "",
  geminiApiKey: process.env.GEMINI_API_KEY || "",
  geminiModel: process.env.GEMINI_MODEL || "gemini-2.5-flash",
};
