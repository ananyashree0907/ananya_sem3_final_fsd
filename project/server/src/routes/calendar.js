import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import { buildCalendarEvents } from "../services/calendarService.js";
import { asyncHandler } from "../utils/httpError.js";

const router = Router();
router.use(requireAuth);

const MAX_RANGE_DAYS = 400;

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const now = new Date();
    let start = req.query.start ? new Date(String(req.query.start)) : new Date(now.getTime() - 31 * 24 * 60 * 60 * 1000);
    let end = req.query.end ? new Date(String(req.query.end)) : new Date(now.getTime() + 62 * 24 * 60 * 60 * 1000);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      return res.status(400).json({ error: { message: "start and end must be valid dates." } });
    }
    if (end.getTime() <= start.getTime()) {
      return res.status(400).json({ error: { message: "end must be after start." } });
    }
    // Clamp absurdly wide ranges to keep queries cheap.
    const maxEnd = new Date(start.getTime() + MAX_RANGE_DAYS * 24 * 60 * 60 * 1000);
    if (end.getTime() > maxEnd.getTime()) end = maxEnd;

    const events = await buildCalendarEvents(req.user._id, start, end);
    res.json({ events, range: { start, end } });
  })
);

export default router;
