import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import { Notification } from "../models/Notification.js";
import { paginationMeta, parsePaging } from "../services/opportunityService.js";
import { asyncHandler, HttpError } from "../utils/httpError.js";
import { serializeNotification } from "../utils/serializers.js";

const router = Router();
router.use(requireAuth);

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const userId = req.user._id;
    const { page, limit, skip } = parsePaging(req.query, 15, 50);
    const filter = { userId, inApp: true };
    if (String(req.query.unread || "") === "true") filter.read = false;

    const [total, docs, unreadCount] = await Promise.all([
      Notification.countDocuments(filter),
      Notification.find(filter).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(limit).lean(),
      Notification.countDocuments({ userId, inApp: true, read: false }),
    ]);
    res.json({ items: docs.map(serializeNotification), unreadCount, pagination: paginationMeta({ page, limit, total }) });
  })
);

router.post(
  "/read-all",
  asyncHandler(async (req, res) => {
    await Notification.updateMany(
      { userId: req.user._id, inApp: true, read: false },
      { $set: { read: true, readAt: new Date() } }
    );
    res.json({ message: "All notifications marked as read.", unreadCount: 0 });
  })
);

router.post(
  "/:id/read",
  asyncHandler(async (req, res) => {
    const notification = await Notification.findOneAndUpdate(
      { _id: req.params.id, userId: req.user._id, inApp: true },
      { $set: { read: true, readAt: new Date() } },
      { new: true }
    ).lean();
    if (!notification) throw new HttpError(404, "Notification not found.");
    const unreadCount = await Notification.countDocuments({ userId: req.user._id, inApp: true, read: false });
    res.json({ notification: serializeNotification(notification), unreadCount });
  })
);

router.delete(
  "/:id",
  asyncHandler(async (req, res) => {
    const result = await Notification.deleteOne({ _id: req.params.id, userId: req.user._id, inApp: true });
    if (!result.deletedCount) throw new HttpError(404, "Notification not found.");
    const unreadCount = await Notification.countDocuments({ userId: req.user._id, inApp: true, read: false });
    res.json({ message: "Notification deleted.", unreadCount });
  })
);

export default router;
