import { Application } from "../models/Application.js";
import { Category } from "../models/Category.js";
import { Reminder } from "../models/Reminder.js";
import { SavedOpportunity } from "../models/SavedOpportunity.js";
import { DEFAULT_CATEGORIES } from "../constants.js";
import { categoryColorMap, serializeOpportunity } from "../utils/serializers.js";

function within(date, start, end) {
  if (!date) return false;
  const time = new Date(date).getTime();
  if (Number.isNaN(time)) return false;
  return time >= start.getTime() && time <= end.getTime();
}

/**
 * Unified calendar events for a user in [start, end]:
 *  - saved opportunity deadlines
 *  - application deadlines (when not already covered by a saved opportunity),
 *    interview dates and follow-up dates
 *  - custom reminders
 */
export async function buildCalendarEvents(userId, start, end) {
  const [savedEntries, applications, customReminders, categories] = await Promise.all([
    SavedOpportunity.find({ userId }).populate("opportunityId", "title deadline organization category sourceName applyUrl status"),
    Application.find({ userId }),
    Reminder.find({ userId, type: "custom", auto: false, status: "pending", remindAt: { $gte: start, $lte: end } }),
    Category.find({}).lean(),
  ]);

  const colors = categoryColorMap(categories || DEFAULT_CATEGORIES);
  const events = [];
  const savedOppIds = new Set();

  for (const entry of savedEntries) {
    const opp = entry.opportunityId;
    if (!opp) continue;
    savedOppIds.add(String(opp._id));
    if (within(opp.deadline, start, end)) {
      events.push({
        id: `saved-deadline-${opp._id}`,
        type: "deadline",
        subtype: "saved",
        title: opp.title,
        subtitle: `Saved opportunity deadline${opp.organization ? ` · ${opp.organization}` : ""}`,
        date: opp.deadline,
        link: `/opportunities/${opp._id}`,
        opportunityId: String(opp._id),
        applicationId: null,
        color: colors[opp.category] || "#4f46e5",
      });
    }
  }

  for (const application of applications) {
    const oppId = application.opportunityId ? String(application.opportunityId) : null;
    const org = application.organization ? ` · ${application.organization}` : "";
    if (within(application.deadline, start, end) && !(oppId && savedOppIds.has(oppId))) {
      events.push({
        id: `application-deadline-${application._id}`,
        type: "deadline",
        subtype: "application",
        title: application.title,
        subtitle: `Application deadline${org}`,
        date: application.deadline,
        link: "/applications",
        opportunityId: oppId,
        applicationId: String(application._id),
        color: "#e11d48",
      });
    }
    if (within(application.interviewDate, start, end)) {
      events.push({
        id: `interview-${application._id}`,
        type: "interview",
        subtype: "application",
        title: application.title,
        subtitle: `Interview${org} · status: ${application.status}`,
        date: application.interviewDate,
        link: "/applications",
        opportunityId: oppId,
        applicationId: String(application._id),
        color: "#7c3aed",
      });
    }
    if (within(application.followUpDate, start, end)) {
      events.push({
        id: `followup-${application._id}`,
        type: "follow_up",
        subtype: "application",
        title: application.title,
        subtitle: `Follow up${org} · status: ${application.status}`,
        date: application.followUpDate,
        link: "/applications",
        opportunityId: oppId,
        applicationId: String(application._id),
        color: "#0d9488",
      });
    }
  }

  for (const reminder of customReminders) {
    events.push({
      id: `custom-${reminder._id}`,
      type: "custom",
      subtype: "reminder",
      title: reminder.title,
      subtitle: reminder.message || "Custom reminder",
      date: reminder.remindAt,
      link: "/calendar",
      opportunityId: reminder.opportunityId ? String(reminder.opportunityId) : null,
      applicationId: reminder.applicationId ? String(reminder.applicationId) : null,
      color: "#f59e0b",
      reminderId: String(reminder._id),
    });
  }

  events.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  return events;
}

export { serializeOpportunity };
export default { buildCalendarEvents };
