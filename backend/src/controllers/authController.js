const User = require("../models/User");
const bcrypt = require("bcryptjs");
const { OAuth2Client } = require("google-auth-library");
const crypto = require("crypto");
const asyncHandler = require("../utils/asyncHandler");
const AppError = require("../utils/AppError");
const generateToken = require("../utils/generateToken");
const shouldUseLocalStore = require("../utils/shouldUseLocalStore");
const localStore = require("../services/localStore");
const env = require("../config/env");
const { sendPasswordResetEmail } = require("../services/emailService");

const googleStateStore = new Map();

const createGoogleClient = () =>
  new OAuth2Client(
    env.googleClientId,
    env.googleClientSecret,
    env.googleRedirectUri
  );

const purgeExpiredGoogleStates = () => {
  const now = Date.now();

  for (const [state, expiresAt] of googleStateStore.entries()) {
    if (expiresAt <= now) {
      googleStateStore.delete(state);
    }
  }
};

const getGoogleEnabled = () =>
  Boolean(env.googleClientId && env.googleClientSecret);

const buildFrontendRedirect = (params) => {
  const url = new URL(env.clientUrl);

  Object.entries(params).forEach(([key, value]) => {
    if (value) {
      url.searchParams.set(key, value);
    }
  });

  return url.toString();
};

const upsertGoogleUser = async (googleProfile) => {
  if (await shouldUseLocalStore()) {
    return localStore.upsertGoogleUser(googleProfile);
  }

  let user =
    (await User.findOne({ googleId: googleProfile.googleId })) ||
    (await User.findOne({ email: googleProfile.email }));

  if (!user) {
    user = await User.create({
      name: googleProfile.name,
      email: googleProfile.email,
      googleId: googleProfile.googleId,
      avatar: googleProfile.avatar,
      authProvider: "google",
    });
  } else {
    user.googleId = googleProfile.googleId;
    user.name = googleProfile.name;
    user.avatar = googleProfile.avatar;
    user.authProvider = "google";
    await user.save();
  }

  return user;
};

const buildAuthResponse = (user) => ({
  _id: user._id,
  name: user.name,
  email: user.email,
  phone: user.phone,
  avatar: user.avatar,
  authProvider: user.authProvider || "local",
  role: user.role,
  preferences: user.preferences,
  token: generateToken(user._id),
});

const buildResetCodeHash = (email, code) =>
  crypto.createHash("sha256").update(`${String(email).toLowerCase()}:${code}`).digest("hex");

const generateResetCode = () => String(Math.floor(100000 + Math.random() * 900000));

const registerUser = asyncHandler(async (req, res) => {
  const { name, email, password, phone } = req.body;

  if (!name || !email || !password) {
    throw new AppError("Name, email, and password are required.", 400);
  }

  if (await shouldUseLocalStore()) {
    const existingUser = localStore.findUserByEmail(email);

    if (existingUser) {
      throw new AppError("User already exists with this email.", 409);
    }

    const hashedPassword = await bcrypt.hash(password, 12);
    const user = localStore.createUser({
      name,
      email,
      password: hashedPassword,
      phone,
    });

    res.status(201).json({
      success: true,
      message: "User registered successfully",
      data: buildAuthResponse(user),
    });
    return;
  }

  const existingUser = await User.findOne({ email });

  if (existingUser) {
    throw new AppError("User already exists with this email.", 409);
  }

  const user = await User.create({
    name,
    email,
    password,
    phone,
  });

  res.status(201).json({
    success: true,
    message: "User registered successfully",
    data: buildAuthResponse(user),
  });
});

const loginUser = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    throw new AppError("Email and password are required.", 400);
  }

  if (await shouldUseLocalStore()) {
    const user = localStore.findUserByEmail(email);

    if (!user || !(await bcrypt.compare(password, user.password))) {
      throw new AppError("Invalid email or password.", 401);
    }

    res.status(200).json({
      success: true,
      message: "Login successful",
      data: buildAuthResponse(localStore.sanitizeUser(user)),
    });
    return;
  }

  const user = await User.findOne({ email }).select("+password");

  if (!user || !(await user.comparePassword(password))) {
    throw new AppError("Invalid email or password.", 401);
  }

  res.status(200).json({
    success: true,
    message: "Login successful",
    data: buildAuthResponse(user),
  });
});

const getUserProfile = asyncHandler(async (req, res) => {
  res.status(200).json({
    success: true,
    data: req.user,
  });
});

const requestPasswordReset = asyncHandler(async (req, res) => {
  const { email } = req.body;

  if (!email) {
    throw new AppError("Email is required.", 400);
  }

  const normalizedEmail = String(email).toLowerCase();
  const resetCode = generateResetCode();
  const codeHash = buildResetCodeHash(normalizedEmail, resetCode);
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

  if (await shouldUseLocalStore()) {
    const user = localStore.findUserByEmail(normalizedEmail);

    if (user) {
      localStore.savePasswordResetCode({
        email: normalizedEmail,
        codeHash,
        expiresAt: expiresAt.toISOString(),
      });

      const delivery = await sendPasswordResetEmail({
        toEmail: normalizedEmail,
        resetCode,
      });

      res.status(200).json({
        success: true,
        message:
          delivery.mode === "preview"
            ? `${delivery.message} Use the code from the backend terminal to continue.`
            : "Verification code sent. Check your email to continue.",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "If that email exists, a verification code has been sent.",
    });
    return;
  }

  const user = await User.findOne({ email: normalizedEmail }).select(
    "+resetPasswordCodeHash +resetPasswordExpiresAt"
  );

  if (!user) {
    res.status(200).json({
      success: true,
      message: "If that email exists, a verification code has been sent.",
    });
    return;
  }

  user.resetPasswordCodeHash = codeHash;
  user.resetPasswordExpiresAt = expiresAt;
  await user.save();

  const delivery = await sendPasswordResetEmail({
    toEmail: normalizedEmail,
    resetCode,
  });

  res.status(200).json({
    success: true,
    message:
      delivery.mode === "preview"
        ? `${delivery.message} Use the code from the backend terminal to continue.`
        : "Verification code sent. Check your email to continue.",
  });
});

const resetPassword = asyncHandler(async (req, res) => {
  const { email, code, newPassword } = req.body;

  if (!email || !code || !newPassword) {
    throw new AppError("Email, verification code, and new password are required.", 400);
  }

  if (String(newPassword).length < 6) {
    throw new AppError("New password must be at least 6 characters.", 400);
  }

  const normalizedEmail = String(email).toLowerCase();
  const codeHash = buildResetCodeHash(normalizedEmail, code);

  if (await shouldUseLocalStore()) {
    const newPasswordHash = await bcrypt.hash(newPassword, 12);
    const result = localStore.resetPasswordWithCode({
      email: normalizedEmail,
      codeHash,
      newPasswordHash,
    });

    if (result.status === "missing" || result.status === "not_requested") {
      throw new AppError("Password reset was not requested for this email.", 404);
    }

    if (result.status === "expired") {
      throw new AppError("Verification code has expired. Request a new one.", 400);
    }

    if (result.status === "invalid") {
      throw new AppError("Invalid verification code.", 400);
    }

    res.status(200).json({
      success: true,
      message: "Password updated successfully. You can now log in.",
    });
    return;
  }

  const user = await User.findOne({ email: normalizedEmail }).select(
    "+password +resetPasswordCodeHash +resetPasswordExpiresAt"
  );

  if (!user || !user.resetPasswordCodeHash || !user.resetPasswordExpiresAt) {
    throw new AppError("Password reset was not requested for this email.", 404);
  }

  if (user.resetPasswordExpiresAt < new Date()) {
    throw new AppError("Verification code has expired. Request a new one.", 400);
  }

  if (user.resetPasswordCodeHash !== codeHash) {
    throw new AppError("Invalid verification code.", 400);
  }

  user.password = newPassword;
  user.authProvider = "local";
  user.resetPasswordCodeHash = undefined;
  user.resetPasswordExpiresAt = undefined;
  await user.save();

  res.status(200).json({
    success: true,
    message: "Password updated successfully. You can now log in.",
  });
});

const getGoogleClientConfig = asyncHandler(async (req, res) => {
  res.status(200).json({
    success: true,
    data: {
      clientId: env.googleClientId || null,
      enabled: getGoogleEnabled(),
    },
  });
});

const googleAuth = asyncHandler(async (req, res) => {
  const { credential } = req.body;

  if (!getGoogleEnabled()) {
    throw new AppError("Google login is not configured on the server.", 503);
  }

  if (!credential) {
    throw new AppError("Google credential is required.", 400);
  }

  const googleClient = createGoogleClient();

  const ticket = await googleClient.verifyIdToken({
    idToken: credential,
    audience: env.googleClientId,
  });

  const payload = ticket.getPayload();

  if (!payload?.sub || !payload?.email || payload.email_verified !== true) {
    throw new AppError("Google account verification failed.", 401);
  }

  const googleProfile = {
    googleId: payload.sub,
    name: payload.name || payload.email.split("@")[0],
    email: payload.email,
    avatar: payload.picture || "",
  };

  const user = await upsertGoogleUser(googleProfile);

  res.status(200).json({
    success: true,
    message: "Google login successful",
    data: buildAuthResponse(user),
  });
});

const startGoogleOAuth = asyncHandler(async (req, res) => {
  if (!getGoogleEnabled()) {
    throw new AppError("Google login is not configured on the server.", 503);
  }

  purgeExpiredGoogleStates();

  const googleClient = createGoogleClient();
  const state = crypto.randomBytes(16).toString("hex");
  googleStateStore.set(state, Date.now() + 10 * 60 * 1000);

  const authUrl = googleClient.generateAuthUrl({
    access_type: "online",
    prompt: "select_account",
    scope: ["openid", "email", "profile"],
    state,
  });

  res.redirect(authUrl);
});

const handleGoogleCallback = asyncHandler(async (req, res) => {
  const { code, state, error } = req.query;

  if (error) {
    res.redirect(
      buildFrontendRedirect({
        authError: `Google sign-in failed: ${error}`,
      })
    );
    return;
  }

  purgeExpiredGoogleStates();

  if (!state || !googleStateStore.has(state)) {
    res.redirect(
      buildFrontendRedirect({
        authError: "Google sign-in failed because the login session expired.",
      })
    );
    return;
  }

  googleStateStore.delete(state);

  if (!code) {
    res.redirect(
      buildFrontendRedirect({
        authError: "Google sign-in did not return an authorization code.",
      })
    );
    return;
  }

  const googleClient = createGoogleClient();
  const { tokens } = await googleClient.getToken(String(code));
  const ticket = await googleClient.verifyIdToken({
    idToken: tokens.id_token,
    audience: env.googleClientId,
  });
  const payload = ticket.getPayload();

  if (!payload?.sub || !payload?.email || payload.email_verified !== true) {
    res.redirect(
      buildFrontendRedirect({
        authError: "Google account verification failed.",
      })
    );
    return;
  }

  const user = await upsertGoogleUser({
    googleId: payload.sub,
    name: payload.name || payload.email.split("@")[0],
    email: payload.email,
    avatar: payload.picture || "",
  });

  res.redirect(
    buildFrontendRedirect({
      authToken: generateToken(user._id),
      authProvider: "google",
    })
  );
});

module.exports = {
  registerUser,
  loginUser,
  requestPasswordReset,
  resetPassword,
  getUserProfile,
  getGoogleClientConfig,
  googleAuth,
  startGoogleOAuth,
  handleGoogleCallback,
};
