import { DEFAULT_CATEGORIES } from "../constants.js";
import { canonicalizeUrl, isHttpUrl } from "./url.js";

export const codeToId = (value) => (value ? String(value._id ? value._id : value) : null);

export function serializeUser(user) {
  if (!user) return null;
  if (typeof user.toSafeJSON === "function") return user.toSafeJSON();
  return {
    id: String(user._id || user.id),
    name: user.name || "",
    email: user.email,
    role: user.role,
    isOnboarded: Boolean(user.isOnboarded),
    isActive: user.isActive !== false,
    authProvider: user.authProvider,
    createdAt: user.createdAt,
    lastLoginAt: user.lastLoginAt || null,
  };
}

export function serializeOpportunity(opportunity) {
  if (!opportunity) return null;
  const raw = typeof opportunity.toObject === "function" ? opportunity.toObject() : opportunity;
  return {
    id: String(raw._id),
    title: raw.title,
    organization: raw.organization || "",
    category: raw.category,
    description: raw.description || "",
    eligibility: raw.eligibility || "",
    requiredSkills: raw.requiredSkills || [],
    location: raw.location || "",
    isRemote: Boolean(raw.isRemote),
    workMode: raw.workMode || "unknown",
    compensationType: raw.compensationType || "unknown",
    compensationText: raw.compensationText || "",
    compensationAmount: raw.compensationAmount ?? null,
    isPaid: Boolean(raw.isPaid),
    experienceLevel: raw.experienceLevel || "any",
    applicationOpensAt: raw.applicationOpensAt || null,
    deadline: raw.deadline || null,
    applyUrl: raw.applyUrl,
    sourceName: raw.sourceName || "",
    sourceType: raw.sourceType || "",
    verificationStatus: raw.verificationStatus || "unverified",
    status: raw.status || "active",
    flagReasons: raw.flagReasons || [],
    possibleDuplicateOf: codeToId(raw.possibleDuplicateOf),
    discoveredAt: raw.discoveredAt,
    lastSeenAt: raw.lastSeenAt,
    views: raw.views || 0,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

export function serializeApplication(application) {
  if (!application) return null;
  const raw = typeof application.toObject === "function" ? application.toObject() : application;
  const opp = raw.opportunityId && typeof raw.opportunityId === "object" && raw.opportunityId._id ? raw.opportunityId : null;
  return {
    id: String(raw._id),
    userId: codeToId(raw.userId),
    opportunityId: codeToId(raw.opportunityId),
    opportunity: opp
      ? {
          id: String(opp._id),
          title: opp.title,
          organization: opp.organization || "",
          deadline: opp.deadline || null,
          status: opp.status,
          applyUrl: opp.applyUrl,
        }
      : null,
    title: raw.title,
    organization: raw.organization || "",
    category: raw.category || "",
    jobUrl: raw.jobUrl || "",
    location: raw.location || "",
    status: raw.status,
    applicationDate: raw.applicationDate || null,
    deadline: raw.deadline || null,
    interviewDate: raw.interviewDate || null,
    followUpDate: raw.followUpDate || null,
    notes: raw.notes || "",
    statusHistory: (raw.statusHistory || []).map((entry) => ({
      status: entry.status,
      at: entry.at,
      note: entry.note || "",
    })),
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

export function serializeNotification(notification) {
  if (!notification) return null;
  const raw = typeof notification.toObject === "function" ? notification.toObject() : notification;
  return {
    id: String(raw._id),
    type: raw.type,
    title: raw.title,
    message: raw.message || "",
    link: raw.link || "",
    opportunityId: codeToId(raw.opportunityId),
    applicationId: codeToId(raw.applicationId),
    reminderId: codeToId(raw.reminderId),
    inApp: raw.inApp !== false,
    email: Boolean(raw.email),
    emailStatus: raw.emailStatus || "none",
    read: Boolean(raw.read),
    readAt: raw.readAt || null,
    createdAt: raw.createdAt,
  };
}

export function serializeSource(source) {
  if (!source) return null;
  const raw = typeof source.toObject === "function" ? source.toObject() : source;
  return {
    id: String(raw._id),
    name: raw.name,
    type: raw.type,
    adapter: raw.adapter || raw.type,
    url: raw.url || "",
    categoryHint: raw.categoryHint || "",
    enabled: raw.enabled !== false,
    config: raw.config || {},
    fetchIntervalMinutes: raw.fetchIntervalMinutes ?? 60,
    lastRunAt: raw.lastRunAt || null,
    lastStatus: raw.lastStatus || "never",
    lastError: raw.lastError || "",
    lastRunStats: raw.lastRunStats || null,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

export function serializeCategory(category) {
  if (!category) return null;
  const raw = typeof category.toObject === "function" ? category.toObject() : category;
  return {
    id: String(raw._id),
    key: raw.key,
    name: raw.name,
    description: raw.description || "",
    color: raw.color || "#4f46e5",
    icon: raw.icon || "Sparkles",
    order: raw.order ?? 99,
    isActive: raw.isActive !== false,
  };
}

export function serializeSaved(entry, opportunity = null) {
  const raw = typeof entry.toObject === "function" ? entry.toObject() : entry;
  return {
    id: String(raw._id),
    opportunityId: codeToId(raw.opportunityId),
    folder: raw.folder || "General",
    tags: raw.tags || [],
    notes: raw.notes || "",
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
    ...(opportunity !== undefined ? { opportunity } : {}),
  };
}

/** Normalize a URL coming from an external feed; returns "" when unusable. */
export function safeExternalUrl(value) {
  if (!isHttpUrl(value)) return "";
  return canonicalizeUrl(value) || String(value).trim();
}

export function categoryColorMap(categories = []) {
  const map = Object.fromEntries(DEFAULT_CATEGORIES.map((category) => [category.key, category.color]));
  for (const category of categories) map[category.key] = category.color || map[category.key] || "#4f46e5";
  return map;
}
