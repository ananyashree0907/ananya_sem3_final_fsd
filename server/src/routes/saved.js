import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { Opportunity } from "../models/Opportunity.js";
import { Reminder } from "../models/Reminder.js";
import { SavedOpportunity } from "../models/SavedOpportunity.js";
import { getPreferences, scoreMatch } from "../services/recommendationService.js";
import { cancelPendingDeadlineReminders, scheduleDeadlineReminders } from "../services/reminderService.js";
import { asyncHandler, HttpError } from "../utils/httpError.js";
import { serializeOpportunity, serializeSaved } from "../utils/serializers.js";
import { savedCreateSchema, savedUpdateSchema } from "../validation/schemas.js";

const router = Router();
router.use(requireAuth);

const DAY_MS = 24 * 60 * 60 * 1000;

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const now = new Date();
    const userId = req.user._id;
    const [entries, pendingReminders, prefs] = await Promise.all([
      SavedOpportunity.find({ userId }).sort({ createdAt: -1 }).populate("opportunityId").lean(),
      Reminder.find({ userId, type: "deadline", auto: true, status: "pending" }).sort({ remindAt: 1 }).lean(),
      getPreferences(userId),
    ]);
    const grouped = new Map();
    for (const reminder of pendingReminders) {
      const key = String(reminder.opportunityId || "");
      if (!key) continue;
      if (!grouped.has(key)) grouped.set(key, []);
      grouped.get(key).push({ id: String(reminder._id), offsetDays: reminder.offsetDays, remindAt: reminder.remindAt, status: reminder.status });
    }
    const items = entries
      .filter((entry) => entry.opportunityId)
      .map((entry) => {
        const opportunity = entry.opportunityId;
        const deadline = opportunity.deadline ? new Date(opportunity.deadline) : null;
        return {
          ...serializeSaved(entry, null),
          opportunity: {
            ...serializeOpportunity(opportunity),
            saved: true,
            match: scoreMatch(prefs, opportunity, now),
          },
          reminders: grouped.get(String(opportunity._id)) || [],
          daysLeft: deadline ? Math.ceil((deadline.getTime() - now.getTime()) / DAY_MS) : null,
          expired: opportunity.status !== "active" || Boolean(deadline && deadline.getTime() < now.getTime()),
        };
      });
    res.json({ items });
  })
);

router.post(
  "/",
  validate(savedCreateSchema),
  asyncHandler(async (req, res) => {
    const now = new Date();
    const userId = req.user._id;
    const { opportunityId, folder, tags, notes } = req.body;
    const opportunity = await Opportunity.findById(opportunityId);
    if (!opportunity || opportunity.status === "removed") throw new HttpError(404, "Opportunity not found.");
    if (opportunity.status !== "active" || (opportunity.deadline && new Date(opportunity.deadline).getTime() < now.getTime())) {
      throw new HttpError(400, "This opportunity has expired and can no longer be saved.");
    }
    let entry;
    try {
      entry = await SavedOpportunity.create({ userId, opportunityId, folder, tags, notes });
    } catch (error) {
      if (error?.code === 11000) throw new HttpError(409, "You have already saved this opportunity.");
      throw error;
    }
    const prefs = await getPreferences(userId);
    const { created, reminders } = await scheduleDeadlineReminders({ userId, prefs, opportunity, now });
    res.status(201).json({
      saved: {
        ...serializeSaved(entry, null),
        opportunity: { ...serializeOpportunity(opportunity), saved: true, match: scoreMatch(prefs, opportunity, now) },
      },
      remindersCreated: created,
      reminders: reminders.map((reminder) => ({
        id: String(reminder._id),
        offsetDays: reminder.offsetDays,
        remindAt: reminder.remindAt,
        status: reminder.status,
      })),
    });
  })
);

router.patch(
  "/:opportunityId",
  validate(savedUpdateSchema),
  asyncHandler(async (req, res) => {
    const updates = {};
    for (const field of ["folder", "tags", "notes"]) {
      if (req.body[field] !== undefined) updates[field] = req.body[field];
    }
    const entry = await SavedOpportunity.findOneAndUpdate(
      { userId: req.user._id, opportunityId: req.params.opportunityId },
      { $set: updates },
      { new: true }
    ).lean();
    if (!entry) throw new HttpError(404, "Saved opportunity not found.");
    res.json({ saved: serializeSaved(entry, null) });
  })
);

router.delete(
  "/:opportunityId",
  asyncHandler(async (req, res) => {
    const result = await SavedOpportunity.deleteOne({ userId: req.user._id, opportunityId: req.params.opportunityId });
    if (!result.deletedCount) throw new HttpError(404, "Saved opportunity not found.");
    await cancelPendingDeadlineReminders(req.user._id, req.params.opportunityId);
    res.json({ message: "Removed from saved opportunities. Pending deadline reminders were cancelled." });
  })
);

export default router;
