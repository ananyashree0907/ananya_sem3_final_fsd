import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { Category } from "../models/Category.js";
import { getPreferences, serializePreferences } from "../services/recommendationService.js";
import { resyncUserDeadlineReminders } from "../services/reminderService.js";
import { asyncHandler, HttpError } from "../utils/httpError.js";
import { serializeUser } from "../utils/serializers.js";
import { preferencesUpdateSchema } from "../validation/schemas.js";

const router = Router();
router.use(requireAuth);

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const prefs = await getPreferences(req.user._id);
    res.json({ preferences: serializePreferences(prefs), user: serializeUser(req.user) });
  })
);

router.put(
  "/",
  validate(preferencesUpdateSchema),
  asyncHandler(async (req, res) => {
    const body = req.body;
    if (body.preferredCategories !== undefined) {
      const activeKeys = await Category.find({ isActive: true }).distinct("key");
      const invalid = body.preferredCategories.filter((key) => !activeKeys.includes(key));
      if (invalid.length > 0) {
        throw new HttpError(400, `Unknown or inactive categories: ${invalid.join(", ")}.`);
      }
    }
    const prefs = await getPreferences(req.user._id);
    const reminderTouched =
      body.remindersEnabled !== undefined ||
      body.reminderOffsetsDays !== undefined ||
      body.inAppNotifications !== undefined ||
      body.emailNotifications !== undefined;

    const simpleFields = [
      "fullName",
      "qualification",
      "college",
      "graduationYear",
      "skills",
      "preferredCategories",
      "preferredLocation",
      "remotePreference",
      "experienceLevel",
      "preferredStipendMin",
      "remindersEnabled",
      "reminderOffsetsDays",
      "timezone",
    ];
    for (const field of simpleFields) {
      if (body[field] !== undefined) prefs[field] = body[field];
    }
    if (body.emailNotifications) prefs.emailNotifications = { ...prefs.emailNotifications, ...body.emailNotifications };
    if (body.inAppNotifications) prefs.inAppNotifications = { ...prefs.inAppNotifications, ...body.inAppNotifications };
    await prefs.save();

    if (body.fullName !== undefined && body.fullName !== req.user.name) {
      req.user.name = body.fullName;
      await req.user.save();
    }
    if (reminderTouched) {
      await resyncUserDeadlineReminders(req.user._id);
    }
    res.json({ preferences: serializePreferences(prefs), user: serializeUser(req.user) });
  })
);

router.post(
  "/complete",
  asyncHandler(async (req, res) => {
    const prefs = await getPreferences(req.user._id);
    if (!prefs.fullName || !prefs.fullName.trim()) {
      throw new HttpError(400, "Add your full name before finishing onboarding.");
    }
    if (req.user.name !== prefs.fullName) {
      req.user.name = prefs.fullName;
    }
    req.user.isOnboarded = true;
    await req.user.save();
    await resyncUserDeadlineReminders(req.user._id);
    res.json({ user: serializeUser(req.user), preferences: serializePreferences(prefs) });
  })
);

export default router;
