import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { Opportunity } from "../models/Opportunity.js";
import { explainMatchWithLlm } from "../services/llmService.js";
import { baseActiveFilter, decorateOpportunities, paginationMeta, parsePaging } from "../services/opportunityService.js";
import { getPreferences, scoreMatch } from "../services/recommendationService.js";
import { asyncHandler, HttpError } from "../utils/httpError.js";
import { recommendExplainSchema } from "../validation/schemas.js";

const router = Router();
router.use(requireAuth);

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const now = new Date();
    const prefs = await getPreferences(req.user._id);
    const { page, limit, skip } = parsePaging(req.query, 12, 36);
    const minScore = Math.max(0, Math.min(100, Number.parseInt(req.query.minScore, 10) || 0));

    const candidates = await Opportunity.find(baseActiveFilter(now)).sort({ discoveredAt: -1, _id: -1 }).limit(600).lean();
    const scored = candidates
      .map((opp) => ({ opp, score: scoreMatch(prefs, opp, now).score }))
      .filter((entry) => entry.score >= minScore)
      .sort((a, b) => b.score - a.score || new Date(b.opp.discoveredAt).getTime() - new Date(a.opp.discoveredAt).getTime());

    const pageDocs = scored.slice(skip, skip + limit).map((entry) => entry.opp);
    const items = await decorateOpportunities(pageDocs, req.user._id, prefs);

    const profileReady = Boolean(
      (prefs.skills && prefs.skills.length > 0) ||
        (prefs.preferredCategories && prefs.preferredCategories.length > 0) ||
        (prefs.fullName && prefs.experienceLevel)
    );

    res.json({
      items,
      pagination: paginationMeta({ page, limit, total: scored.length }),
      profileReady,
      totalMatches: scored.filter((entry) => entry.score >= 60).length,
    });
  })
);

router.post(
  "/explain",
  validate(recommendExplainSchema),
  asyncHandler(async (req, res) => {
    const now = new Date();
    const opp = await Opportunity.findById(req.body.opportunityId).lean();
    if (!opp || opp.status === "removed") throw new HttpError(404, "Opportunity not found.");
    const prefs = await getPreferences(req.user._id);
    const match = scoreMatch(prefs, opp, now);
    const ai = await explainMatchWithLlm({ preferences: prefs, opportunity: opp, match });
    if (ai) {
      res.json({
        source: "ai",
        summary: ai.summary,
        reasons: ai.reasons,
        matchingSkills: match.matchingSkills,
        missingSkills: match.missingSkills,
        score: match.score,
        eligibilityNote: match.eligibilityNote,
      });
      return;
    }
    res.json({
      source: "rules",
      summary: `This opportunity matches your profile at ${match.score}%.`,
      reasons: match.reasons,
      matchingSkills: match.matchingSkills,
      missingSkills: match.missingSkills,
      score: match.score,
      eligibilityNote: match.eligibilityNote,
    });
  })
);

export default router;
