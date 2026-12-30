import Parser from "rss-parser";
import config from "../config/env.js";
import { CATEGORY_KEYS, COMPENSATION_TYPES } from "../constants.js";
import { DiscoveryLog } from "../models/DiscoveryLog.js";
import { Opportunity } from "../models/Opportunity.js";
import { Source } from "../models/Source.js";
import { SEED_OPPORTUNITIES } from "../seed/seedOpportunities.js";
import { istParts, istToUtc } from "../utils/dates.js";
import logger from "../utils/logger.js";
import { canonicalizeUrl, duplicateGroupKey, isHttpUrl, normalizeText, sha256, truncate } from "../utils/url.js";
import { notifyNewMatches } from "./notificationService.js";
import {
  canonicalSkillName,
  classifyCategory,
  detectCompensation,
  detectExperienceLevel,
  detectLocation,
  detectWorkMode,
  extractDeadline,
  extractEligibility,
  extractOpenDate,
  extractSkills,
  guessOrganization,
  htmlToText,
  skillKey,
  stripTitleNoise,
} from "./normalize.js";

const USER_AGENT = "OpporTrack/1.0 (+opportunity-discovery; contact: admin@opportrack.dev)";
const MAX_ITEMS_PER_SOURCE = 80;
const DAY_MS = 24 * 60 * 60 * 1000;

const rssParser = new Parser({
  timeout: 20000,
  headers: { "User-Agent": USER_AGENT, Accept: "application/rss+xml, application/atom+xml, application/xml, text/xml" },
});

function endOfDayIst(date) {
  const { year, month, day } = istParts(date);
  return istToUtc(year, month, day, 23, 59, 59, 999);
}

async function fetchJson(url) {
  const response = await fetch(url, {
    headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) {
    throw new Error(`Request failed with HTTP ${response.status}`);
  }
  return response.json();
}

function safeDate(value) {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value === "number") return new Date(value < 1e12 ? value * 1000 : value);
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

// ── Adapters ────────────────────────────────────────────────────────────────

function seedItems(now) {
  return SEED_OPPORTUNITIES.map((item) => {
    const deadline = item.daysFromNow === null || item.daysFromNow === undefined ? null : endOfDayIst(new Date(now.getTime() + item.daysFromNow * DAY_MS));
    return {
      ...item,
      externalId: item.key,
      deadline,
      applicationOpensAt: item.opensDaysFromNow !== undefined ? new Date(now.getTime() + item.opensDaysFromNow * DAY_MS) : null,
    };
  });
}

async function rssItems(source) {
  const feed = await rssParser.parseURL(source.url);
  const items = Array.isArray(feed.items) ? feed.items : [];
  return items.slice(0, MAX_ITEMS_PER_SOURCE).map((item) => ({
    title: item.title,
    description: item["content:encoded"] || item.content || item.contentSnippet || item.summary || "",
    applyUrl: item.link || item.guid,
    organization: source.config?.organization || "",
    tags: Array.isArray(item.categories) ? item.categories : [],
    externalId: item.guid || item.id || item.link || undefined,
    publishedAt: item.isoDate || item.pubDate,
  }));
}

async function remotiveItems(source) {
  const data = await fetchJson(source.url);
  const jobs = Array.isArray(data?.jobs) ? data.jobs : [];
  return jobs.slice(0, MAX_ITEMS_PER_SOURCE).map((job) => {
    const jobType = String(job.job_type || "").toLowerCase();
    let category;
    if (/intern/.test(jobType) || /intern/i.test(job.title || "")) category = "internship";
    else if (/contract|part/.test(jobType)) category = "part_time_job";
    return {
      title: job.title,
      organization: job.company_name,
      description: job.description,
      applyUrl: job.url,
      location: job.candidate_required_location || "Remote",
      isRemote: true,
      workMode: "remote",
      categoryHint: category || source.categoryHint || "full_time_job",
      tags: job.tags,
      salary: job.salary,
      externalId: job.id ? `remotive:${job.id}` : undefined,
      publishedAt: job.publication_date,
    };
  });
}

async function arbeitnowItems(source) {
  const data = await fetchJson(source.url);
  const rows = Array.isArray(data?.data) ? data.data : [];
  return rows.slice(0, MAX_ITEMS_PER_SOURCE).map((job) => ({
    title: job.title,
    organization: job.company_name,
    description: job.description,
    applyUrl: job.url,
    location: job.location,
    isRemote: Boolean(job.remote),
    workMode: job.remote ? "remote" : "onsite",
    categoryHint: source.categoryHint || "",
    tags: job.tags,
    externalId: job.slug ? `arbeitnow:${job.slug}` : undefined,
    publishedAt: job.created_at ? safeDate(job.created_at) : undefined,
  }));
}

async function remoteOkItems(source) {
  const data = await fetchJson(source.url);
  const rows = Array.isArray(data) ? data.filter((job) => job && job.position) : [];
  return rows.slice(0, MAX_ITEMS_PER_SOURCE).map((job) => ({
    title: `${job.position} at ${job.company || "Remote company"}`,
    organization: job.company,
    description: job.description,
    applyUrl: job.url || (job.slug ? `https://remoteok.com/remote-jobs/${job.slug}` : ""),
    location: job.location || "Remote",
    isRemote: true,
    workMode: "remote",
    categoryHint: source.categoryHint || "",
    tags: Array.isArray(job.tags) ? job.tags : [],
    salary: job.salary_min || job.salary_max ? `$${job.salary_min || "?"} – $${job.salary_max || "?"} / year` : "",
    externalId: job.id ? `remoteok:${job.id}` : undefined,
    publishedAt: job.date ? safeDate(job.date) : undefined,
  }));
}

export async function fetchSourceItems(source, now = new Date()) {
  switch (source.adapter || source.type) {
    case "seed":
      return seedItems(now);
    case "rss":
      return rssItems(source);
    case "remotive":
      return remotiveItems(source);
    case "arbeitnow":
      return arbeitnowItems(source);
    case "remoteok":
      return remoteOkItems(source);
    default:
      throw new Error(`Unsupported source adapter: ${source.adapter || source.type}`);
  }
}

// ── Normalization ───────────────────────────────────────────────────────────

/**
 * Convert a raw listing from any adapter into the normalized Opportunity shape.
 * Returns null when the item cannot be stored (no title or no valid http(s) URL).
 */
export function normalizeRawOpportunity(raw, source = {}, now = new Date()) {
  if (!raw || typeof raw !== "object") return null;
  const title = truncate(stripTitleNoise(raw.title), 240);
  if (!title) return null;

  const applyUrl = String(raw.applyUrl || raw.url || "").trim();
  if (!isHttpUrl(applyUrl)) return null;
  const canonicalUrl = canonicalizeUrl(applyUrl);
  if (!canonicalUrl) return null;

  const text = truncate(htmlToText(raw.description), 20000);
  const tagText = Array.isArray(raw.tags) ? raw.tags.join(" ") : String(raw.tags || "");
  const combined = [title, text, tagText].filter(Boolean).join("\n");

  const organization = truncate(String(raw.organization || "").trim() || guessOrganization(title), 160);
  const category = CATEGORY_KEYS.includes(raw.category)
    ? raw.category
    : classifyCategory(combined, raw.categoryHint || source.categoryHint || "");

  const skills = [];
  const seen = new Set();
  const candidates = [...(Array.isArray(raw.requiredSkills) ? raw.requiredSkills : []), ...extractSkills(combined)];
  for (const candidate of candidates) {
    const canonical = canonicalSkillName(candidate);
    const key = skillKey(canonical);
    if (!key || seen.has(key) || canonical.length > 50) continue;
    seen.add(key);
    skills.push(canonical);
  }

  const location = detectLocation(raw.location, text);
  const detectedMode = detectWorkMode(combined, raw.location).workMode;
  let workMode = ["remote", "hybrid", "onsite"].includes(raw.workMode) ? raw.workMode : detectedMode;
  let isRemote = raw.isRemote === true || workMode === "remote";
  if (isRemote && workMode !== "hybrid") workMode = "remote";
  if (!location && workMode === "onsite") workMode = "unknown";

  const comp = detectCompensation(text, raw, category);
  const isPaid = raw.isPaid === true ? true : raw.isPaid === false ? false : comp.isPaid;
  const compensationAmount = raw.compensationAmount !== undefined && raw.compensationAmount !== null ? Number(raw.compensationAmount) : comp.compensationAmount;
  const compensationType = COMPENSATION_TYPES.includes(raw.compensationType) ? raw.compensationType : comp.compensationType;

  const experienceLevel = detectExperienceLevel(raw.experienceLevel, combined, category);
  const deadline = extractDeadline(raw.deadline, combined, now);
  const applicationOpensAt = extractOpenDate(raw.applicationOpensAt, combined, now);
  const eligibility = raw.eligibility ? truncate(htmlToText(raw.eligibility), 900) : extractEligibility(text);

  const dedupeKey = sha256(canonicalUrl, 40);
  const duplicateGroupKeyValue = duplicateGroupKey(title, organization);

  const flagReasons = [];
  if (!organization) flagReasons.push("missing_organization");
  if (!deadline) flagReasons.push("missing_deadline");

  return {
    title,
    organization,
    category,
    description: text,
    eligibility,
    requiredSkills: skills,
    location: location || (isRemote ? "Remote" : ""),
    isRemote,
    workMode,
    compensationType,
    compensationText: comp.compensationText,
    compensationAmount: Number.isFinite(compensationAmount) ? compensationAmount : null,
    isPaid,
    experienceLevel,
    applicationOpensAt,
    deadline,
    applyUrl,
    canonicalUrl,
    externalId: truncate(String(raw.externalId || ""), 120),
    dedupeKey,
    duplicateGroupKey: duplicateGroupKeyValue,
    flagReasons,
    _verified: raw.verified === true,
  };
}

async function validateApplyLink(url) {
  try {
    const response = await fetch(url, {
      method: "HEAD",
      redirect: "follow",
      signal: AbortSignal.timeout(6000),
      headers: { "User-Agent": USER_AGENT },
    });
    if ([401, 403, 405, 429].includes(response.status)) {
      // Many sites block bots on HEAD; treat as "could not verify" rather than broken.
      return { valid: null, error: `HTTP ${response.status} (could not verify)` };
    }
    return { valid: response.status < 400, error: response.ok ? "" : `HTTP ${response.status}` };
  } catch (error) {
    return { valid: false, error: String(error.message || error).slice(0, 200) };
  }
}

function sameValue(a, b) {
  if (a instanceof Date || b instanceof Date) {
    return new Date(a).getTime() === new Date(b).getTime();
  }
  return String(a ?? "") === String(b ?? "");
}

async function upsertOpportunity(data, source, now, { validateLink }) {
  const verifiedHint = data._verified === true;
  delete data._verified;

  const existing = await Opportunity.findOne({ dedupeKey: data.dedupeKey });
  if (existing) {
    const updates = {};
    const assignIfChanged = (field, value) => {
      if (value === undefined || value === null || value === "") return;
      if (!sameValue(existing[field], value)) updates[field] = value;
    };
    assignIfChanged("title", data.title);
    assignIfChanged("organization", data.organization);
    assignIfChanged("category", data.category);
    assignIfChanged("description", data.description);
    assignIfChanged("eligibility", data.eligibility);
    assignIfChanged("location", data.location);
    assignIfChanged("workMode", data.workMode);
    assignIfChanged("isRemote", data.isRemote);
    assignIfChanged("compensationType", data.compensationType);
    assignIfChanged("compensationText", data.compensationText);
    assignIfChanged("compensationAmount", data.compensationAmount);
    assignIfChanged("isPaid", data.isPaid);
    assignIfChanged("experienceLevel", data.experienceLevel);
    assignIfChanged("applyUrl", data.applyUrl);
    assignIfChanged("canonicalUrl", data.canonicalUrl);
    assignIfChanged("externalId", data.externalId);
    if (data.deadline) assignIfChanged("deadline", data.deadline);
    if (data.applicationOpensAt && !existing.applicationOpensAt) updates.applicationOpensAt = data.applicationOpensAt;

    const mergedSkills = [...new Set([...(existing.requiredSkills || []), ...(data.requiredSkills || [])])];
    if (mergedSkills.length !== (existing.requiredSkills || []).length) updates.requiredSkills = mergedSkills;

    // Clear auto "missing_*" flags once the data is present.
    const missingFlags = new Set((existing.flagReasons || []).filter((reason) => reason.startsWith("missing_")));
    if (missingFlags.size > 0) {
      const merged = { ...existing.toObject(), ...updates };
      if (merged.organization) missingFlags.delete("missing_organization");
      if (merged.deadline) missingFlags.delete("missing_deadline");
      const otherFlags = (existing.flagReasons || []).filter((reason) => !reason.startsWith("missing_"));
      const finalFlags = [...otherFlags, ...missingFlags];
      if (finalFlags.length !== (existing.flagReasons || []).length) {
        updates.flagReasons = finalFlags;
        if (finalFlags.length === 0 && existing.verificationStatus === "flagged") updates.verificationStatus = "unverified";
      }
    }

    if (existing.status === "expired" && data.deadline && data.deadline.getTime() > now.getTime()) {
      updates.status = "active";
    }

    const changed = Object.keys(updates).length > 0;
    updates.lastSeenAt = now;
    await Opportunity.updateOne({ _id: existing._id }, { $set: updates });
    return { action: changed ? "updated" : "skipped", doc: existing };
  }

  const flagReasons = [...data.flagReasons];
  let possibleDuplicateOf = null;
  if (data.duplicateGroupKey) {
    const twin = await Opportunity.findOne({
      duplicateGroupKey: data.duplicateGroupKey,
      status: { $in: ["active", "expired"] },
    }).select("_id");
    if (twin) {
      possibleDuplicateOf = twin._id;
      if (!flagReasons.includes("possible_duplicate")) flagReasons.push("possible_duplicate");
    }
  }

  const expired = Boolean(data.deadline && data.deadline.getTime() <= now.getTime());
  const payload = {
    ...data,
    flagReasons,
    verificationStatus: flagReasons.length > 0 ? "flagged" : verifiedHint ? "verified" : "unverified",
    possibleDuplicateOf,
    source: source._id,
    sourceName: source.name,
    sourceType: source.type,
    status: expired ? "expired" : "active",
    discoveredAt: now,
    lastSeenAt: now,
    linkValid: null,
    linkCheckedAt: null,
    linkCheckError: "",
  };

  if (validateLink) {
    const check = await validateApplyLink(data.applyUrl);
    payload.linkValid = check.valid;
    payload.linkCheckedAt = now;
    payload.linkCheckError = check.error || "";
    if (check.valid === false) {
      if (!payload.flagReasons.includes("broken_link")) payload.flagReasons.push("broken_link");
      payload.verificationStatus = "flagged";
    }
  }

  const doc = await Opportunity.create(payload);
  return {
    action: expired ? "expired" : "created",
    doc,
    flagged: payload.flagReasons.length > 0,
    expired,
  };
}

/**
 * Run discovery for one source: fetch, normalize, dedupe, upsert, expire and
 * notify. Always records a DiscoveryLog and updates Source status fields.
 */
export async function runDiscoveryForSource(source, { triggeredBy = "scheduler", now = new Date(), notify = true } = {}) {
  const startedAt = new Date();
  const log = await DiscoveryLog.create({
    sourceId: source._id,
    sourceName: source.name,
    sourceType: source.type,
    adapter: source.adapter || source.type,
    startedAt,
    status: "running",
    triggeredBy,
  });
  await Source.updateOne({ _id: source._id }, { $set: { lastStatus: "running" } });

  const stats = { fetched: 0, created: 0, updated: 0, skipped: 0, flagged: 0, expired: 0 };
  const errors = [];
  const newActive = [];
  let status = "success";

  try {
    const items = await fetchSourceItems(source, now);
    stats.fetched = items.length;
    for (const raw of items) {
      try {
        const data = normalizeRawOpportunity(raw, source, now);
        if (!data) {
          stats.skipped += 1;
          continue;
        }
        const result = await upsertOpportunity(data, source, now, {
          validateLink: config.linkValidationEnabled && source.type !== "seed",
        });
        if (result.action === "created") {
          stats.created += 1;
          if (result.flagged) stats.flagged += 1;
          if (!result.expired) newActive.push(result.doc);
        } else if (result.action === "expired") {
          stats.created += 1;
          stats.expired += 1;
          if (result.flagged) stats.flagged += 1;
        } else if (result.action === "updated") {
          stats.updated += 1;
        } else {
          stats.skipped += 1;
        }
      } catch (error) {
        errors.push(`item error: ${String(error.message || error).slice(0, 200)}`);
      }
    }

    // Expire any active opportunity whose deadline has passed.
    const sweep = await Opportunity.updateMany(
      { status: "active", deadline: { $ne: null, $lt: now } },
      { $set: { status: "expired" } }
    );
    stats.expired += sweep.modifiedCount || 0;

    if (notify) {
      for (const opportunity of newActive) {
        try {
          await notifyNewMatches(opportunity);
        } catch (error) {
          errors.push(`notify error: ${String(error.message || error).slice(0, 200)}`);
        }
      }
    }

    status = errors.length === 0 ? "success" : stats.created + stats.updated + stats.skipped > 0 ? "partial" : "failed";
  } catch (error) {
    errors.push(String(error.message || error).slice(0, 300));
    status = "failed";
  }

  const finishedAt = new Date();
  log.finishedAt = finishedAt;
  log.status = status;
  log.fetched = stats.fetched;
  log.created = stats.created;
  log.updated = stats.updated;
  log.skipped = stats.skipped;
  log.flagged = stats.flagged;
  log.expired = stats.expired;
  log.errors = errors.slice(0, 20);
  log.durationMs = finishedAt.getTime() - startedAt.getTime();
  await log.save();

  await Source.updateOne(
    { _id: source._id },
    {
      $set: {
        lastRunAt: finishedAt,
        lastStatus: status,
        lastError: errors[0] || "",
        lastRunStats: stats,
      },
    }
  );
  logger.info(
    `Discovery ${source.name}: status=${status} fetched=${stats.fetched} created=${stats.created} updated=${stats.updated} skipped=${stats.skipped} expired=${stats.expired}`
  );
  return log;
}

/**
 * Run discovery across enabled sources (or a single source). Scheduled runs
 * respect each source's fetchIntervalMinutes; seed sources only run once
 * automatically so their relative demo deadlines stay stable.
 */
export async function runDiscoveryAll({ triggeredBy = "manual", now = new Date(), sourceId = null, notify = true } = {}) {
  const filter = sourceId ? { _id: sourceId } : { enabled: true };
  const sources = await Source.find(filter).sort({ createdAt: 1 });
  const scheduled = triggeredBy === "scheduler";
  const logs = [];
  for (const source of sources) {
    if (scheduled && !sourceId && source.lastRunAt) {
      const elapsed = now.getTime() - new Date(source.lastRunAt).getTime();
      if (source.type === "seed") continue;
      const intervalMs = Math.max(5, source.fetchIntervalMinutes || 60) * 60 * 1000;
      if (elapsed < intervalMs) continue;
    }
    const log = await runDiscoveryForSource(source, { triggeredBy, now, notify });
    logs.push(log);
  }
  return logs;
}

export default { runDiscoveryAll, runDiscoveryForSource, normalizeRawOpportunity, fetchSourceItems };
