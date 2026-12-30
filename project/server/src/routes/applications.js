import { Router } from "express";
import { APPLICATION_STATUSES } from "../constants.js";
import { requireAuth } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { Application } from "../models/Application.js";
import { Opportunity } from "../models/Opportunity.js";
import { Reminder } from "../models/Reminder.js";
import { paginationMeta, parsePaging } from "../services/opportunityService.js";
import { getPreferences } from "../services/recommendationService.js";
import { removeApplicationReminders, syncApplicationReminders } from "../services/reminderService.js";
import { asyncHandler, HttpError } from "../utils/httpError.js";
import { serializeApplication } from "../utils/serializers.js";
import { escapeRegex } from "../utils/url.js";
import { applicationCreateSchema, applicationUpdateSchema } from "../validation/schemas.js";

const router = Router();
router.use(requireAuth);

const POPULATE_FIELDS = "title organization deadline status applyUrl";
const ACTIVE_STATUSES = APPLICATION_STATUSES.filter((status) => !["rejected", "withdrawn"].includes(status));

async function loadPopulated(applicationId) {
  return Application.findById(applicationId).populate("opportunityId", POPULATE_FIELDS).lean();
}

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const userId = req.user._id;
    const { page, limit, skip } = parsePaging(req.query, 10, 50);
    const conditions = [{ userId }];

    const statuses = String(req.query.status || "")
      .split(",")
      .map((value) => value.trim())
      .filter((value) => APPLICATION_STATUSES.includes(value));
    if (statuses.length) conditions.push({ status: { $in: statuses } });

    const q = String(req.query.q || "").trim().slice(0, 100);
    if (q) {
      const regex = new RegExp(escapeRegex(q), "i");
      conditions.push({ $or: [{ title: regex }, { organization: regex }, { notes: regex }] });
    }
    const filter = { $and: conditions };

    const [total, docs, countsAgg, pendingReminders] = await Promise.all([
      Application.countDocuments(filter),
      Application.find(filter).populate("opportunityId", POPULATE_FIELDS).sort({ updatedAt: -1 }).skip(skip).limit(limit).lean(),
      Application.aggregate([{ $match: { userId } }, { $group: { _id: "$status", count: { $sum: 1 } } }]),
      Reminder.find({ userId, applicationId: { $ne: null }, type: { $in: ["interview", "follow_up"] }, status: "pending" }).lean(),
    ]);

    const counts = Object.fromEntries(APPLICATION_STATUSES.map((status) => [status, 0]));
    for (const row of countsAgg) counts[row._id] = row.count;

    const reminderMap = new Map(pendingReminders.map((reminder) => [`${reminder.applicationId}:${reminder.type}`, reminder.remindAt]));
    const items = docs.map((doc) => ({
      ...serializeApplication(doc),
      reminders: {
        interview: reminderMap.get(`${doc._id}:interview`) || null,
        followUp: reminderMap.get(`${doc._id}:follow_up`) || null,
      },
    }));

    res.json({ items, pagination: paginationMeta({ page, limit, total }), counts, statuses: APPLICATION_STATUSES });
  })
);

router.post(
  "/",
  validate(applicationCreateSchema),
  asyncHandler(async (req, res) => {
    const now = new Date();
    const userId = req.user._id;
    const body = req.body;

    let opportunity = null;
    if (body.opportunityId) {
      opportunity = await Opportunity.findById(body.opportunityId).lean();
      if (!opportunity || opportunity.status === "removed") throw new HttpError(404, "Opportunity not found.");
      const existing = await Application.findOne({ userId, opportunityId: opportunity._id }).select("_id").lean();
      if (existing) {
        throw new HttpError(409, "You are already tracking this opportunity. Open My Applications to update it.");
      }
    }

    const title = (body.title || "").trim() || opportunity?.title;
    if (!title) throw new HttpError(400, "Title is required.");
    const status = body.status || "interested";

    const application = await Application.create({
      userId,
      opportunityId: opportunity?._id || null,
      title,
      organization: body.organization || opportunity?.organization || "",
      category: body.category || opportunity?.category || "",
      jobUrl: body.jobUrl || opportunity?.applyUrl || "",
      location: body.location || opportunity?.location || "",
      status,
      applicationDate: body.applicationDate !== undefined ? body.applicationDate : status === "applied" ? now : null,
      deadline: body.deadline !== undefined ? body.deadline : opportunity?.deadline || null,
      interviewDate: body.interviewDate ?? null,
      followUpDate: body.followUpDate ?? null,
      notes: body.notes || "",
      statusHistory: [{ status, at: now, note: body.statusNote || "Application created" }],
    });

    const prefs = await getPreferences(userId);
    await syncApplicationReminders(application, prefs, now);
    const populated = await loadPopulated(application._id);
    res.status(201).json({ application: serializeApplication(populated) });
  })
);

router.patch(
  "/:id",
  validate(applicationUpdateSchema),
  asyncHandler(async (req, res) => {
    const now = new Date();
    const application = await Application.findOne({ _id: req.params.id, userId: req.user._id });
    if (!application) throw new HttpError(404, "Application not found.");
    const body = req.body;

    for (const field of ["title", "organization", "category", "jobUrl", "location", "notes"]) {
      if (body[field] !== undefined) application[field] = body[field];
    }
    for (const field of ["applicationDate", "deadline", "interviewDate", "followUpDate"]) {
      if (body[field] !== undefined) application[field] = body[field];
    }
    if (body.status !== undefined && body.status !== application.status) {
      application.status = body.status;
      if (body.status === "applied" && !application.applicationDate) {
        application.applicationDate = now;
      }
      application.statusHistory.push({ status: body.status, at: now, note: body.statusNote || "" });
    }
    await application.save();

    const prefs = await getPreferences(req.user._id);
    await syncApplicationReminders(application, prefs, now);
    const populated = await loadPopulated(application._id);
    res.json({ application: serializeApplication(populated) });
  })
);

router.delete(
  "/:id",
  asyncHandler(async (req, res) => {
    const application = await Application.findOneAndDelete({ _id: req.params.id, userId: req.user._id });
    if (!application) throw new HttpError(404, "Application not found.");
    await removeApplicationReminders(application._id);
    res.json({ message: "Application and its pending reminders were deleted." });
  })
);

export { ACTIVE_STATUSES, POPULATE_FIELDS };
export default router;
