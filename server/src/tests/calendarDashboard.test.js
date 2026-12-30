import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Reminder } from "../models/Reminder.js";
import {
  app,
  closeDatabase,
  createOpportunity,
  createSource,
  DAY_MS,
  onboardUser,
  registerUser,
  request,
  resetDatabase,
} from "./helpers.js";

describe("Calendar & Dashboard API", () => {
  let source;
  let account;
  let savedOpp;
  let appliedOpp;
  let appliedApplication;
  let manualApplication;
  let customReminder;

  const now = Date.now();
  const iso = (offsetDays) => new Date(now + offsetDays * DAY_MS).toISOString();

  beforeAll(async () => {
    await resetDatabase();
    source = await createSource({ name: "Calendar Source" });
    account = await registerUser({ name: "Calendar User" });
    await onboardUser(account, {
      fullName: "Calendar User",
      skills: ["React", "JavaScript", "Node.js", "MongoDB"],
      preferredCategories: ["internship", "hackathon"],
      preferredLocation: "Bengaluru",
      remotePreference: "any",
      experienceLevel: "student",
      preferredStipendMin: 0,
    });

    savedOpp = await createOpportunity(source, {
      title: "Calendar Saved Internship",
      organization: "Calibrate Labs",
      category: "internship",
      requiredSkills: ["React", "JavaScript"],
      location: "Bengaluru, India",
      deadline: new Date(iso(5)),
    });
    appliedOpp = await createOpportunity(source, {
      title: "Calendar Applied Internship",
      organization: "Apply Works",
      category: "internship",
      requiredSkills: ["React", "Node.js"],
      location: "Bengaluru, India",
      deadline: new Date(iso(8)),
    });
    await createOpportunity(source, {
      title: "Calendar Matching Hackathon",
      organization: "Hack Hub",
      category: "hackathon",
      requiredSkills: ["React", "Node.js"],
      workMode: "remote",
      isRemote: true,
      location: "Remote",
      deadline: new Date(iso(12)),
      compensationType: "prize",
      compensationAmount: 50000,
      compensationText: "₹50,000 prize pool",
    });

    // Saved listing (deadline +5d) with default reminders.
    const save = await request(app).post("/api/saved").set(account.auth).send({ opportunityId: String(savedOpp._id) });
    expect(save.status).toBe(201);

    // Application for an opportunity (deadline +8d, interview +2d, follow-up +4d).
    const applied = await request(app)
      .post("/api/applications")
      .set(account.auth)
      .send({ opportunityId: String(appliedOpp._id), status: "applied" });
    expect(applied.status).toBe(201);
    appliedApplication = applied.body.application;
    const updated = await request(app)
      .patch(`/api/applications/${appliedApplication.id}`)
      .set(account.auth)
      .send({ status: "interview", interviewDate: iso(2), followUpDate: iso(4) });
    expect(updated.status).toBe(200);

    // Manual application with its own deadline (+3d).
    const manual = await request(app)
      .post("/api/applications")
      .set(account.auth)
      .send({ title: "Manual Design Fellowship", organization: "Studio X", status: "interested", deadline: iso(3) });
    expect(manual.status).toBe(201);
    manualApplication = manual.body.application;

    // Custom reminder (+6d).
    const reminder = await request(app)
      .post("/api/reminders")
      .set(account.auth)
      .send({ title: "Follow up with mentor", remindAt: iso(6), message: "Ask about referral" });
    expect(reminder.status).toBe(201);
    customReminder = reminder.body.reminder;
  });

  afterAll(async () => {
    await closeDatabase();
  });

  describe("Calendar", () => {
    it("builds unified, sorted events for the requested range", async () => {
      const start = encodeURIComponent(iso(-1));
      const end = encodeURIComponent(iso(10));
      const res = await request(app).get(`/api/calendar?start=${start}&end=${end}`).set(account.auth);
      expect(res.status).toBe(200);
      const events = res.body.events;

      const byType = (type) => events.filter((event) => event.type === type);
      const deadlineEvents = byType("deadline");
      // Saved deadline (+5d) plus the deadline of the tracked, non-saved opportunity (+8d)
      // and the manual application deadline (+3d).
      expect(deadlineEvents.map((e) => e.id).sort()).toEqual(
        [`saved-deadline-${savedOpp._id}`, `application-deadline-${appliedApplication.id}`, `application-deadline-${manualApplication.id}`].sort()
      );
      expect(deadlineEvents.find((e) => e.id === `saved-deadline-${savedOpp._id}`)).toMatchObject({
        subtype: "saved",
        opportunityId: String(savedOpp._id),
        link: `/opportunities/${savedOpp._id}`,
        title: "Calendar Saved Internship",
      });
      expect(deadlineEvents.find((e) => e.id === `application-deadline-${manualApplication.id}`)).toMatchObject({
        subtype: "application",
        applicationId: manualApplication.id,
        link: "/applications",
      });

      const interviews = byType("interview");
      expect(interviews).toHaveLength(1);
      expect(interviews[0]).toMatchObject({
        title: "Calendar Applied Internship",
        opportunityId: String(appliedOpp._id),
        link: "/applications",
      });

      const followUps = byType("follow_up");
      expect(followUps).toHaveLength(1);
      expect(followUps[0].subtitle).toMatch(/Follow up/i);

      const customs = byType("custom");
      expect(customs).toHaveLength(1);
      expect(customs[0]).toMatchObject({
        id: `custom-${customReminder.id}`,
        title: "Follow up with mentor",
        reminderId: customReminder.id,
        link: "/calendar",
      });

      // Events are sorted chronologically and carry colors.
      for (let i = 1; i < events.length; i += 1) {
        expect(new Date(events[i - 1].date).getTime()).toBeLessThanOrEqual(new Date(events[i].date).getTime());
      }
      expect(events.every((event) => typeof event.color === "string" && event.color.startsWith("#"))).toBe(true);
      // The +12d hackathon deadline is outside the requested range.
      expect(events.some((event) => event.title === "Calendar Matching Hackathon")).toBe(false);
    });

    it("deduplicates a deadline when the same opportunity is both saved and tracked", async () => {
      // Saving the applied opportunity should suppress its separate application-deadline event.
      const save = await request(app).post("/api/saved").set(account.auth).send({ opportunityId: String(appliedOpp._id) });
      expect(save.status).toBe(201);
      const start = encodeURIComponent(iso(-1));
      const end = encodeURIComponent(iso(10));
      const res = await request(app).get(`/api/calendar?start=${start}&end=${end}`).set(account.auth);
      const deadlineIds = res.body.events.filter((e) => e.type === "deadline").map((e) => e.id);
      expect(deadlineIds).toContain(`saved-deadline-${appliedOpp._id}`);
      expect(deadlineIds).not.toContain(`application-deadline-${appliedApplication.id}`);
      expect(deadlineIds).toContain(`saved-deadline-${savedOpp._id}`);
      expect(deadlineIds).toContain(`application-deadline-${manualApplication.id}`);

      // Restore the original state for later dashboard assertions.
      const remove = await request(app).delete(`/api/saved/${appliedOpp._id}`).set(account.auth);
      expect(remove.status).toBe(200);
    });

    it("filters events by narrower ranges", async () => {
      const narrowStart = encodeURIComponent(new Date(now + 1.5 * DAY_MS).toISOString());
      const narrowEnd = encodeURIComponent(new Date(now + 3.5 * DAY_MS).toISOString());
      const res = await request(app).get(`/api/calendar?start=${narrowStart}&end=${narrowEnd}`).set(account.auth);
      expect(res.status).toBe(200);
      const types = res.body.events.map((e) => e.type);
      expect(types).toEqual(expect.arrayContaining(["interview", "deadline"]));
      expect(types).not.toContain("follow_up");
      expect(types).not.toContain("custom");
      expect(res.body.events.find((e) => e.type === "deadline").id).toBe(`application-deadline-${manualApplication.id}`);
    });

    it("excludes cancelled/sent custom reminders and handles invalid or oversized ranges", async () => {
      // Custom reminders only show while pending; automatic deadline reminders never show as custom events.
      const start = encodeURIComponent(iso(-1));
      const end = encodeURIComponent(iso(10));
      await Reminder.updateOne({ _id: customReminder.id }, { $set: { status: "cancelled" } });
      const withoutCustom = await request(app).get(`/api/calendar?start=${start}&end=${end}`).set(account.auth);
      expect(withoutCustom.body.events.some((e) => e.type === "custom")).toBe(false);
      await Reminder.updateOne({ _id: customReminder.id }, { $set: { status: "pending" } });

      const invalid = await request(app).get("/api/calendar?start=not-a-date").set(account.auth);
      expect(invalid.status).toBe(400);
      const reversed = await request(app).get(`/api/calendar?start=${encodeURIComponent(iso(5))}&end=${encodeURIComponent(iso(1))}`).set(account.auth);
      expect(reversed.status).toBe(400);

      const huge = await request(app)
        .get(`/api/calendar?start=${encodeURIComponent(iso(0))}&end=${encodeURIComponent(iso(2000))}`)
        .set(account.auth);
      expect(huge.status).toBe(200);
      const spanDays = (new Date(huge.body.range.end).getTime() - new Date(huge.body.range.start).getTime()) / DAY_MS;
      expect(spanDays).toBe(400);

      expect((await request(app).get("/api/calendar")).status).toBe(401);
    });

    it("isolates calendar events per user", async () => {
      const other = await registerUser({ name: "Other Calendar User" });
      await onboardUser(other);
      const res = await request(app).get(`/api/calendar?start=${encodeURIComponent(iso(-1))}&end=${encodeURIComponent(iso(20))}`).set(other.auth);
      expect(res.status).toBe(200);
      expect(res.body.events).toEqual([]);
    });
  });

  describe("Dashboard", () => {
    it("requires authentication", async () => {
      expect((await request(app).get("/api/dashboard")).status).toBe(401);
    });

    it("aggregates stats, upcoming events, top matches and recent applications", async () => {
      const res = await request(app).get("/api/dashboard").set(account.auth);
      expect(res.status).toBe(200);

      expect(res.body.stats).toMatchObject({
        savedCount: 1,
        applicationCount: 2,
        activeApplications: 2,
        upcomingInterviews: 1,
        activeOpportunities: 3,
        newThisWeek: 3,
      });
      expect(res.body.stats.recommendedCount).toBeGreaterThanOrEqual(1);
      expect(res.body.stats.unreadNotifications).toBeGreaterThanOrEqual(1); // welcome notification
      expect(res.body.stats.upcomingEventsCount).toBeGreaterThanOrEqual(3);

      // Upcoming events in the next 7 days: saved deadline (+5d), interview (+2d), follow-up (+4d), manual deadline (+3d), custom (+6d).
      expect(res.body.upcomingEvents.length).toBeLessThanOrEqual(6);
      expect(res.body.upcomingEvents.length).toBeGreaterThanOrEqual(5);
      expect(res.body.upcomingEvents.map((e) => e.type)).toEqual(
        expect.arrayContaining(["deadline", "interview", "follow_up", "custom"])
      );

      expect(res.body.recentMatches.length).toBeGreaterThanOrEqual(1);
      expect(res.body.recentMatches.length).toBeLessThanOrEqual(3);
      for (const item of res.body.recentMatches) {
        expect(item.match.score).toBeGreaterThanOrEqual(60);
        expect(item.match.reasons.length).toBeGreaterThan(0);
        expect(item.match.eligibilityNote).toMatch(/does not guarantee eligibility/i);
        expect(item.match.missingSkills).toEqual(expect.any(Array));
        expect(item.match.matchingSkills).toEqual(expect.any(Array));
      }
      for (let i = 1; i < res.body.recentMatches.length; i += 1) {
        expect(res.body.recentMatches[i - 1].match.score).toBeGreaterThanOrEqual(res.body.recentMatches[i].match.score);
      }

      expect(res.body.recentApplications.length).toBe(2);
      expect(res.body.recentApplications[0]).toHaveProperty("status");
      expect(res.body.profile).toMatchObject({ fullName: "Calendar User", isOnboarded: true, hasSkills: true });
      expect(res.body.profile.preferences.skills).toEqual(["React", "JavaScript", "Node.js", "MongoDB"]);
    });

    it("shows an empty-state dashboard for a new user with no activity", async () => {
      const fresh = await registerUser({ name: "Brand New" });
      const res = await request(app).get("/api/dashboard").set(fresh.auth);
      expect(res.status).toBe(200);
      expect(res.body.stats.savedCount).toBe(0);
      expect(res.body.stats.applicationCount).toBe(0);
      expect(res.body.stats.activeApplications).toBe(0);
      expect(res.body.stats.upcomingInterviews).toBe(0);
      expect(res.body.recentMatches).toEqual([]);
      expect(res.body.recentApplications).toEqual([]);
      expect(res.body.upcomingEvents).toEqual([]);
      expect(res.body.profile).toMatchObject({ fullName: "Brand New", isOnboarded: false, hasSkills: false });
    });
  });
});
