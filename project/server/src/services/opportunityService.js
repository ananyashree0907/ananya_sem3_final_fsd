import { Application } from "../models/Application.js";
import { SavedOpportunity } from "../models/SavedOpportunity.js";
import { serializeOpportunity } from "../utils/serializers.js";
import { scoreMatch } from "./recommendationService.js";

/** Opportunities that are live: active status and not past their deadline. */
export function baseActiveFilter(now = new Date()) {
  return {
    status: "active",
    flagReasons: { $ne: "possible_duplicate" },
    $or: [{ deadline: null }, { deadline: { $gte: now } }],
  };
}

export function parsePaging(query, defaultLimit = 9, maxLimit = 50) {
  const page = Math.max(1, Number.parseInt(query?.page, 10) || 1);
  const rawLimit = Number.parseInt(query?.limit, 10) || defaultLimit;
  const limit = Math.min(maxLimit, Math.max(1, rawLimit));
  return { page, limit, skip: (page - 1) * limit };
}

export function paginationMeta({ page, limit, total }) {
  return { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) };
}

/**
 * Adds per-user fields to opportunity docs: saved flag, application status and
 * the explainable match object.
 */
export async function decorateOpportunities(opportunities, userId, prefs) {
  if (!opportunities.length) return [];
  const ids = opportunities.map((opp) => opp._id);
  const [savedDocs, appDocs] = await Promise.all([
    SavedOpportunity.find({ userId, opportunityId: { $in: ids } }).select("opportunityId").lean(),
    Application.find({ userId, opportunityId: { $in: ids } }).select("opportunityId status").sort({ updatedAt: -1 }).lean(),
  ]);
  const savedSet = new Set(savedDocs.map((doc) => String(doc.opportunityId)));
  const appMap = new Map();
  for (const doc of appDocs) {
    const key = String(doc.opportunityId);
    if (!appMap.has(key)) appMap.set(key, doc.status);
  }
  return opportunities.map((opp) => ({
    ...serializeOpportunity(opp),
    saved: savedSet.has(String(opp._id)),
    applicationStatus: appMap.get(String(opp._id)) || null,
    match: scoreMatch(prefs, opp),
  }));
}

export default { baseActiveFilter, parsePaging, paginationMeta, decorateOpportunities };
