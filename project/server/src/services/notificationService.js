import config from "../config/env.js";
import { Notification } from "../models/Notification.js";
import { User } from "../models/User.js";
import logger from "../utils/logger.js";
import { sendEmail, renderEmail } from "./emailService.js";
import { getPreferences, scoreMatch } from "./recommendationService.js";

const LINK_BASE = () => config.clientUrl;
const NEW_MATCH_THRESHOLD = 60;

/**
 * Idempotent notification creation. Returns { notification, created }.
 * Uses the unique dedupeKey so the same event never creates two notifications.
 */
export async function createNotification(data) {
  const existing = await Notification.findOne({ dedupeKey: data.dedupeKey });
  if (existing) return { notification: existing, created: false };
  try {
    const notification = await Notification.create(data);
    return { notification, created: true };
  } catch (error) {
    if (error?.code === 11000) {
      const notification = await Notification.findOne({ dedupeKey: data.dedupeKey });
      return { notification, created: false };
    }
    throw error;
  }
}

/** Creates an in-app notification and optionally sends the matching email. */
export async function deliverNotification({ notificationData, email }) {
  const { notification, created } = await createNotification(notificationData);
  if (!created) return { notification, created: false, emailStatus: notification.emailStatus };
  if (email?.to && notificationData.email) {
    const result = await sendEmail({
      to: email.to,
      subject: email.subject,
      html: email.html,
      text: email.text,
      userId: notificationData.userId,
      template: email.template || notificationData.type,
      dedupeKey: `email:${notificationData.dedupeKey}`,
    });
    const emailStatus = result.status === "sent" ? "sent" : result.status === "skipped" ? "skipped" : "failed";
    notification.emailStatus = emailStatus;
    notification.emailSentAt = emailStatus === "sent" ? new Date() : null;
    notification.emailError = result.error || "";
    await notification.save();
    return { notification, created: true, emailStatus };
  }
  notification.emailStatus = "none";
  await notification.save();
  return { notification, created: true, emailStatus: "none" };
}

/**
 * Notify onboarded, active users about a newly discovered opportunity when it
 * matches their preferences strongly enough. Respects per-user channel prefs.
 */
export async function notifyNewMatches(opportunity) {
  const results = [];
  if (!opportunity || opportunity.status !== "active") return results;
  if (opportunity.verificationStatus === "flagged" && (opportunity.flagReasons || []).includes("possible_duplicate")) {
    return results;
  }
  const users = await User.find({ isActive: true, isOnboarded: true }).limit(2000);
  for (const user of users) {
    try {
      const prefs = await getPreferences(user._id);
      const prefCategories = prefs.preferredCategories || [];
      if (prefCategories.length > 0 && !prefCategories.includes(opportunity.category)) continue;
      const match = scoreMatch(prefs, opportunity);
      if (match.score < NEW_MATCH_THRESHOLD) continue;
      const inApp = prefs.inAppNotifications?.newMatches !== false;
      const emailAllowed = prefs.emailNotifications?.newMatches !== false;
      if (!inApp && !emailAllowed) continue;
      const link = `/opportunities/${opportunity._id}`;
      const title = `New match (${match.score}%): ${opportunity.title}`;
      const meta = [opportunity.organization, opportunity.location].filter(Boolean).join(" · ");
      const message = `${meta ? `${meta} — ` : ""}${match.reasons[0] || "Matches your preferences."}`;
      const emailBody = renderEmail({
        heading: title,
        intro: meta || "A new opportunity matches your profile.",
        items: [{ title: opportunity.title, body: match.reasons.slice(0, 3).join(" ") }],
        ctaUrl: `${LINK_BASE()}${link}`,
        ctaLabel: "View opportunity",
      });
      const { notification, created } = await deliverNotification({
        notificationData: {
          userId: user._id,
          type: "new_match",
          title,
          message: message.slice(0, 1900),
          link,
          opportunityId: opportunity._id,
          inApp,
          email: emailAllowed,
          dedupeKey: `new_match:${user._id}:${opportunity._id}`,
        },
        email: emailAllowed
          ? {
              to: user.email,
              subject: `New match (${match.score}%): ${opportunity.title}`,
              html: emailBody,
              template: "new_match",
            }
          : null,
      });
      results.push({ userId: String(user._id), created, score: match.score, notificationId: String(notification._id) });
    } catch (error) {
      logger.warn(`notifyNewMatches failed for user ${user._id}: ${error.message}`);
    }
  }
  return results;
}

export default { createNotification, deliverNotification, notifyNewMatches };
