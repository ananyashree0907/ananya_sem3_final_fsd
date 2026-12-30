import { Router } from "express";
import { EXPERIENCE_LEVELS } from "../constants.js";
import { requireAuth } from "../middleware/auth.js";
import { Application } from "../models/Application.js";
import { Opportunity } from "../models/Opportunity.js";
import { SavedOpportunity } from "../models/SavedOpportunity.js";
import { canonicalSkillName } from "../services/normalize.js";
import { baseActiveFilter, decorateOpportunities, paginationMeta, parsePaging } from "../services/opportunityService.js";
import { getPreferences, scoreMatch } from "../services/recommendationService.js";
import { asyncHandler, HttpError } from "../utils/httpError.js";
import { serializeApplication, serializeOpportunity, serializeSaved } from "../utils/serializers.js";
import { escapeRegex } from "../utils/url.js";

const router = Router();
router.use(requireAuth);

const SORTS = new Set(["newest", "closing_soon", "relevance"]);

export function buildOpportunityFilter(query, now = new Date()) {
  const conditions = [baseActiveFilter(now)];

  const q = String(query.q || "").trim().slice(0, 120);
  if (q) {
    const regex = new RegExp(escapeRegex(q), "i");
    conditions.push({
      $or: [{ title: regex }, { organization: regex }, { description: regex }, { requiredSkills: regex }, { location: regex }],
    });
  }

  const categories = String(query.category || "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean)
    .slice(0, 10);
  if (categories.length) conditions.push({ category: { $in: categories } });

  const skills = String(query.skills || "")
    .split(",")
    .map((value) => canonicalSkillName(value))
    .filter(Boolean)
    .slice(0, 10);
  if (skills.length) {
    conditions.push({ requiredSkills: { $in: skills.map((skill) => new RegExp(`^${escapeRegex(skill)}$`, "i")) } });
  }

  const location = String(query.location || "").trim().slice(0, 80);
  if (location) conditions.push({ location: new RegExp(escapeRegex(location), "i") });

  const workMode = String(query.workMode || "").trim().toLowerCase();
  if (workMode === "remote") conditions.push({ $or: [{ workMode: "remote" }, { isRemote: true }] });
  else if (workMode === "hybrid" || workMode === "onsite") conditions.push({ workMode });

  const paid = String(query.paid || "").trim().toLowerCase();
  if (paid === "paid") conditions.push({ isPaid: true });
  else if (paid === "unpaid") conditions.push({ isPaid: false });

  const experienceLevel = String(query.experienceLevel || "").trim().toLowerCase();
  if (EXPERIENCE_LEVELS.includes(experienceLevel)) conditions.push({ experienceLevel });

  const deadlineFrom = query.deadlineFrom ? new Date(String(query.deadlineFrom)) : null;
  const deadlineTo = query.deadlineTo ? new Date(String(query.deadlineTo)) : null;
  if ((deadlineFrom && !Number.isNaN(deadlineFrom.getTime())) || (deadlineTo && !Number.isNaN(deadlineTo.getTime()))) {
    const range = {};
    if (deadlineFrom && !Number.isNaN(deadlineFrom.getTime())) range.$gte = deadlineFrom;
    if (deadlineTo && !Number.isNaN(deadlineTo.getTime())) range.$lte = deadlineTo;
    conditions.push({ deadline: range });
  }

  return { $and: conditions };
}

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const now = new Date();
    const prefs = await getPreferences(req.user._id);
    const { page, limit, skip } = parsePaging(req.query, 9, 48);
    const sort = SORTS.has(String(req.query.sort)) ? String(req.query.sort) : "newest";
    const filter = buildOpportunityFilter(req.query, now);

    let docs;
    let total;
    if (sort === "relevance") {
      const candidates = await Opportunity.find(filter).sort({ discoveredAt: -1, _id: -1 }).limit(600).lean();
      const scored = candidates
        .map((opp) => ({ opp, score: scoreMatch(prefs, opp, now).score }))
        .sort((a, b) => b.score - a.score || new Date(b.opp.discoveredAt).getTime() - new Date(a.opp.discoveredAt).getTime());
      total = scored.length;
      docs = scored.slice(skip, skip + limit).map((entry) => entry.opp);
    } else {
      const sortSpec = sort === "closing_soon" ? { deadline: 1, discoveredAt: -1 } : { discoveredAt: -1, _id: -1 };
      const [count, found] = await Promise.all([
        Opportunity.countDocuments(filter),
        Opportunity.find(filter).sort(sortSpec).skip(skip).limit(limit).lean(),
      ]);
      total = count;
      docs = found;
    }

    const items = await decorateOpportunities(docs, req.user._id, prefs);
    res.json({ items, pagination: paginationMeta({ page, limit, total }), sort });
  })
);

router.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const now = new Date();
    const opp = await Opportunity.findById(req.params.id).lean();
    if (!opp || opp.status === "removed") throw new HttpError(404, "Opportunity not found.");
    const prefs = await getPreferences(req.user._id);
    const [saved, application, related] = await Promise.all([
      SavedOpportunity.findOne({ userId: req.user._id, opportunityId: opp._id }).lean(),
      Application.findOne({ userId: req.user._id, opportunityId: opp._id }).sort({ updatedAt: -1 }).lean(),
      Opportunity.find({
        ...baseActiveFilter(now),
        category: opp.category,
        _id: { $ne: opp._id },
      })
        .sort({ discoveredAt: -1 })
        .limit(3)
        .lean(),
    ]);
    Opportunity.updateOne({ _id: opp._id }, { $inc: { views: 1 } }).catch(() => {});
    res.json({
      opportunity: {
        ...serializeOpportunity(opp),
        saved: Boolean(saved),
        applicationStatus: application?.status || null,
        match: scoreMatch(prefs, opp, now),
      },
      saved: saved ? serializeSaved(saved, null) : null,
      application: application ? serializeApplication(application) : null,
      related: related.map((item) => ({
        ...serializeOpportunity(item),
        saved: false,
        applicationStatus: null,
        match: scoreMatch(prefs, item, now),
      })),
    });
  })
);

export default router;
