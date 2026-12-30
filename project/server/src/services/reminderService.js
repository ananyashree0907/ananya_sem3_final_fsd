import { randomUUID } from "node:crypto";
import config from "../config/env.js";
import { Notification } from "../models/Notification.js";
import { Reminder } from "../models/Reminder.js";
import { User } from "../models/User.js";
import { computeReminderTime } from "../utils/dates.js";
import { HttpError } from "../utils/httpError.js";
import logger from "../utils/logger.js";
import { renderEmail } from "./emailService.js";
import { deliverNotification } from "./notificationService.js";
import { getPreferences } from "./recommendationService.js";

const IST_FORMATTER = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});

export function formatIst(date) {
  if (!date) return "";
  const value = new Date(date);
  if (Number.isNaN(value.getTime())) return "";
  return `${IST_FORMATTER.format(value)} IST`;
}

const NOTIFICATION_TYPE_BY_REMINDER = {
  deadline: "deadline_reminder",
  interview: "interview",
  follow_up: "application_followup",
  custom: "custom_reminder",
};

export function serializeReminder(reminder) {
  const raw = typeof reminder.toObject === "function" ? reminder.toObject() : reminder;
  return {
    id: String(raw._id),
    type: raw.type,
    auto: Boolean(raw.auto),
    title: raw.title,
    message: raw.message || "",
    link: raw.link || "",
    remindAt: raw.remindAt,
    status: raw.status,
    sentAt: raw.sentAt || null,
    offsetDays: raw.offsetDays ?? null,
    opportunityId: raw.opportunityId ? String(raw.opportunityId) : null,
    applicationId: raw.applicationId ? String(raw.applicationId) : null,
    channels: raw.channels || { inApp: true, email: false },
    createdAt: raw.createdAt,
  };
}

function normalizeOffsets(offsets) {
  const source = Array.isArray(offsets) && offsets.length ? offsets : [7, 3, 1, 0];
  return [...new Set(source.map(Number).filter((n) => Number.isFinite(n) && n >= 0 && n <= 30))].sort((a, b) => b - a);
}

/**
 * Pure planner: which automatic deadline reminders should exist for a saved
 * opportunity, given the user's current preferences. Offsets whose fire time is
 * already in the past are skipped (except offset 0, which falls back to "soon").
 */
export function planDeadlineReminders({ userId, prefs, opportunity, now = new Date() }) {
  if (!prefs || prefs.remindersEnabled === false) return [];
  const deadline = opportunity?.deadline ? new Date(opportunity.deadline) : null;
  if (!deadline || Number.isNaN(deadline.getTime()) || deadline.getTime() <= now.getTime()) return [];
  const inApp = prefs.inAppNotifications?.deadlineReminders !== false;
  const email = prefs.emailNotifications?.deadlineReminders !== false;
  if (!inApp && !email) return [];

  const plans = [];
  for (const offset of normalizeOffsets(prefs.reminderOffsetsDays)) {
    let remindAt = computeReminderTime(deadline, offset);
    if (!remindAt) continue;
    if (offset === 0) {
      if (remindAt.getTime() <= now.getTime()) {
        const soon = new Date(now.getTime() + 60 * 1000);
        remindAt = soon.getTime() > deadline.getTime() ? deadline : soon;
      }
    } else if (remindAt.getTime() <= now.getTime()) {
      continue;
    }
    if (remindAt.getTime() <= now.getTime()) continue;
    const org = opportunity.organization || opportunity.sourceName || "";
    const label = offset === 0 ? "Deadline today" : offset === 1 ? "Deadline in 1 day" : `Deadline in ${offset} days`;
    plans.push({
      userId,
      type: "deadline",
      auto: true,
      opportunityId: opportunity._id,
      offsetDays: offset,
      title: `${label}: ${opportunity.title}`.slice(0, 230),
      message: `${org ? `${org} — ` : ""}closes ${formatIst(deadline)}.`.slice(0, 1900),
      link: `/opportunities/${opportunity._id}`,
      remindAt,
      status: "pending",
      channels: { inApp, email },
      dedupeKey: `deadline:${userId}:${opportunity._id}:${offset}`,
    });
  }
  return plans;
}

/** Create a reminder if its dedupeKey does not exist yet. */
export async function createReminderIfAbsent(data) {
  const existing = await Reminder.findOne({ dedupeKey: data.dedupeKey });
  if (existing) return { reminder: existing, created: false };
  try {
    const reminder = await Reminder.create(data);
    return { reminder, created: true };
  } catch (error) {
    if (error?.code === 11000) {
      return { reminder: await Reminder.findOne({ dedupeKey: data.dedupeKey }), created: false };
    }
    throw error;
  }
}

/** Schedule deadline reminders when a user saves an opportunity. */
export async function scheduleDeadlineReminders({ userId, prefs, opportunity, now = new Date() }) {
  const plans = planDeadlineReminders({ userId, prefs, opportunity, now });
  let created = 0;
  const reminders = [];
  for (const plan of plans) {
    const result = await createReminderIfAbsent(plan);
    if (result.created) created += 1;
    if (result.reminder) reminders.push(result.reminder);
  }
  return { created, reminders };
}

/** Cancel pending automatic deadline reminders for one saved opportunity. */
export async function cancelPendingDeadlineReminders(userId, opportunityId) {
  const result = await Reminder.updateMany(
    { userId, opportunityId, type: "deadline", auto: true, status: "pending" },
    { $set: { status: "cancelled" } }
  );
  return result.modifiedCount || 0;
}

/** Cancel pending deadline reminders for an opportunity across all users (e.g. listing removed). */
export async function cancelAllPendingDeadlineReminders(opportunityId) {
  const result = await Reminder.updateMany(
    { opportunityId, type: "deadline", auto: true, status: "pending" },
    { $set: { status: "cancelled" } }
  );
  return result.modifiedCount || 0;
}

/**
 * Re-aligns a user's pending automatic deadline reminders with their current
 * preferences and saved opportunities. Already-sent reminders never resend.
 */
export async function resyncUserDeadlineReminders(userId, now = new Date()) {
  const { SavedOpportunity } = await import("../models/SavedOpportunity.js");
  const prefs = await getPreferences(userId);
  const saved = await SavedOpportunity.find({ userId }).populate("opportunityId");
  const savedWithOpp = saved.filter((entry) => entry.opportunityId && entry.opportunityId.status === "active");

  const desired = [];
  for (const entry of savedWithOpp) {
    const plans = planDeadlineReminders({ userId, prefs, opportunity: entry.opportunityId, now });
    desired.push(...plans);
  }
  const desiredByKey = new Map(desired.map((plan) => [plan.dedupeKey, plan]));

  // Cancel pending auto deadline reminders that are no longer wanted.
  await Reminder.updateMany(
    {
      userId,
      type: "deadline",
      auto: true,
      status: "pending",
      dedupeKey: { $nin: [...desiredByKey.keys()] },
    },
    { $set: { status: "cancelled" } }
  );

  let created = 0;
  for (const plan of desired) {
    const existing = await Reminder.findOne({ dedupeKey: plan.dedupeKey });
    if (!existing) {
      await Reminder.create(plan);
      created += 1;
      continue;
    }
    if (existing.status === "pending") {
      const sameChannels =
        (existing.channels?.inApp !== false) === (plan.channels?.inApp !== false) &&
        (existing.channels?.email === true) === (plan.channels?.email === true);
      if (new Date(existing.remindAt).getTime() !== plan.remindAt.getTime() || !sameChannels) {
        existing.remindAt = plan.remindAt;
        existing.channels = plan.channels;
        await existing.save();
      }
    } else if (existing.status === "cancelled" && !existing.sentAt) {
      existing.status = "pending";
      existing.remindAt = plan.remindAt;
      existing.channels = plan.channels;
      existing.error = "";
      await existing.save();
    }
  }
  return { created, desired: desired.length };
}

/**
 * Synchronise automatic reminders for an application (interview, follow-up,
 * and deadline for manually-added applications). Cancels pending reminders
 * for rejected/withdrawn applications.
 */
export async function syncApplicationReminders(application, prefsInput = null, now = new Date()) {
  const prefs = prefsInput || (await getPreferences(application.userId));
  const userId = application.userId;
  const appId = application._id;
  const baseTitle = application.title || "Application";
  const active = !["rejected", "withdrawn"].includes(application.status);
  const planned = [];

  const addPlan = ({ type, remindAt, title, message, emailFlagKey: flagKey, link }) => {
    const inApp = prefs.inAppNotifications?.[flagKey] !== false;
    const email = prefs.emailNotifications?.[flagKey] !== false;
    if (!inApp && !email) return;
    planned.push({
      userId,
      type,
      auto: true,
      applicationId: appId,
      title: title.slice(0, 230),
      message: String(message || "").slice(0, 1900),
      link: link || "/applications",
      remindAt,
      channels: { inApp, email },
      dedupeKey: `app:${appId}:${type}`,
    });
  };

  if (active) {
    if (application.interviewDate) {
      const when = new Date(application.interviewDate);
      if (!Number.isNaN(when.getTime()) && when.getTime() > now.getTime()) {
        addPlan({
          type: "interview",
          remindAt: when,
          title: `Interview: ${baseTitle}`,
          message: `${application.organization ? `${application.organization} — ` : ""}interview scheduled for ${formatIst(when)}.`,
          emailFlagKey: "applicationFollowUps",
        });
      }
    }
    if (application.followUpDate) {
      const when = new Date(application.followUpDate);
      if (!Number.isNaN(when.getTime()) && when.getTime() > now.getTime()) {
        addPlan({
          type: "follow_up",
          remindAt: when,
          title: `Follow up: ${baseTitle}`,
          message: `${application.organization ? `${application.organization} — ` : ""}time to follow up on your application (status: ${application.status}).`,
          emailFlagKey: "applicationFollowUps",
        });
      }
    }
    if (application.deadline && !application.opportunityId) {
      const deadline = new Date(application.deadline);
      if (!Number.isNaN(deadline.getTime()) && deadline.getTime() > now.getTime()) {
        let when = computeReminderTime(deadline, 0);
        if (when.getTime() <= now.getTime()) {
          const soon = new Date(now.getTime() + 60 * 1000);
          when = soon.getTime() > deadline.getTime() ? deadline : soon;
        }
        if (when.getTime() > now.getTime()) {
          addPlan({
            type: "deadline",
            remindAt: when,
            title: `Deadline today: ${baseTitle}`,
            message: `${application.organization ? `${application.organization} — ` : ""}application deadline is ${formatIst(deadline)}.`,
            emailFlagKey: "deadlineReminders",
          });
        }
      }
    }
  }

  const plannedByKey = new Map(planned.map((plan) => [plan.dedupeKey, plan]));

  // Cancel pending reminders for this application that are no longer planned.
  await Reminder.updateMany(
    { applicationId: appId, auto: true, status: "pending", dedupeKey: { $nin: [...plannedByKey.keys()] } },
    { $set: { status: "cancelled" } }
  );

  for (const plan of planned) {
    const existing = await Reminder.findOne({ dedupeKey: plan.dedupeKey });
    if (!existing) {
      await Reminder.create(plan);
      continue;
    }
    if (existing.status === "sent") continue; // never resend an already-delivered reminder
    if (
      existing.status !== "pending" ||
      new Date(existing.remindAt).getTime() !== plan.remindAt.getTime() ||
      existing.title !== plan.title
    ) {
      existing.status = "pending";
      existing.remindAt = plan.remindAt;
      existing.title = plan.title;
      existing.message = plan.message;
      existing.channels = plan.channels;
      existing.error = "";
      await existing.save();
      // A rescheduled reminder may reuse the notification slot.
      await Notification.deleteOne({ dedupeKey: `reminder:${existing._id}`, read: false, inApp: true, emailStatus: { $in: ["none", "skipped", "failed"] } });
    }
  }
  return { planned: planned.length };
}

/** Remove all reminders (and notifications created by them) for a deleted application. */
export async function removeApplicationReminders(applicationId) {
  const reminders = await Reminder.find({ applicationId }).select("_id");
  if (reminders.length) {
    await Notification.deleteMany({ reminderId: { $in: reminders.map((r) => r._id) } });
  }
  await Reminder.deleteMany({ applicationId });
}

/**
 * Processes all pending reminders that are due. Each reminder is claimed
 * atomically, creates exactly one notification (unique dedupeKey) and sends
 * an email when the channel is enabled. Safe to call repeatedly.
 */
export async function processDueReminders(now = new Date()) {
  const due = await Reminder.find({ status: "pending", remindAt: { $lte: now } })
    .sort({ remindAt: 1 })
    .limit(200);
  const stats = { due: due.length, processed: 0, notifications: 0, emailsAttempted: 0, failed: 0 };

  for (const candidate of due) {
    const reminder = await Reminder.findOneAndUpdate(
      { _id: candidate._id, status: "pending" },
      { $set: { status: "sent", sentAt: new Date() } },
      { new: false }
    );
    if (!reminder) continue;
    try {
      const user = await User.findById(reminder.userId);
      if (!user || !user.isActive) continue;
      const channels = reminder.channels || { inApp: true, email: false };
      const inApp = channels.inApp !== false;
      const sendEmailChannel = channels.email === true;
      const ctaPath = reminder.link || "/notifications";
      const emailBody = renderEmail({
        heading: reminder.title,
        intro: reminder.message || undefined,
        ctaUrl: `${config.clientUrl}${ctaPath.startsWith("/") ? ctaPath : `/${ctaPath}`}`,
        ctaLabel: "Open OpporTrack",
      });
      const result = await deliverNotification({
        notificationData: {
          userId: reminder.userId,
          type: NOTIFICATION_TYPE_BY_REMINDER[reminder.type] || "system",
          title: reminder.title,
          message: reminder.message || "",
          link: reminder.link || "",
          opportunityId: reminder.opportunityId || null,
          applicationId: reminder.applicationId || null,
          reminderId: reminder._id,
          inApp,
          email: sendEmailChannel,
          dedupeKey: `reminder:${reminder._id}`,
        },
        email: sendEmailChannel
          ? {
              to: user.email,
              subject: reminder.title,
              html: emailBody,
              template: `reminder_${reminder.type}`,
            }
          : null,
      });
      stats.processed += 1;
      if (result.created) stats.notifications += 1;
      if (sendEmailChannel) stats.emailsAttempted += 1;
    } catch (error) {
      stats.failed += 1;
      logger.error(`Reminder ${reminder._id} failed: ${error.message}`);
      await Reminder.updateOne(
        { _id: reminder._id },
        { $set: { status: "failed", error: String(error.message || error).slice(0, 300) } }
      );
    }
  }
  return stats;
}

// ── Custom reminders ────────────────────────────────────────────────────────

export async function createCustomReminder(userId, { title, message = "", remindAt, link = "" }, now = new Date()) {
  const when = new Date(remindAt);
  if (Number.isNaN(when.getTime())) throw new HttpError(400, "A valid reminder time is required.");
  if (when.getTime() <= now.getTime()) throw new HttpError(400, "Reminder time must be in the future.");
  const prefs = await getPreferences(userId);
  const inApp = true;
  const email = prefs.emailNotifications?.deadlineReminders !== false;
  const reminder = await Reminder.create({
    userId,
    type: "custom",
    auto: false,
    title: String(title).trim().slice(0, 230),
    message: String(message || "").trim().slice(0, 1900),
    link: String(link || "").trim().slice(0, 300),
    remindAt: when,
    channels: { inApp, email },
    status: "pending",
    dedupeKey: `custom:${randomUUID()}`,
  });
  return reminder;
}

export async function updateCustomReminder(userId, reminderId, patch, now = new Date()) {
  const reminder = await Reminder.findOne({ _id: reminderId, userId, auto: false, type: "custom" });
  if (!reminder) throw new HttpError(404, "Reminder not found.");
  const wasSent = reminder.status === "sent";
  if (patch.title !== undefined) reminder.title = String(patch.title).trim().slice(0, 230);
  if (patch.message !== undefined) reminder.message = String(patch.message || "").trim().slice(0, 1900);
  if (patch.link !== undefined) reminder.link = String(patch.link || "").trim().slice(0, 300);
  if (patch.remindAt !== undefined) {
    const when = new Date(patch.remindAt);
    if (Number.isNaN(when.getTime())) throw new HttpError(400, "A valid reminder time is required.");
    if (when.getTime() <= now.getTime()) throw new HttpError(400, "Reminder time must be in the future.");
    if (when.getTime() !== new Date(reminder.remindAt).getTime()) {
      reminder.remindAt = when;
      reminder.status = "pending";
      reminder.sentAt = null;
      reminder.error = "";
    }
  }
  if (patch.channels) {
    reminder.channels = {
      inApp: patch.channels.inApp !== false,
      email: patch.channels.email === true,
    };
  }
  await reminder.save();
  if (wasSent && reminder.status === "pending") {
    await Notification.deleteOne({ dedupeKey: `reminder:${reminder._id}` });
  }
  return reminder;
}

export async function deleteCustomReminder(userId, reminderId) {
  const result = await Reminder.deleteOne({ _id: reminderId, userId, auto: false, type: "custom" });
  if (!result.deletedCount) throw new HttpError(404, "Reminder not found.");
  return { deleted: true };
}

export default {
  planDeadlineReminders,
  scheduleDeadlineReminders,
  cancelPendingDeadlineReminders,
  cancelAllPendingDeadlineReminders,
  resyncUserDeadlineReminders,
  syncApplicationReminders,
  removeApplicationReminders,
  processDueReminders,
  createCustomReminder,
  updateCustomReminder,
  deleteCustomReminder,
  serializeReminder,
  formatIst,
};
