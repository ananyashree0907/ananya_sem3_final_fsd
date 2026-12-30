import http from "node:http";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Notification } from "../models/Notification.js";
import { Opportunity } from "../models/Opportunity.js";
import { Source } from "../models/Source.js";
import { SEED_OPPORTUNITIES } from "../seed/seedOpportunities.js";
import {
  normalizeRawOpportunity,
  runDiscoveryAll,
  runDiscoveryForSource,
} from "../services/discoveryService.js";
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

function istDayLabel(date) {
  return new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "long", year: "numeric", timeZone: "Asia/Kolkata" }).format(date);
}

describe("Discovery pipeline", () => {
  beforeAll(async () => {
    await resetDatabase();
  });

  afterAll(async () => {
    await closeDatabase();
  });

  describe("normalizeRawOpportunity", () => {
    const now = new Date("2026-06-01T10:00:00.000Z");

    it("rejects items without a usable title or http(s) URL", () => {
      expect(normalizeRawOpportunity(null, {}, now)).toBeNull();
      expect(normalizeRawOpportunity({ title: "   ", url: "https://example.com/a" }, {}, now)).toBeNull();
      expect(normalizeRawOpportunity({ title: "Role", url: "javascript:alert(1)" }, {}, now)).toBeNull();
      expect(normalizeRawOpportunity({ title: "Role", url: "ftp://example.com/a" }, {}, now)).toBeNull();
      expect(normalizeRawOpportunity({ title: "Role" }, {}, now)).toBeNull();
    });

    it("normalizes fields, extracts skills and flags missing information", () => {
      const raw = {
        title: "  New internship: Frontend Developer Intern (Remote) at Acme  ",
        url: "https://www.Example.com/jobs/frontend-intern/?utm_source=newsletter&ref=abc#apply",
        description:
          "<p>We are looking for a <b>React</b> and Node.js intern. This is a remote role, stipend ₹25,000 per month.</p><p>Apply by 15 June 2026.</p>",
        location: "Remote",
      };
      const data = normalizeRawOpportunity(raw, { categoryHint: "internship" }, now);
      expect(data).toBeTruthy();
      expect(data.title).toBe("Frontend Developer Intern (Remote) at Acme");
      expect(data.organization).toBe("Acme");
      expect(data.description).not.toContain("<p>");
      expect(data.description).toContain("React");
      expect(data.applyUrl).toBe(raw.url);
      expect(data.canonicalUrl).toBe("https://example.com/jobs/frontend-intern");
      expect(data.dedupeKey).toBeTruthy();
      expect(data.dedupeKey).toHaveLength(40);
      expect(data.category).toBe("internship");
      expect(data.requiredSkills).toEqual(expect.arrayContaining(["React", "Node.js"]));
      expect(data.requiredSkills.length).toBe(new Set(data.requiredSkills.map((s) => s.toLowerCase())).size);
      expect(data.isRemote).toBe(true);
      expect(data.workMode).toBe("remote");
      expect(data.location).toBe("Remote");
      expect(data.isPaid).toBe(true);
      expect(data.compensationAmount).toBe(25000);
      expect(data.deadline).toBeInstanceOf(Date);
      expect(data.deadline.toISOString()).toBe("2026-06-15T18:29:59.999Z");
      expect(data.flagReasons).toEqual([]);
    });

    it("produces stable dedupe keys across tracking params and duplicate group keys across similar titles", () => {
      const a = normalizeRawOpportunity(
        { title: "Data Science Intern", organization: "Acme Corp", url: "https://example.com/jobs/123?utm_campaign=x" },
        {},
        now
      );
      const b = normalizeRawOpportunity(
        { title: "Data Science Intern", organization: "Acme Corp", url: "https://EXAMPLE.com/jobs/123/#top" },
        {},
        now
      );
      expect(a.dedupeKey).toBe(b.dedupeKey);
      expect(a.duplicateGroupKey).toBe(b.duplicateGroupKey);
      expect(a.dedupeKey).not.toBe(a.duplicateGroupKey);

      const c = normalizeRawOpportunity(
        { title: "Data Science Intern", organization: "Acme Corp", url: "https://example.com/jobs/456" },
        {},
        now
      );
      expect(c.dedupeKey).not.toBe(a.dedupeKey);
      expect(c.duplicateGroupKey).toBe(a.duplicateGroupKey);
    });

    it("flags missing deadline and missing organization instead of inventing them", () => {
      const data = normalizeRawOpportunity(
        { title: "Community Contributor Program", url: "https://example.org/apply" },
        {},
        now
      );
      expect(data.flagReasons).toEqual(expect.arrayContaining(["missing_deadline", "missing_organization"]));
      expect(data.deadline).toBeNull();
      expect(data.organization).toBe("");
      expect(data.eligibility).toBe("");
      expect(data.externalId).toBe("");
    });

    it("handles a deadline that has already passed", () => {
      const data = normalizeRawOpportunity(
        { title: "Old Contest", organization: "Club", url: "https://example.org/old", deadline: "2026-05-01" },
        {},
        now
      );
      expect(data.deadline.getTime()).toBeLessThan(now.getTime());
    });
  });

  describe("seed discovery", () => {
    it("ingests, normalizes and de-duplicates the curated seed catalogue", async () => {
      const seedSource = await createSource({ name: "Built-in Seed", type: "seed", adapter: "seed", url: "seed://builtin" });
      const now = new Date();
      const matcher = await registerUser({ name: "Seed Matcher" });
      await onboardUser(matcher, {
        skills: ["React", "JavaScript", "TypeScript", "Node.js"],
        preferredCategories: ["internship"],
        preferredLocation: "Bengaluru",
        remotePreference: "any",
        experienceLevel: "student",
        preferredStipendMin: 0,
      });
      const uninterested = await registerUser({ name: "No Categories" });
      await onboardUser(uninterested, {
        fullName: "No Categories",
        inAppNotifications: { newMatches: false },
        emailNotifications: { newMatches: false },
      });

      const log = await runDiscoveryForSource(seedSource, { triggeredBy: "test", now, notify: true });
      expect(log.status).toBe("success");
      expect(log.fetched).toBe(SEED_OPPORTUNITIES.length);
      expect(log.created).toBe(SEED_OPPORTUNITIES.length);
      expect(log.skipped).toBe(0);
      expect(log.updated).toBe(0);
      // One seed row intentionally ships without a deadline and one is already past.
      expect(log.flagged).toBe(1);
      expect(log.expired).toBe(1);
      expect(log.triggeredBy).toBe("test");
      expect(log.finishedAt).toBeTruthy();

      const all = await Opportunity.find({}).lean();
      expect(all).toHaveLength(SEED_OPPORTUNITIES.length);
      expect(new Set(all.map((o) => o.dedupeKey)).size).toBe(all.length);
      expect(all.filter((o) => o.status === "expired")).toHaveLength(1);
      expect(all.filter((o) => o.status === "active")).toHaveLength(SEED_OPPORTUNITIES.length - 1);

      const flagged = all.filter((o) => o.verificationStatus === "flagged");
      expect(flagged).toHaveLength(1);
      expect(flagged[0].flagReasons).toEqual(["missing_deadline"]);

      const unverified = all.filter((o) => o.verificationStatus === "unverified");
      expect(unverified.length).toBeGreaterThanOrEqual(1);
      const verified = all.filter((o) => o.verificationStatus === "verified");
      expect(verified.length).toBeGreaterThanOrEqual(15);

      // Verify a couple of curated rows kept their structured facts.
      const microsoft = all.find((o) => o.organization === "Microsoft" && o.title === "Software Engineering Intern");
      expect(microsoft).toBeTruthy();
      expect(microsoft.category).toBe("internship");
      expect(microsoft.workMode).toBe("onsite");
      expect(microsoft.compensationAmount).toBe(80000);
      expect(microsoft.experienceLevel).toBe("student");
      expect(microsoft.sourceName).toBe("Built-in Seed");
      expect(microsoft.sourceType).toBe("seed");
      expect(microsoft.deadline.getTime()).toBeGreaterThan(now.getTime());

      const updatedSource = await Source.findById(seedSource._id).lean();
      expect(updatedSource.lastStatus).toBe("success");
      expect(updatedSource.lastRunAt).toBeTruthy();
      expect(updatedSource.lastRunStats).toMatchObject({ fetched: SEED_OPPORTUNITIES.length, created: SEED_OPPORTUNITIES.length });

      // Matching users were notified once per new opportunity, and only where relevant.
      const notifications = await Notification.find({ userId: matcher.user.id, type: "new_match" }).lean();
      expect(notifications.length).toBeGreaterThanOrEqual(1);
      expect(notifications.every((n) => n.dedupeKey === `new_match:${matcher.user.id}:${n.opportunityId}`)).toBe(true);
      expect(notifications.every((n) => /^New match \(\d+%\):/.test(n.title))).toBe(true);
      expect(notifications.every((n) => n.link.startsWith("/opportunities/"))).toBe(true);
      expect(notifications.every((n) => n.email === true && n.emailStatus === "skipped")).toBe(true);
      // Notifications only reference active, unflagged, internship opportunities in this case.
      const notifiedIds = notifications.map((n) => String(n.opportunityId));
      for (const item of all.filter((o) => notifiedIds.includes(String(o._id)))) {
        expect(item.status).toBe("active");
        expect(item.category).toBe("internship");
        expect(item.verificationStatus).not.toBe("flagged");
      }
      expect(await Notification.countDocuments({ userId: uninterested.user.id, type: "new_match" })).toBe(0);

      // Second run at the same instant does not duplicate rows or notifications.
      const second = await runDiscoveryForSource(seedSource, { triggeredBy: "test", now, notify: true });
      expect(second.status).toBe("success");
      expect(second.created).toBe(0);
      expect(second.updated).toBe(0);
      expect(second.skipped).toBe(SEED_OPPORTUNITIES.length);
      expect(await Opportunity.countDocuments({})).toBe(SEED_OPPORTUNITIES.length);
      expect(await Notification.countDocuments({ userId: matcher.user.id, type: "new_match" })).toBe(notifications.length);
    });

    it("records a failed run when a source cannot be fetched", async () => {
      const broken = await createSource({ name: "Broken Feed", type: "rss", adapter: "generic", url: "http://127.0.0.1:1/feed.xml" });
      const log = await runDiscoveryForSource(broken, { triggeredBy: "test", notify: false });
      expect(log.status).toBe("failed");
      expect(log.errors.length).toBeGreaterThan(0);
      expect(log.fetched).toBe(0);
      const stored = await Source.findById(broken._id).lean();
      expect(stored.lastStatus).toBe("failed");
      expect(stored.lastError).toBeTruthy();
      await Source.deleteOne({ _id: broken._id });
    });
  });

  describe("JSON adapter ingestion, updates and expiry", () => {
    let server;
    let baseUrl;
    let jobs;

    beforeAll(async () => {
      server = http.createServer((req, res) => {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ jobs }));
      });
      await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
      baseUrl = `http://127.0.0.1:${server.address().port}`;
    });

    afterAll(async () => {
      await new Promise((resolve) => server.close(resolve));
    });

    it("ingests, updates, skips invalid rows, flags uncertain data and sweeps expired listings", async () => {
      const now = new Date();
      const deadlineA = istDayLabel(new Date(now.getTime() + 20 * DAY_MS));
      const deadlineB = istDayLabel(new Date(now.getTime() + 30 * DAY_MS));

      jobs = [
        {
          id: 1,
          title: "Frontend Engineering Intern",
          company_name: "Acme Remote",
          description: `<p>Work with React, TypeScript and Node.js. This is a remote internship with a stipend of $2,000 per month. Apply by ${deadlineA}.</p>`,
          url: "https://acme.example.com/jobs/1?utm_source=feed",
          candidate_required_location: "Remote",
          job_type: "internship",
          tags: ["React", "TypeScript"],
        },
        {
          id: 2,
          title: "Community Evangelist",
          company_name: "Acme Remote",
          description: "Help our developer community grow. Remote full-time role with an annual salary of $60,000.",
          url: "https://acme.example.com/jobs/2",
          candidate_required_location: "Remote",
          job_type: "full_time",
          tags: ["Community"],
        },
        {
          id: 3,
          title: "Broken Link Role",
          company_name: "Nowhere Inc",
          description: "This row has an invalid URL and should be skipped.",
          url: "not-a-valid-url",
          job_type: "full_time",
        },
        {
          id: 4,
          title: "Frontend Engineering Intern",
          company_name: "Acme Remote",
          description: `<p>Work with React, TypeScript and Node.js. This is a remote internship with a stipend of $2,000 per month. Apply by ${deadlineA}.</p>`,
          url: "https://acme.example.com/jobs/1-mirror",
          candidate_required_location: "Remote",
          job_type: "internship",
          tags: ["React", "TypeScript"],
        },
      ];

      const source = await createSource({
        name: "Local Remotive Feed",
        type: "json",
        adapter: "remotive",
        url: `${baseUrl}/remotive`,
      });

      // Pre-existing active listing whose deadline has passed must be swept to expired.
      const stale = await createOpportunity(source, { title: "Stale Active Listing", deadline: new Date(now.getTime() - 2 * DAY_MS) });

      const first = await runDiscoveryForSource(source, { triggeredBy: "test", now, notify: false });
      expect(first.status).toBe("success");
      expect(first.fetched).toBe(4);
      expect(first.created).toBe(3);
      expect(first.skipped).toBe(1);
      expect(first.expired).toBe(1);
      expect(first.flagged).toBe(2);

      const createdA = await Opportunity.findOne({ canonicalUrl: "https://acme.example.com/jobs/1" }).lean();
      expect(createdA).toBeTruthy();
      expect(createdA.title).toBe("Frontend Engineering Intern");
      expect(createdA.organization).toBe("Acme Remote");
      expect(createdA.category).toBe("internship");
      expect(createdA.isRemote).toBe(true);
      expect(createdA.workMode).toBe("remote");
      expect(createdA.requiredSkills).toEqual(expect.arrayContaining(["React", "TypeScript", "Node.js"]));
      expect(createdA.compensationType).toBe("stipend");
      expect(createdA.compensationAmount).toBe(2000);
      expect(createdA.isPaid).toBe(true);
      expect(createdA.deadline).toBeTruthy();
      expect(createdA.deadline.getTime()).toBeGreaterThan(now.getTime());
      expect(createdA.flagReasons).toEqual([]);
      expect(createdA.verificationStatus).toBe("unverified");
      expect(createdA.sourceName).toBe("Local Remotive Feed");
      expect(createdA.externalId).toBe("remotive:1");

      const createdB = await Opportunity.findOne({ canonicalUrl: "https://acme.example.com/jobs/2" }).lean();
      expect(createdB.flagReasons).toEqual(["missing_deadline"]);
      expect(createdB.deadline).toBeNull();
      expect(createdB.verificationStatus).toBe("flagged");
      expect(createdB.eligibility).toBe("");
      expect(createdB.category).toBe("full_time_job");

      // Same title + organization at a different URL is linked and flagged as a possible duplicate.
      const duplicate = await Opportunity.findOne({ canonicalUrl: "https://acme.example.com/jobs/1-mirror" }).lean();
      expect(duplicate.flagReasons).toContain("possible_duplicate");
      expect(String(duplicate.possibleDuplicateOf)).toBe(String(createdA._id));
      expect(duplicate.verificationStatus).toBe("flagged");

      // Invalid URL row was skipped entirely.
      expect(await Opportunity.countDocuments({ title: "Broken Link Role" })).toBe(0);

      // Flagged duplicates stay out of the user-facing catalogue while the original stays visible.
      const reader = await registerUser({ name: "Feed Reader" });
      await onboardUser(reader, { fullName: "Feed Reader" });
      const catalogue = await request(app).get("/api/opportunities?limit=48").set(reader.auth);
      expect(catalogue.status).toBe(200);
      const visibleIds = catalogue.body.items.map((item) => item.id);
      expect(visibleIds).toContain(String(createdA._id));
      expect(visibleIds).not.toContain(String(duplicate._id));
      expect(visibleIds).not.toContain(String(stale._id));

      // Expiry sweep ran.
      expect((await Opportunity.findById(stale._id).lean()).status).toBe("expired");

      // ── Second fetch: update data & fill missing deadline ──────────────────
      jobs = [
        {
          id: 1,
          title: "Frontend Developer Intern",
          company_name: "Acme Remote",
          description: `<p>Work with React, TypeScript, Next.js and Node.js. This is a remote internship with a stipend of $2,500 per month. Apply by ${deadlineA}.</p>`,
          url: "https://acme.example.com/jobs/1?utm_source=feed",
          candidate_required_location: "Remote",
          job_type: "internship",
          tags: ["React", "TypeScript"],
        },
        {
          id: 2,
          title: "Community Evangelist",
          company_name: "Acme Remote",
          description: `Help our developer community grow. Remote full-time role with an annual salary of $60,000. Apply by ${deadlineB}.`,
          url: "https://acme.example.com/jobs/2",
          candidate_required_location: "Remote",
          job_type: "full_time",
          tags: ["Community"],
        },
        {
          id: 4,
          title: "Frontend Engineering Intern",
          company_name: "Acme Remote",
          description: `<p>Work with React, TypeScript and Node.js. This is a remote internship with a stipend of $2,000 per month. Apply by ${deadlineA}.</p>`,
          url: "https://acme.example.com/jobs/1-mirror",
          candidate_required_location: "Remote",
          job_type: "internship",
          tags: ["React", "TypeScript"],
        },
      ];

      const second = await runDiscoveryForSource(source, { triggeredBy: "test", now: new Date(), notify: false });
      expect(second.status).toBe("success");
      expect(second.fetched).toBe(3);
      expect(second.created).toBe(0);
      expect(second.updated).toBe(2);
      expect(second.skipped).toBe(1);

      const updatedA = await Opportunity.findById(createdA._id).lean();
      expect(updatedA.title).toBe("Frontend Developer Intern");
      expect(updatedA.requiredSkills).toEqual(expect.arrayContaining(["React", "TypeScript", "Next.js", "Node.js"]));
      expect(updatedA.compensationAmount).toBe(2500);

      const updatedB = await Opportunity.findById(createdB._id).lean();
      expect(updatedB.deadline).toBeTruthy();
      expect(updatedB.deadline.getTime()).toBeGreaterThan(now.getTime());
      // The auto "missing_deadline" flag is cleared once the deadline is known.
      expect(updatedB.flagReasons).toEqual([]);
      expect(updatedB.verificationStatus).toBe("unverified");

      expect(await Opportunity.countDocuments({ sourceName: "Local Remotive Feed" })).toBe(4);
      const storedSource = await Source.findById(source._id).lean();
      expect(storedSource.lastStatus).toBe("success");
      expect(storedSource.lastRunStats).toMatchObject({ fetched: 3, updated: 2 });
    });

    it("does not re-create or re-notify an opportunity already seen by a user", async () => {
      const user = await registerUser({ name: "Feed Matcher" });
      await onboardUser(user, {
        skills: ["React", "TypeScript", "Next.js", "Node.js"],
        preferredCategories: ["internship"],
        preferredLocation: "Anywhere",
        remotePreference: "remote",
        experienceLevel: "student",
        preferredStipendMin: 0,
      });
      const source = await Source.findOne({ name: "Local Remotive Feed" });
      const now = new Date();

      // Re-running with an unchanged feed should produce no new matches.
      await runDiscoveryForSource(source, { triggeredBy: "test", now, notify: true });
      const before = await Notification.countDocuments({ userId: user.user.id, type: "new_match" });

      // A brand new listing that matches the user triggers exactly one notification.
      jobs.push({
        id: 5,
        title: "React Native Intern",
        company_name: "Acme Remote",
        description: `Build mobile apps with React Native, React and TypeScript. Remote internship with stipend. Apply by ${istDayLabel(new Date(now.getTime() + 25 * DAY_MS))}.`,
        url: "https://acme.example.com/jobs/5",
        candidate_required_location: "Remote",
        job_type: "internship",
        tags: ["React Native", "TypeScript"],
      });

      const run = await runDiscoveryForSource(source, { triggeredBy: "test", now, notify: true });
      expect(run.created).toBe(1);
      const after = await Notification.find({ userId: user.user.id, type: "new_match" }).lean();
      expect(after.filter((n) => n.title.includes("React Native Intern"))).toHaveLength(1);

      // Re-delivering the same notification is idempotent.
      const { notifyNewMatches } = await import("../services/notificationService.js");
      const createdOpp = await Opportunity.findOne({ title: "React Native Intern" });
      await notifyNewMatches(createdOpp);
      expect(await Notification.countDocuments({ userId: user.user.id, type: "new_match" })).toBe(after.length);
      expect(after.length).toBeGreaterThanOrEqual(before);
      // Stop hitting the local test server from later tests.
      await Source.updateOne({ name: "Local Remotive Feed" }, { $set: { enabled: false } });
    });
  });

  describe("scheduling", () => {
    it("respects fetch intervals, disabled sources and one-shot seed behaviour", async () => {
      const seedSource = await Source.findOne({ name: "Built-in Seed" });
      const now = new Date();
      const scheduled = await runDiscoveryAll({ triggeredBy: "scheduler", now, notify: false });
      expect(scheduled.some((log) => String(log.sourceId) === String(seedSource._id))).toBe(false);
      // Non-seed sources with a recent run are also skipped.
      expect(scheduled).toHaveLength(0);

      const disabled = await createSource({ name: "Disabled Source", enabled: false });
      const manual = await runDiscoveryAll({ triggeredBy: "manual", now, notify: false });
      expect(manual.some((log) => String(log.sourceId) === String(disabled._id))).toBe(false);
      await Source.deleteOne({ _id: disabled._id });

      // Manual single-source runs work regardless of schedule.
      const single = await runDiscoveryAll({ triggeredBy: "admin", now, sourceId: String(seedSource._id), notify: false });
      expect(single).toHaveLength(1);
      expect(String(single[0].sourceId)).toBe(String(seedSource._id));
    });
  });
});
