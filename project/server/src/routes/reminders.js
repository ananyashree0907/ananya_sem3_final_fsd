import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { Reminder } from "../models/Reminder.js";
import { createCustomReminder, deleteCustomReminder, serializeReminder, updateCustomReminder } from "../services/reminderService.js";
import { asyncHandler } from "../utils/httpError.js";
import { customReminderCreateSchema, customReminderUpdateSchema } from "../validation/schemas.js";

const router = Router();
router.use(requireAuth);

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const status = String(req.query.status || "").trim();
    const filter = { userId: req.user._id };
    if (["pending", "sent", "cancelled", "failed"].includes(status)) filter.status = status;
    if (String(req.query.upcoming || "") === "true") {
      filter.status = "pending";
      filter.remindAt = { $gte: new Date() };
    }
    const reminders = await Reminder.find(filter).sort({ remindAt: 1 }).limit(300).lean();
    res.json({ items: reminders.map(serializeReminder) });
  })
);

router.post(
  "/",
  validate(customReminderCreateSchema),
  asyncHandler(async (req, res) => {
    const reminder = await createCustomReminder(req.user._id, req.body);
    res.status(201).json({ reminder: serializeReminder(reminder) });
  })
);

router.patch(
  "/:id",
  validate(customReminderUpdateSchema),
  asyncHandler(async (req, res) => {
    const reminder = await updateCustomReminder(req.user._id, req.params.id, req.body);
    res.json({ reminder: serializeReminder(reminder) });
  })
);

router.delete(
  "/:id",
  asyncHandler(async (req, res) => {
    await deleteCustomReminder(req.user._id, req.params.id);
    res.json({ message: "Reminder deleted." });
  })
);

export default router;
