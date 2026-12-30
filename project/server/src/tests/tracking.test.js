import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { EmailLog } from "../models/EmailLog.js";
import { Notification } from "../models/Notification.js";
import { Reminder } from "../models/Reminder.js";
import { processDueReminders } from "../services/reminderService.js";
import {
  app,
  bearer,
  closeDatabase,
  createOpportunity,
  createSource,
  DAY_MS,
  onboardUser,
  registerUser,
  request,
  resetDatabase,
} from "./helpers.js";

describe("Saved opportunities, reminders, applications & notifications", () => {
  let source;
  let opp;
  let account;

  beforeAll(async () => {
    await resetDatabase();
    source = await createSource({ name: "Tracker Source" });
    opp = await createOpportunity(source, {
      title: "Product Engineering Intern",
      organization: "Orbit Systems",
      category: "internship",
      requiredSkills: ["React", "Node.js"],
      deadline: new Date(Date.now() + 10 * DAY_MS),
    });
    account = await registerUser({ name: "Tracker User" });
    await onboardUser(account, {
      skills: ["React", "Node.js"],
      preferredCategories: ["internship"],
      preferredLocation: "Bengaluru",
      preferredStipendMin: 20000,
    });
  });

  afterAll(async () => {
    await closeDatabase();
  });

  describe("Saved opportunities", () => {
    it("saves an opportunity, schedules deadline reminders and rejects duplicates", async () => {
      const res = await request(app)
        .post("/api/saved")
        .set(account.auth)
        .send({ opportunityId: String(opp._id), folder: "Top picks", tags: ["dream", "react"], notes: "Referral available" });
      expect(res.status).toBe(201);
      expect(res.body.saved.folder).toBe("Top picks");
      expect(res.body.saved.tags).toEqual(["dream", "react"]);
      expect(res.body.remindersCreated).toBe(4);
      expect(res.body.saved.opportunity.saved).toBe(true);
      expect(res.body.saved.opportunity.match.score).toBeGreaterThan(60);

      const reminderDocs = await Reminder.find({ userId: account.user.id, opportunityId: opp._id, type: "deadline" }).lean();
      expect(reminderDocs).toHaveLength(4);
      expect(reminderDocs.map((r) => r.offsetDays).sort((a, b) => a - b)).toEqual([0, 1, 3, 7]);
      expect(reminderDocs.every((r) => r.status === "pending" && r.auto === true)).toBe(true);
      expect(new Set(reminderDocs.map((r) => r.dedupeKey)).size).toBe(4);

      const duplicate = await request(app).post("/api/saved").set(account.auth).send({ opportunityId: String(opp._id) });
      expect(duplicate.status).toBe(409);
      // No duplicate reminders were created by the failed attempt.
      expect(await Reminder.countDocuments({ userId: account.user.id, opportunityId: opp._id })).toBe(4);
    });

    it("lists saved items with deadline info and blocks saving expired or unknown listings", async () => {
      const list = await request(app).get("/api/saved").set(account.auth);
      expect(list.status).toBe(200);
      expect(list.body.items).toHaveLength(1);
      const item = list.body.items[0];
      expect(item.opportunity.id).toBe(String(opp._id));
      expect(item.opportunity.saved).toBe(true);
      expect(item.reminders).toHaveLength(4);
      expect(item.daysLeft).toBeGreaterThanOrEqual(9);
      expect(item.daysLeft).toBeLessThanOrEqual(10);
      expect(item.expired).toBe(false);

      const pastOpp = await createOpportunity(source, { title: "Past Deadline Listing", deadline: new Date(Date.now() - DAY_MS) });
      const expired = await request(app).post("/api/saved").set(account.auth).send({ opportunityId: String(pastOpp._id) });
      expect(expired.status).toBe(400);
      expect(expired.body.error.message).toMatch(/expired/i);

      const unknown = await request(app).post("/api/saved").set(account.auth).send({ opportunityId: "64b7f0c2f1a2b3c4d5e6f7a8" });
      expect(unknown.status).toBe(404);

      const invalid = await request(app).post("/api/saved").set(account.auth).send({ opportunityId: "not-an-id" });
      expect(invalid.status).toBe(400);
    });

    it("isolates saved entries per user", async () => {
      const other = await registerUser({ name: "Other User" });
      const otherList = await request(app).get("/api/saved").set(other.auth);
      expect(otherList.body.items).toHaveLength(0);

      const patch = await request(app).patch(`/api/saved/${opp._id}`).set(other.auth).send({ folder: "Hijack" });
      expect(patch.status).toBe(404);
      const remove = await request(app).delete(`/api/saved/${opp._id}`).set(other.auth);
      expect(remove.status).toBe(404);
      // The owner's save is untouched.
      expect(await Reminder.countDocuments({ userId: account.user.id, opportunityId: opp._id, status: "pending" })).toBe(4);

      await request(app).post("/api/saved").set(other.auth).send({ opportunityId: String(opp._id) });
      expect(await Reminder.countDocuments({ userId: other.user.id, opportunityId: opp._id, status: "pending" })).toBe(4);
    });

    it("updates saved metadata and resyncs reminders when preferences change", async () => {
      const patch = await request(app)
        .patch(`/api/saved/${opp._id}`)
        .set(account.auth)
        .send({ folder: "Shortlist", tags: ["updated"], notes: "Updated note" });
      expect(patch.status).toBe(200);
      expect(patch.body.saved).toMatchObject({ folder: "Shortlist", tags: ["updated"], notes: "Updated note" });

      // Reduce offsets to [1, 0]: the 7- and 3-day reminders are cancelled.
      const prefs1 = await request(app).put("/api/preferences").set(account.auth).send({ reminderOffsetsDays: [1, 0] });
      expect(prefs1.status).toBe(200);
      let pending = await Reminder.find({ userId: account.user.id, opportunityId: opp._id, status: "pending" }).sort({ offsetDays: -1 }).lean();
      expect(pending.map((r) => r.offsetDays)).toEqual([1, 0]);
      const cancelled = await Reminder.find({ userId: account.user.id, opportunityId: opp._id, status: "cancelled" }).lean();
      expect(cancelled.map((r) => r.offsetDays).sort((a, b) => a - b)).toEqual([3, 7]);

      // Disabling reminders cancels everything pending.
      const prefs2 = await request(app).put("/api/preferences").set(account.auth).send({ remindersEnabled: false });
      expect(prefs2.status).toBe(200);
      expect(await Reminder.countDocuments({ userId: account.user.id, opportunityId: opp._id, status: "pending" })).toBe(0);

      // Re-enabling revives the unsent reminders for the chosen offsets.
      const prefs3 = await request(app)
        .put("/api/preferences")
        .set(account.auth)
        .send({ remindersEnabled: true, reminderOffsetsDays: [7, 3, 0] });
      expect(prefs3.status).toBe(200);
      pending = await Reminder.find({ userId: account.user.id, opportunityId: opp._id, status: "pending" }).sort({ offsetDays: -1 }).lean();
      expect(pending.map((r) => r.offsetDays)).toEqual([7, 3, 0]);

      // Turning both channels off removes all deadline reminders.
      const prefs4 = await request(app)
        .put("/api/preferences")
        .set(account.auth)
        .send({ inAppNotifications: { deadlineReminders: false }, emailNotifications: { deadlineReminders: false } });
      expect(prefs4.status).toBe(200);
      expect(await Reminder.countDocuments({ userId: account.user.id, opportunityId: opp._id, status: "pending" })).toBe(0);

      // Restore defaults for later tests.
      const restore = await request(app)
        .put("/api/preferences")
        .set(account.auth)
        .send({
          remindersEnabled: true,
          reminderOffsetsDays: [7, 3, 1, 0],
          inAppNotifications: { deadlineReminders: true },
          emailNotifications: { deadlineReminders: true },
        });
      expect(restore.status).toBe(200);
      expect(await Reminder.countDocuments({ userId: account.user.id, opportunityId: opp._id, status: "pending" })).toBe(4);
    });

    it("processes due reminders exactly once and creates one notification per reminder", async () => {
      const future = new Date(Date.now() + 11 * DAY_MS);
      const first = await processDueReminders(future);
      expect(first.processed).toBeGreaterThanOrEqual(4);
      expect(first.notifications).toBeGreaterThanOrEqual(4);

      const reminders = await Reminder.find({ userId: account.user.id, opportunityId: opp._id }).lean();
      expect(reminders.every((r) => r.status === "sent" && r.sentAt)).toBe(true);

      const notifications = await Notification.find({ userId: account.user.id, type: "deadline_reminder" }).lean();
      expect(notifications).toHaveLength(4);
      expect(notifications.every((n) => n.email === true && n.emailStatus === "skipped" && n.read === false)).toBe(true);
      expect(await EmailLog.countDocuments({ userId: account.user.id, template: "reminder_deadline" })).toBe(4);

      // Running again is idempotent.
      const second = await processDueReminders(future);
      expect(second.due).toBe(0);
      expect(second.notifications).toBe(0);
      expect(await Notification.countDocuments({ userId: account.user.id, type: "deadline_reminder" })).toBe(4);

      // A later preference resync must never resend already-sent reminders.
      await request(app).put("/api/preferences").set(account.auth).send({ reminderOffsetsDays: [7, 3, 1, 0] });
      expect(await Reminder.countDocuments({ userId: account.user.id, opportunityId: opp._id, status: "sent" })).toBe(4);
      expect(await Reminder.countDocuments({ userId: account.user.id, opportunityId: opp._id, status: "pending" })).toBe(0);
    });

    it("supports the notification center with per-user isolation", async () => {
      const list = await request(app).get("/api/notifications").set(account.auth);
      expect(list.status).toBe(200);
      expect(list.body.unreadCount).toBeGreaterThanOrEqual(4);
      const deadlineNotifications = list.body.items.filter((item) => item.type === "deadline_reminder");
      expect(deadlineNotifications).toHaveLength(4);

      const target = deadlineNotifications[0];
      const other = await registerUser({ name: "Nosy User" });
      expect((await request(app).post(`/api/notifications/${target.id}/read`).set(other.auth)).status).toBe(404);
      expect((await request(app).delete(`/api/notifications/${target.id}`).set(other.auth)).status).toBe(404);

      const read = await request(app).post(`/api/notifications/${target.id}/read`).set(account.auth);
      expect(read.status).toBe(200);
      expect(read.body.notification.read).toBe(true);
      expect(read.body.notification.readAt).toBeTruthy();
      const unreadAfterRead = read.body.unreadCount;

      const unreadOnly = await request(app).get("/api/notifications?unread=true&limit=50").set(account.auth);
      expect(unreadOnly.body.items.every((item) => item.read === false)).toBe(true);
      expect(unreadOnly.body.items.map((item) => item.id)).not.toContain(target.id);

      const readAll = await request(app).post("/api/notifications/read-all").set(account.auth);
      expect(readAll.status).toBe(200);
      expect(readAll.body.unreadCount).toBe(0);
      expect(unreadAfterRead).toBeGreaterThanOrEqual(0);
      expect(await Notification.countDocuments({ userId: account.user.id, read: false })).toBe(0);

      const second = deadlineNotifications[1];
      const removed = await request(app).delete(`/api/notifications/${second.id}`).set(account.auth);
      expect(removed.status).toBe(200);
      expect(removed.body.unreadCount).toBe(0);
      expect((await request(app).get("/api/notifications?limit=50").set(account.auth)).body.items.map((item) => item.id)).not.toContain(second.id);
    });

    it("cancels pending reminders when a saved opportunity is removed", async () => {
      const freshOpp = await createOpportunity(source, { title: "Fresh Saved Opportunity", deadline: new Date(Date.now() + 12 * DAY_MS) });
      const save = await request(app).post("/api/saved").set(account.auth).send({ opportunityId: String(freshOpp._id) });
      expect(save.status).toBe(201);
      expect(save.body.remindersCreated).toBe(4);

      const remove = await request(app).delete(`/api/saved/${freshOpp._id}`).set(account.auth);
      expect(remove.status).toBe(200);
      expect(await Reminder.countDocuments({ userId: account.user.id, opportunityId: freshOpp._id, status: "pending" })).toBe(0);
      expect(await Reminder.countDocuments({ userId: account.user.id, opportunityId: freshOpp._id, status: "cancelled" })).toBeGreaterThanOrEqual(4);
      expect((await request(app).delete(`/api/saved/${freshOpp._id}`).set(account.auth)).status).toBe(404);
    });
  });

  describe("Application tracking", () => {
    let appAccount;
    let appOpp;

    beforeAll(async () => {
      appOpp = await createOpportunity(source, {
        title: "Graduate Software Engineer",
        organization: "Polaris Tech",
        category: "full_time_job",
        requiredSkills: ["JavaScript", "Node.js"],
        deadline: new Date(Date.now() + 14 * DAY_MS),
      });
      appAccount = await registerUser({ name: "Applicant" });
      await onboardUser(appAccount, { skills: ["JavaScript", "Node.js"], preferredCategories: ["full_time_job"] });
    });

    it("tracks an application for an opportunity and prevents duplicates", async () => {
      const res = await request(app)
        .post("/api/applications")
        .set(appAccount.auth)
        .send({ opportunityId: String(appOpp._id), status: "applied", notes: "Applied via careers page" });
      expect(res.status).toBe(201);
      const application = res.body.application;
      expect(application).toMatchObject({
        title: "Graduate Software Engineer",
        organization: "Polaris Tech",
        status: "applied",
        opportunityId: String(appOpp._id),
        notes: "Applied via careers page",
      });
      expect(application.applicationDate).toBeTruthy();
      expect(application.statusHistory).toHaveLength(1);
      expect(application.opportunity.id).toBe(String(appOpp._id));

      const duplicate = await request(app).post("/api/applications").set(appAccount.auth).send({ opportunityId: String(appOpp._id) });
      expect(duplicate.status).toBe(409);

      const noTitle = await request(app).post("/api/applications").set(appAccount.auth).send({ organization: "Nowhere" });
      expect(noTitle.status).toBe(400);

      // The opportunity now reflects the tracked application status.
      const details = await request(app).get(`/api/opportunities/${appOpp._id}`).set(appAccount.auth);
      expect(details.body.application.status).toBe("applied");
      expect(details.body.opportunity.applicationStatus).toBe("applied");
    });

    it("creates interview and follow-up reminders, cancels them on rejection and revives on reopen", async () => {
      const list = await request(app).get("/api/applications").set(appAccount.auth);
      const application = list.body.items[0];
      expect(list.body.counts.applied).toBe(1);
      expect(list.body.statuses).toContain("interview");

      const interviewDate = new Date(Date.now() + 3 * DAY_MS);
      const followUpDate = new Date(Date.now() + 5 * DAY_MS);
      const updated = await request(app)
        .patch(`/api/applications/${application.id}`)
        .set(appAccount.auth)
        .send({ status: "interview", statusNote: "Interview scheduled", interviewDate: interviewDate.toISOString(), followUpDate: followUpDate.toISOString() });
      expect(updated.status).toBe(200);
      expect(updated.body.application.status).toBe("interview");
      expect(updated.body.application.statusHistory).toHaveLength(2);
      expect(updated.body.application.statusHistory[1]).toMatchObject({ status: "interview", note: "Interview scheduled" });

      const reminders = await Reminder.find({ applicationId: application.id, status: "pending", auto: true }).lean();
      expect(reminders.map((r) => r.type).sort()).toEqual(["follow_up", "interview"]);
      const keys = reminders.map((r) => r.dedupeKey);
      expect(keys).toContain(`app:${application.id}:interview`);
      expect(keys).toContain(`app:${application.id}:follow_up`);

      const decorated = await request(app).get("/api/applications").set(appAccount.auth);
      expect(decorated.body.items[0].reminders.interview).toBeTruthy();
      expect(decorated.body.items[0].reminders.followUp).toBeTruthy();
      expect(decorated.body.counts.interview).toBe(1);
      expect(decorated.body.counts.applied).toBe(0);

      const rejected = await request(app).patch(`/api/applications/${application.id}`).set(appAccount.auth).send({ status: "rejected" });
      expect(rejected.status).toBe(200);
      expect(await Reminder.countDocuments({ applicationId: application.id, status: "pending" })).toBe(0);
      expect(await Reminder.countDocuments({ applicationId: application.id, status: "cancelled" })).toBe(2);

      // Reopening reschedules the cancellable reminders.
      const reopened = await request(app).patch(`/api/applications/${application.id}`).set(appAccount.auth).send({ status: "assessment" });
      expect(reopened.status).toBe(200);
      expect(await Reminder.countDocuments({ applicationId: application.id, status: "pending" })).toBe(2);

      // Withdrawing again cancels them.
      await request(app).patch(`/api/applications/${application.id}`).set(appAccount.auth).send({ status: "withdrawn" });
      expect(await Reminder.countDocuments({ applicationId: application.id, status: "pending" })).toBe(0);

      // Status filter and search work.
      const filtered = await request(app).get("/api/applications?status=withdrawn,rejected").set(appAccount.auth);
      expect(filtered.body.items).toHaveLength(1);
      const searched = await request(app).get("/api/applications?q=polaris").set(appAccount.auth);
      expect(searched.body.items).toHaveLength(1);
      const miss = await request(app).get("/api/applications?q=zzzzzz").set(appAccount.auth);
      expect(miss.body.items).toHaveLength(0);
    });

    it("supports manual applications with their own deadline reminder", async () => {
      const deadline = new Date(Date.now() + 6 * DAY_MS);
      const res = await request(app)
        .post("/api/applications")
        .set(appAccount.auth)
        .send({ title: "Design Fellowship", organization: "Studio X", status: "interested", deadline: deadline.toISOString() });
      expect(res.status).toBe(201);
      const application = res.body.application;
      expect(application.opportunityId).toBeNull();
      expect(application.deadline).toBeTruthy();

      const reminders = await Reminder.find({ applicationId: application.id, type: "deadline", status: "pending" }).lean();
      expect(reminders).toHaveLength(1);
      expect(reminders[0].dedupeKey).toBe(`app:${application.id}:deadline`);

      const removed = await request(app).delete(`/api/applications/${application.id}`).set(appAccount.auth);
      expect(removed.status).toBe(200);
      expect(await Reminder.countDocuments({ applicationId: application.id })).toBe(0);
    });

    it("isolates applications between users", async () => {
      const other = await registerUser({ name: "Unrelated User" });
      const list = await request(app).get("/api/applications").set(other.auth);
      expect(list.body.items).toHaveLength(0);
      expect(list.body.pagination.total).toBe(0);

      const mine = await request(app).get("/api/applications").set(appAccount.auth);
      const target = mine.body.items[0];
      expect((await request(app).patch(`/api/applications/${target.id}`).set(other.auth).send({ status: "selected" })).status).toBe(404);
      expect((await request(app).delete(`/api/applications/${target.id}`).set(other.auth)).status).toBe(404);
      expect((await request(app).get("/api/applications")).status).toBe(401);
    });
  });

  describe("Custom reminders", () => {
    let user;

    beforeAll(async () => {
      user = await registerUser({ name: "Reminder User" });
      await onboardUser(user);
    });

    it("creates, validates, updates and deletes custom reminders", async () => {
      const past = await request(app).post("/api/reminders").set(user.auth).send({ title: "Too late", remindAt: new Date(Date.now() - 60000).toISOString() });
      expect(past.status).toBe(400);

      const noTitle = await request(app).post("/api/reminders").set(user.auth).send({ title: "", remindAt: new Date(Date.now() + 3600000).toISOString() });
      expect(noTitle.status).toBe(400);

      const remindAt = new Date(Date.now() + 60 * 60 * 1000);
      const created = await request(app)
        .post("/api/reminders")
        .set(user.auth)
        .send({ title: "Submit portfolio task", message: "Attach case study PDF", remindAt: remindAt.toISOString(), link: "/applications" });
      expect(created.status).toBe(201);
      const reminder = created.body.reminder;
      expect(reminder).toMatchObject({ type: "custom", auto: false, status: "pending", title: "Submit portfolio task" });

      const list = await request(app).get("/api/reminders?upcoming=true").set(user.auth);
      expect(list.body.items.map((item) => item.id)).toContain(reminder.id);

      const updated = await request(app)
        .patch(`/api/reminders/${reminder.id}`)
        .set(user.auth)
        .send({ title: "Submit portfolio task v2", remindAt: new Date(Date.now() + 90 * 60 * 1000).toISOString() });
      expect(updated.status).toBe(200);
      expect(updated.body.reminder.title).toBe("Submit portfolio task v2");

      // Another user cannot modify or delete it.
      const other = await registerUser({ name: "Reminder Intruder" });
      expect((await request(app).patch(`/api/reminders/${reminder.id}`).set(other.auth).send({ title: "Hacked" })).status).toBe(404);
      expect((await request(app).delete(`/api/reminders/${reminder.id}`).set(other.auth)).status).toBe(404);
    });

    it("delivers a custom reminder once and reschedules cleanly after delivery", async () => {
      const list = await request(app).get("/api/reminders?status=pending").set(user.auth);
      const reminder = list.body.items.find((item) => item.type === "custom");
      expect(reminder).toBeTruthy();

      const after = new Date(new Date(reminder.remindAt).getTime() + 60 * 1000);
      const run = await processDueReminders(after);
      expect(run.processed).toBeGreaterThanOrEqual(1);

      const notifications = await Notification.find({ userId: user.user.id, reminderId: reminder.id }).lean();
      expect(notifications).toHaveLength(1);
      expect(notifications[0].type).toBe("custom_reminder");
      expect(notifications[0].dedupeKey).toBe(`reminder:${reminder.id}`);

      const afterProcess = await request(app).get("/api/reminders").set(user.auth);
      const sent = afterProcess.body.items.find((item) => item.id === reminder.id);
      expect(sent.status).toBe("sent");

      // Rescheduling a sent reminder resets it to pending and clears the old notification slot.
      const moved = await request(app)
        .patch(`/api/reminders/${reminder.id}`)
        .set(user.auth)
        .send({ remindAt: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString() });
      expect(moved.status).toBe(200);
      expect(moved.body.reminder.status).toBe("pending");
      expect(moved.body.reminder.sentAt).toBeNull();
      expect(await Notification.countDocuments({ userId: user.user.id, reminderId: reminder.id })).toBe(0);

      const removed = await request(app).delete(`/api/reminders/${reminder.id}`).set(user.auth);
      expect(removed.status).toBe(200);
      expect((await request(app).delete(`/api/reminders/${reminder.id}`).set(user.auth)).status).toBe(404);
    });

    it("does not allow editing or deleting automatic reminders through the custom reminder endpoint", async () => {
      const auto = await Reminder.findOne({ type: "deadline", auto: true }).lean();
      if (!auto) return;
      const res = await request(app)
        .patch(`/api/reminders/${auto._id}`)
        .set(account.auth)
        .send({ title: "Should not change" });
      expect(res.status).toBe(404);
      const del = await request(app).delete(`/api/reminders/${auto._id}`).set(account.auth);
      expect(del.status).toBe(404);
    });
  });
});
