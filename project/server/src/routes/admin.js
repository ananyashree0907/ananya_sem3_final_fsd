import { Router } from "express";
import { CATEGORY_KEYS } from "../constants.js";
import { requireAdmin, requireAuth } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { AdminLog } from "../models/AdminLog.js";
import { Application } from "../models/Application.js";
import { Category } from "../models/Category.js";
import { DiscoveryLog } from "../models/DiscoveryLog.js";
import { EmailLog } from "../models/EmailLog.js";
import { Notification } from "../models/Notification.js";
import { Opportunity } from "../models/Opportunity.js";
import { Reminder } from "../models/Reminder.js";
import { SavedOpportunity } from "../models/SavedOpportunity.js";
import { Source } from "../models/Source.js";
import { User } from "../models/User.js";
import { listCategories } from "../services/categoryService.js";
import { runDiscoveryAll, runDiscoveryForSource } from "../services/discoveryService.js";
import { paginationMeta, parsePaging } from "../services/opportunityService.js";
import { cancelAllPendingDeadlineReminders } from "../services/reminderService.js";
import { logAdmin } from "../utils/audit.js";
import { asyncHandler, HttpError } from "../utils/httpError.js";
import { serializeCategory, serializeOpportunity, serializeSource, serializeUser } from "../utils/serializers.js";
import { escapeRegex, isHttpUrl } from "../utils/url.js";
import {
  adminUserUpdateSchema,
  categoryCreateSchema,
  categoryUpdateSchema,
  opportunityAdminUpdateSchema,
  sourceCreateSchema,
  sourceUpdateSchema,
} from "../validation/schemas.js";

const router = Router();
router.use(requireAuth, requireAdmin);

function serializeDiscoveryLog(log) {
  if (!log) return null;
  const raw = typeof log.toObject === "function" ? log.toObject() : log;
  return {
    id: String(raw._id),
    sourceId: raw.sourceId ? String(raw.sourceId) : null,
    sourceName: raw.sourceName || "",
    sourceType: raw.sourceType || "",
    adapter: raw.adapter || "",
    startedAt: raw.startedAt,
    finishedAt: raw.finishedAt || null,
    status: raw.status,
    fetched: raw.fetched || 0,
    created: raw.created || 0,
    updated: raw.updated || 0,
    skipped: raw.skipped || 0,
    flagged: raw.flagged || 0,
    expired: raw.expired || 0,
    errors: raw.errors || [],
    durationMs: raw.durationMs || 0,
    triggeredBy: raw.triggeredBy || "scheduler",
  };
}

/** Validate the merged shape of a source document. Mutates input.adapter/url defaults. */
function validateSourceShape(input) {
  if (input.categoryHint && !CATEGORY_KEYS.includes(input.categoryHint)) {
    throw new HttpError(400, `categoryHint must be one of: ${CATEGORY_KEYS.join(", ")}`);
  }
  if (input.type === "seed") {
    input.adapter = "seed";
    if (!input.url) input.url = "seed://builtin";
    return;
  }
  if (input.type === "rss") {
    input.adapter = "generic";
  } else if (input.type === "json") {
    if (!["remotive", "arbeitnow", "remoteok"].includes(input.adapter)) {
      throw new HttpError(400, "JSON sources need an adapter: remotive, arbeitnow or remoteok.");
    }
  } else {
    throw new HttpError(400, "Source type must be rss, json or seed.");
  }
  if (!isHttpUrl(input.url)) {
    throw new HttpError(400, "Source URL must start with http:// or https://.");
  }
}

// ── Overview ────────────────────────────────────────────────────────────────

router.get(
  "/stats",
  asyncHandler(async (req, res) => {
    const now = new Date();
    const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const [
      totalUsers,
      activeUsers,
      onboardedUsers,
      oppByStatus,
      flaggedCount,
      sources,
      savedCount,
      applicationCount,
      emailAgg,
      latestLog,
      categoryAgg,
      newOppPerDay,
      adminLogsCount,
    ] = await Promise.all([
      User.countDocuments({}),
      User.countDocuments({ isActive: true }),
      User.countDocuments({ isOnboarded: true }),
      Opportunity.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
      Opportunity.countDocuments({ verificationStatus: "flagged" }),
      Source.find({}).lean(),
      SavedOpportunity.countDocuments({}),
      Application.countDocuments({}),
      EmailLog.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
      DiscoveryLog.findOne({}).sort({ startedAt: -1 }).lean(),
      Opportunity.aggregate([
        { $match: { status: "active" } },
        { $group: { _id: "$category", count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]),
      DiscoveryLog.aggregate([
        { $match: { startedAt: { $gte: weekAgo } } },
        {
          $group: {
            _id: { $dateToString: { format: "%Y-%m-%d", date: "$startedAt", timezone: "Asia/Kolkata" } },
            created: { $sum: "$created" },
            runs: { $sum: 1 },
            failedRuns: { $sum: { $cond: [{ $eq: ["$status", "failed"] }, 1, 0] } },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      AdminLog.countDocuments({}),
    ]);

    const statusMap = { active: 0, expired: 0, archived: 0, removed: 0 };
    let totalOpportunities = 0;
    for (const row of oppByStatus) {
      statusMap[row._id] = row.count;
      totalOpportunities += row.count;
    }
    const emails = { sent: 0, failed: 0, skipped: 0 };
    for (const row of emailAgg) emails[row._id] = row.count;

    res.json({
      users: { total: totalUsers, active: activeUsers, onboarded: onboardedUsers },
      opportunities: {
        total: totalOpportunities,
        active: statusMap.active || 0,
        expired: statusMap.expired || 0,
        archived: statusMap.archived || 0,
        removed: statusMap.removed || 0,
        flagged: flaggedCount,
      },
      sources: {
        total: sources.length,
        active: sources.filter((source) => source.enabled !== false).length,
        failing: sources.filter((source) => source.lastStatus === "failed").length,
        items: sources.map(serializeSource),
      },
      saved: savedCount,
      applications: applicationCount,
      emails,
      latestDiscovery: serializeDiscoveryLog(latestLog),
      newOpportunitiesPerDay: newOppPerDay.map((row) => ({
        date: row._id,
        created: row.created,
        runs: row.runs,
        failedRuns: row.failedRuns,
      })),
      categoryBreakdown: categoryAgg.map((row) => ({ category: row._id, count: row.count })),
      adminLogsCount,
    });
  })
);

// ── Users ───────────────────────────────────────────────────────────────────

router.get(
  "/users",
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = parsePaging(req.query, 15, 50);
    const filter = {};
    const q = String(req.query.q || "").trim().slice(0, 100);
    if (q) {
      const regex = new RegExp(escapeRegex(q), "i");
      filter.$or = [{ email: regex }, { name: regex }];
    }
    if (req.query.role === "user" || req.query.role === "admin") filter.role = req.query.role;
    const [total, docs] = await Promise.all([
      User.countDocuments(filter),
      User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    ]);
    res.json({ items: docs.map(serializeUser), pagination: paginationMeta({ page, limit, total }) });
  })
);

router.patch(
  "/users/:id",
  validate(adminUserUpdateSchema),
  asyncHandler(async (req, res) => {
    const user = await User.findById(req.params.id);
    if (!user) throw new HttpError(404, "User not found.");
    const isSelf = String(user._id) === String(req.user._id);
    if (isSelf && (req.body.role === "user" || req.body.isActive === false)) {
      throw new HttpError(400, "You cannot deactivate or demote your own admin account.");
    }
    const willLoseAdmin = user.role === "admin" && (req.body.role === "user" || req.body.isActive === false);
    if (willLoseAdmin) {
      const otherAdmins = await User.countDocuments({ _id: { $ne: user._id }, role: "admin", isActive: true });
      if (otherAdmins === 0) throw new HttpError(400, "At least one active admin account is required.");
    }
    const changes = {};
    if (req.body.role !== undefined && req.body.role !== user.role) {
      user.role = req.body.role;
      changes.role = req.body.role;
    }
    if (req.body.isActive !== undefined && req.body.isActive !== user.isActive) {
      user.isActive = req.body.isActive;
      changes.isActive = req.body.isActive;
      if (!req.body.isActive) user.tokenVersion = (user.tokenVersion || 0) + 1;
    }
    await user.save();
    if (changes.isActive === false) {
      await Notification.create({
        userId: user._id,
        type: "account",
        title: "Your account has been deactivated",
        message: "An administrator has deactivated your OpporTrack account. Contact support for assistance.",
        inApp: true,
        email: false,
        dedupeKey: `account_deactivated:${user._id}:${Date.now()}`,
      }).catch(() => {});
    }
    await logAdmin(req.user._id, "user.update", "User", user._id, changes);
    res.json({ user: serializeUser(user) });
  })
);

// ── Sources ─────────────────────────────────────────────────────────────────

router.get(
  "/sources",
  asyncHandler(async (req, res) => {
    const sources = await Source.find({}).sort({ createdAt: 1 }).lean();
    res.json({ items: sources.map(serializeSource) });
  })
);

router.post(
  "/sources",
  validate(sourceCreateSchema),
  asyncHandler(async (req, res) => {
    const body = req.body;
    if (body.type === "seed") {
      throw new HttpError(400, "The built-in seed source is created automatically and cannot be duplicated.");
    }
    validateSourceShape(body);
    const existing = await Source.findOne({ name: body.name }).select("_id").lean();
    if (existing) throw new HttpError(409, "A source with this name already exists.");
    const source = await Source.create({
      name: body.name,
      type: body.type,
      adapter: body.adapter,
      url: body.url,
      categoryHint: body.categoryHint || "",
      enabled: body.enabled !== false,
      config: body.config || {},
      fetchIntervalMinutes: body.fetchIntervalMinutes || 60,
    });
    await logAdmin(req.user._id, "source.create", "Source", source._id, { name: source.name, type: source.type });
    res.status(201).json({ source: serializeSource(source) });
  })
);

router.patch(
  "/sources/:id",
  validate(sourceUpdateSchema),
  asyncHandler(async (req, res) => {
    const source = await Source.findById(req.params.id);
    if (!source) throw new HttpError(404, "Source not found.");
    const merged = {
      name: req.body.name ?? source.name,
      type: req.body.type ?? source.type,
      adapter: req.body.adapter ?? source.adapter,
      url: req.body.url ?? source.url,
      categoryHint: req.body.categoryHint ?? source.categoryHint,
      enabled: req.body.enabled ?? source.enabled,
      config: req.body.config ?? source.config,
      fetchIntervalMinutes: req.body.fetchIntervalMinutes ?? source.fetchIntervalMinutes,
    };
    if (source.type === "seed" && (merged.type !== "seed" || merged.adapter !== "seed")) {
      throw new HttpError(400, "The built-in seed source keeps its type.");
    }
    if (source.type !== "seed" && merged.type === "seed") {
      throw new HttpError(400, "Sources cannot be converted into the seed source.");
    }
    validateSourceShape(merged);
    if (merged.name !== source.name) {
      const clash = await Source.findOne({ name: merged.name, _id: { $ne: source._id } }).select("_id").lean();
      if (clash) throw new HttpError(409, "A source with this name already exists.");
    }
    Object.assign(source, merged);
    await source.save();
    await logAdmin(req.user._id, "source.update", "Source", source._id, req.body);
    res.json({ source: serializeSource(source) });
  })
);

router.delete(
  "/sources/:id",
  asyncHandler(async (req, res) => {
    const source = await Source.findById(req.params.id);
    if (!source) throw new HttpError(404, "Source not found.");
    if (source.type === "seed") throw new HttpError(400, "The built-in seed source cannot be deleted; disable it instead.");
    await source.deleteOne();
    await logAdmin(req.user._id, "source.delete", "Source", source._id, { name: source.name });
    res.json({ message: `Source "${source.name}" deleted. Existing opportunities were kept.` });
  })
);

router.post(
  "/sources/:id/run",
  asyncHandler(async (req, res) => {
    const source = await Source.findById(req.params.id);
    if (!source) throw new HttpError(404, "Source not found.");
    const log = await runDiscoveryForSource(source, { triggeredBy: "admin", notify: true });
    await logAdmin(req.user._id, "source.run", "Source", source._id, {
      status: log.status,
      created: log.created,
      updated: log.updated,
    });
    res.json({ log: serializeDiscoveryLog(log) });
  })
);

router.post(
  "/discovery/run",
  asyncHandler(async (req, res) => {
    const logs = await runDiscoveryAll({ triggeredBy: "admin", notify: true });
    await logAdmin(req.user._id, "discovery.run_all", "Source", "", { runs: logs.length });
    res.json({ logs: logs.map(serializeDiscoveryLog) });
  })
);

router.get(
  "/discovery-logs",
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = parsePaging(req.query, 15, 50);
    const filter = {};
    if (req.query.status) filter.status = String(req.query.status);
    if (req.query.sourceId) filter.sourceId = String(req.query.sourceId);
    const [total, docs] = await Promise.all([
      DiscoveryLog.countDocuments(filter),
      DiscoveryLog.find(filter).sort({ startedAt: -1, _id: -1 }).skip(skip).limit(limit).lean(),
    ]);
    res.json({ items: docs.map(serializeDiscoveryLog), pagination: paginationMeta({ page, limit, total }) });
  })
);

// ── Opportunities ───────────────────────────────────────────────────────────

router.get(
  "/opportunities",
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = parsePaging(req.query, 15, 50);
    const conditions = [];
    const status = String(req.query.status || "").trim();
    if (["active", "expired", "archived", "removed"].includes(status)) conditions.push({ status });
    if (String(req.query.flagged || "") === "true") conditions.push({ verificationStatus: "flagged" });
    if (String(req.query.duplicates || "") === "true") conditions.push({ flagReasons: "possible_duplicate" });
    const category = String(req.query.category || "").trim();
    if (category) conditions.push({ category });
    const q = String(req.query.q || "").trim().slice(0, 120);
    if (q) {
      const regex = new RegExp(escapeRegex(q), "i");
      conditions.push({ $or: [{ title: regex }, { organization: regex }, { sourceName: regex }] });
    }
    const filter = conditions.length ? { $and: conditions } : {};
    const [total, docs] = await Promise.all([
      Opportunity.countDocuments(filter),
      Opportunity.find(filter).sort({ discoveredAt: -1, _id: -1 }).skip(skip).limit(limit).lean(),
    ]);
    res.json({ items: docs.map(serializeOpportunity), pagination: paginationMeta({ page, limit, total }) });
  })
);

router.patch(
  "/opportunities/:id",
  validate(opportunityAdminUpdateSchema),
  asyncHandler(async (req, res) => {
    const opportunity = await Opportunity.findById(req.params.id);
    if (!opportunity) throw new HttpError(404, "Opportunity not found.");
    const body = req.body;
    const before = { status: opportunity.status, verificationStatus: opportunity.verificationStatus, category: opportunity.category };

    if (body.category !== undefined) opportunity.category = body.category;
    if (body.verificationStatus !== undefined) {
      opportunity.verificationStatus = body.verificationStatus;
      if (body.verificationStatus === "verified" && body.flagReasons === undefined) opportunity.flagReasons = [];
    }
    if (body.flagReasons !== undefined) {
      opportunity.flagReasons = body.flagReasons;
      if (body.verificationStatus === undefined) {
        opportunity.verificationStatus = body.flagReasons.length > 0 ? "flagged" : opportunity.verificationStatus === "flagged" ? "unverified" : opportunity.verificationStatus;
      }
    } else if (body.verificationStatus === "flagged" && (opportunity.flagReasons || []).length === 0) {
      opportunity.flagReasons = ["flagged_by_admin"];
    }
    if (body.status !== undefined) {
      opportunity.status = body.status;
      // Restoring a past-deadline listing keeps it expired instead of live.
      if (body.status === "active" && opportunity.deadline && new Date(opportunity.deadline).getTime() < Date.now()) {
        opportunity.status = "expired";
      }
    }
    await opportunity.save();

    if (["removed", "archived"].includes(opportunity.status) && before.status !== opportunity.status) {
      await cancelAllPendingDeadlineReminders(opportunity._id);
    }
    await logAdmin(req.user._id, "opportunity.update", "Opportunity", opportunity._id, {
      before,
      after: { status: opportunity.status, verificationStatus: opportunity.verificationStatus, category: opportunity.category },
    });
    res.json({ opportunity: serializeOpportunity(opportunity) });
  })
);

router.delete(
  "/opportunities/:id",
  asyncHandler(async (req, res) => {
    const opportunity = await Opportunity.findById(req.params.id);
    if (!opportunity) throw new HttpError(404, "Opportunity not found.");
    await cancelAllPendingDeadlineReminders(opportunity._id);
    await Reminder.deleteMany({ opportunityId: opportunity._id });
    await SavedOpportunity.deleteMany({ opportunityId: opportunity._id });
    await Application.updateMany({ opportunityId: opportunity._id }, { $set: { opportunityId: null } });
    await Notification.deleteMany({ opportunityId: opportunity._id, read: false });
    await opportunity.deleteOne();
    await logAdmin(req.user._id, "opportunity.delete", "Opportunity", opportunity._id, { title: opportunity.title });
    res.json({ message: "Opportunity deleted along with related saved entries and reminders." });
  })
);

// ── Categories ──────────────────────────────────────────────────────────────

router.get(
  "/categories",
  asyncHandler(async (req, res) => {
    const categories = await listCategories({});
    res.json({ items: categories.map(serializeCategory) });
  })
);

router.post(
  "/categories",
  validate(categoryCreateSchema),
  asyncHandler(async (req, res) => {
    const existing = await Category.findOne({ key: req.body.key }).lean();
    if (existing) throw new HttpError(409, "A category with this key already exists.");
    const category = await Category.create(req.body);
    await logAdmin(req.user._id, "category.create", "Category", category._id, { key: category.key, name: category.name });
    res.status(201).json({ category: serializeCategory(category) });
  })
);

router.patch(
  "/categories/:id",
  validate(categoryUpdateSchema),
  asyncHandler(async (req, res) => {
    const category = await Category.findById(req.params.id);
    if (!category) throw new HttpError(404, "Category not found.");
    for (const field of ["name", "description", "color", "icon", "order", "isActive"]) {
      if (req.body[field] !== undefined) category[field] = req.body[field];
    }
    await category.save();
    await logAdmin(req.user._id, "category.update", "Category", category._id, req.body);
    res.json({ category: serializeCategory(category) });
  })
);

router.delete(
  "/categories/:id",
  asyncHandler(async (req, res) => {
    const category = await Category.findById(req.params.id);
    if (!category) throw new HttpError(404, "Category not found.");
    const inUse = await Opportunity.countDocuments({ category: category.key });
    if (inUse > 0) {
      throw new HttpError(409, `Cannot delete "${category.name}" because ${inUse} opportunities use it. Reassign them or deactivate the category instead.`);
    }
    await category.deleteOne();
    await logAdmin(req.user._id, "category.delete", "Category", category._id, { key: category.key, name: category.name });
    res.json({ message: `Category "${category.name}" deleted.` });
  })
);

// ── Logs ────────────────────────────────────────────────────────────────────

router.get(
  "/email-logs",
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = parsePaging(req.query, 20, 50);
    const filter = {};
    if (["sent", "failed", "skipped", "none", "pending"].includes(String(req.query.status || ""))) filter.status = String(req.query.status);
    const [total, docs] = await Promise.all([
      EmailLog.countDocuments(filter),
      EmailLog.find(filter).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(limit).lean(),
    ]);
    const items = docs.map((log) => ({
      id: String(log._id),
      userId: log.userId ? String(log.userId) : null,
      to: log.to,
      subject: log.subject,
      template: log.template,
      status: log.status,
      providerId: log.providerId || "",
      error: log.error || "",
      createdAt: log.createdAt,
    }));
    res.json({ items, pagination: paginationMeta({ page, limit, total }) });
  })
);

router.get(
  "/logs",
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = parsePaging(req.query, 20, 50);
    const [total, docs] = await Promise.all([
      AdminLog.countDocuments({}),
      AdminLog.find({})
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(limit)
        .populate("adminId", "name email")
        .lean(),
    ]);
    const items = docs.map((log) => ({
      id: String(log._id),
      admin: log.adminId ? { id: String(log.adminId._id), name: log.adminId.name || "", email: log.adminId.email } : null,
      action: log.action,
      targetType: log.targetType || "",
      targetId: log.targetId || "",
      details: log.details || {},
      createdAt: log.createdAt,
    }));
    res.json({ items, pagination: paginationMeta({ page, limit, total }) });
  })
);

export default router;
