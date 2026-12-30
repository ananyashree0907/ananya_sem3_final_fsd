import { Router } from "express";
import bcrypt from "bcryptjs";
import config from "../config/env.js";
import { authLimiter, passwordResetLimiter } from "../middleware/rateLimit.js";
import { requireAuth } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { Notification } from "../models/Notification.js";
import { User } from "../models/User.js";
import { UserPreferences } from "../models/UserPreferences.js";
import { sendEmail, renderEmail } from "../services/emailService.js";
import { isGoogleAuthConfigured, verifyGoogleIdToken } from "../services/googleAuthService.js";
import { isLlmEnabled } from "../services/llmService.js";
import { createNotification } from "../services/notificationService.js";
import { getPreferences, serializePreferences } from "../services/recommendationService.js";
import { asyncHandler, HttpError } from "../utils/httpError.js";
import { signToken } from "../utils/jwt.js";
import { serializeUser } from "../utils/serializers.js";
import { randomToken, sha256 } from "../utils/url.js";
import {
  forgotPasswordSchema,
  googleAuthSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
} from "../validation/schemas.js";

const router = Router();
const RESET_TOKEN_TTL_MS = 30 * 60 * 1000;

function userWithName(user, prefs) {
  return { ...serializeUser(user), name: user.name || prefs?.fullName || "" };
}

// Public feature flags so the login/signup pages know which optional providers are available.
router.get("/config", (req, res) => {
  res.json({
    googleAuthEnabled: isGoogleAuthConfigured(),
    llmEnabled: isLlmEnabled(),
    emailEnabled: Boolean(config.resendApiKey),
  });
});

router.post(
  "/register",
  authLimiter,
  validate(registerSchema),
  asyncHandler(async (req, res) => {
    const { name, email, password } = req.body;
    const existing = await User.findOne({ email }).select("_id");
    if (existing) {
      throw new HttpError(409, "An account with this email already exists. Try logging in instead.");
    }
    const passwordHash = await User.hashPassword(password);
    const user = await User.create({ name, email, passwordHash, authProvider: "local", role: "user" });
    const prefs = await UserPreferences.create({ userId: user._id, fullName: name || "" });
    await createNotification({
      userId: user._id,
      type: "account",
      title: "Welcome to OpporTrack!",
      message: "Complete your profile to get personalized opportunity recommendations and deadline reminders.",
      link: "/onboarding",
      inApp: true,
      email: false,
      dedupeKey: `welcome:${user._id}`,
    });
    const token = signToken(user);
    res.status(201).json({ token, user: userWithName(user, prefs), preferences: serializePreferences(prefs) });
  })
);

router.post(
  "/login",
  authLimiter,
  validate(loginSchema),
  asyncHandler(async (req, res) => {
    const { email, password } = req.body;
    const user = await User.findOne({ email }).select("+passwordHash");
    if (!user) throw new HttpError(401, "Invalid email or password.");
    if (!user.passwordHash) {
      throw new HttpError(401, "This account uses Google sign-in. Continue with Google instead.");
    }
    const ok = await bcrypt.compare(password, user.passwordHash);
    if (!ok) throw new HttpError(401, "Invalid email or password.");
    if (!user.isActive) throw new HttpError(403, "Your account has been deactivated. Contact an administrator.");
    user.lastLoginAt = new Date();
    await user.save();
    const prefs = await getPreferences(user._id);
    res.json({ token: signToken(user), user: userWithName(user, prefs), preferences: serializePreferences(prefs) });
  })
);

router.post(
  "/google",
  authLimiter,
  validate(googleAuthSchema),
  asyncHandler(async (req, res) => {
    const decoded = await verifyGoogleIdToken(req.body.idToken);
    const email = String(decoded.email).toLowerCase();
    let user = await User.findOne({ $or: [{ googleId: decoded.uid }, { email }] }).select("+passwordHash");
    let isNew = false;
    if (user) {
      if (!user.isActive) throw new HttpError(403, "Your account has been deactivated. Contact an administrator.");
      if (!user.googleId) {
        user.googleId = decoded.uid;
        user.authProvider = user.passwordHash ? "both" : "google";
      }
      user.lastLoginAt = new Date();
      if (!user.name && decoded.name) user.name = String(decoded.name).slice(0, 100);
      await user.save();
    } else {
      isNew = true;
      user = await User.create({
        name: String(decoded.name || email.split("@")[0]).slice(0, 100),
        email,
        googleId: decoded.uid,
        authProvider: "google",
        role: "user",
        isActive: true,
        lastLoginAt: new Date(),
      });
    }
    let prefs = await getPreferences(user._id);
    if (isNew) {
      prefs.fullName = user.name || "";
      await prefs.save();
      await createNotification({
        userId: user._id,
        type: "account",
        title: "Welcome to OpporTrack!",
        message: "Complete your profile to get personalized opportunity recommendations and deadline reminders.",
        link: "/onboarding",
        inApp: true,
        email: false,
        dedupeKey: `welcome:${user._id}`,
      });
    }
    res.json({ token: signToken(user), user: userWithName(user, prefs), preferences: serializePreferences(prefs) });
  })
);

router.post(
  "/forgot-password",
  passwordResetLimiter,
  validate(forgotPasswordSchema),
  asyncHandler(async (req, res) => {
    const { email } = req.body;
    const message = "If an account exists for that email, a password reset link has been sent.";
    const user = await User.findOne({ email, isActive: true }).select("+passwordHash");
    if (!user || !user.passwordHash) {
      res.json({ message });
      return;
    }
    const rawToken = randomToken(32);
    user.resetPasswordTokenHash = sha256(rawToken);
    user.resetPasswordExpires = new Date(Date.now() + RESET_TOKEN_TTL_MS);
    await user.save();

    const resetUrl = `${config.clientUrl}/reset-password?token=${rawToken}`;
    const html = renderEmail({
      heading: "Reset your OpporTrack password",
      intro: "We received a request to reset your password. This link expires in 30 minutes. If you did not request it, you can safely ignore this email.",
      ctaUrl: resetUrl,
      ctaLabel: "Reset password",
    });
    await sendEmail({
      to: user.email,
      subject: "Reset your OpporTrack password",
      html,
      userId: user._id,
      template: "password_reset",
    });

    const payload = { message };
    // Without an email provider configured, surface the link in local development only.
    if (!config.resendApiKey && !config.isProd) {
      payload.devResetToken = rawToken;
      payload.devResetUrl = resetUrl;
    }
    res.json(payload);
  })
);

router.post(
  "/reset-password",
  passwordResetLimiter,
  validate(resetPasswordSchema),
  asyncHandler(async (req, res) => {
    const { token, password } = req.body;
    const user = await User.findOne({
      resetPasswordTokenHash: sha256(token),
      resetPasswordExpires: { $gt: new Date() },
    }).select("+passwordHash");
    if (!user) throw new HttpError(400, "This reset link is invalid or has expired. Please request a new one.");
    user.passwordHash = await User.hashPassword(password);
    user.resetPasswordTokenHash = null;
    user.resetPasswordExpires = null;
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    if (user.authProvider === "google") user.authProvider = "both";
    await user.save();
    await sendEmail({
      to: user.email,
      subject: "Your OpporTrack password was changed",
      html: renderEmail({
        heading: "Password changed",
        intro: "Your OpporTrack password was updated successfully. If this wasn't you, reset your password immediately.",
        ctaUrl: `${config.clientUrl}/login`,
        ctaLabel: "Go to login",
      }),
      userId: user._id,
      template: "account",
    });
    res.json({ message: "Password updated. You can now log in with your new password." });
  })
);

router.post(
  "/logout",
  requireAuth,
  asyncHandler(async (req, res) => {
    await User.updateOne({ _id: req.user._id }, { $inc: { tokenVersion: 1 } });
    res.json({ message: "Logged out." });
  })
);

router.get(
  "/me",
  requireAuth,
  asyncHandler(async (req, res) => {
    const prefs = await getPreferences(req.user._id);
    const unreadCount = await Notification.countDocuments({ userId: req.user._id, inApp: true, read: false });
    res.json({
      user: userWithName(req.user, prefs),
      preferences: serializePreferences(prefs),
      unreadCount,
      meta: {
        googleAuthEnabled: isGoogleAuthConfigured(),
        llmEnabled: isLlmEnabled(),
        emailEnabled: Boolean(config.resendApiKey),
      },
    });
  })
);

export default router;
