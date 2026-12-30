import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import { Application } from "../models/Application.js";
import { Notification } from "../models/Notification.js";
import { Opportunity } from "../models/Opportunity.js";
import { SavedOpportunity } from "../models/SavedOpportunity.js";
import { buildCalendarEvents } from "../services/calendarService.js";
import { baseActiveFilter } from "../services/opportunityService.js";
import { getPreferences, scoreMatch, serializePreferences } from "../services/recommendationService.js";
import { asyncHandler } from "../utils/httpError.js";
import { serializeApplication, serializeOpportunity } from "../utils/serializers.js";

const router = Router();
router.use(requireAuth);

const DAY_MS = 24 * 60 * 60 * 1000;
const RECOMMENDED_THRESHOLD = 60;

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const now = new Date();
    const userId = req.user._id;
    const weekAgo = new Date(now.getTime() - 7 * DAY_MS);
    const weekAhead = new Date(now.getTime() + 7 * DAY_MS);

    const [prefs, savedCount, applications, unreadNotifications, activeOpportunities, newThisWeek, candidates, upcomingEvents] =
      await Promise.all([
        getPreferences(userId),
        SavedOpportunity.countDocuments({ userId }),
        Application.find({ userId }).sort({ updatedAt: -1 }).populate("opportunityId", "title organization deadline status applyUrl").lean(),
        Notification.countDocuments({ userId, inApp: true, read: false }),
        Opportunity.countDocuments(baseActiveFilter(now)),
        Opportunity.countDocuments({ ...baseActiveFilter(now), discoveredAt: { $gte: weekAgo } }),
        Opportunity.find(baseActiveFilter(now)).sort({ discoveredAt: -1 }).limit(200).lean(),
        buildCalendarEvents(userId, now, weekAhead),
      ]);

    const scored = candidates
      .map((opp) => ({ opp, match: scoreMatch(prefs, opp, now) }))
      .sort((a, b) => b.match.score - a.match.score);
    const matches = scored.filter((entry) => entry.match.score >= RECOMMENDED_THRESHOLD);
    const recentMatches = matches.slice(0, 3).map((entry) => ({
      ...serializeOpportunity(entry.opp),
      saved: false,
      applicationStatus: null,
      match: entry.match,
    }));

    const activeApplications = applications.filter((app) => !["rejected", "withdrawn"].includes(app.status));
    const upcomingInterviews = activeApplications.filter(
      (app) => app.interviewDate && new Date(app.interviewDate).getTime() >= now.getTime()
    );

    res.json({
      stats: {
        savedCount,
        applicationCount: applications.length,
        activeApplications: activeApplications.length,
        upcomingInterviews: upcomingInterviews.length,
        unreadNotifications,
        activeOpportunities,
        recommendedCount: matches.length,
        newThisWeek,
        upcomingEventsCount: upcomingEvents.length,
      },
      upcomingEvents: upcomingEvents.slice(0, 6),
      recentMatches,
      recentApplications: applications.slice(0, 3).map(serializeApplication),
      profile: {
        fullName: prefs.fullName || "",
        isOnboarded: Boolean(req.user.isOnboarded),
        hasSkills: (prefs.skills || []).length > 0,
        preferences: serializePreferences(prefs),
      },
    });
  })
);

export default router;
