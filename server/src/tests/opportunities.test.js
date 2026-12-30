import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Opportunity } from "../models/Opportunity.js";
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

describe("Preferences, discovery catalogue & recommendations", () => {
  let source;
  let fixtures;

  beforeAll(async () => {
    await resetDatabase();
    source = await createSource({ name: "Catalogue Source" });
    const now = Date.now();
    const soon = new Date(now + 2 * DAY_MS);
    const medium = new Date(now + 15 * DAY_MS);
    const later = new Date(now + 45 * DAY_MS);

    fixtures = {
      reactIntern: await createOpportunity(source, {
        title: "Frontend React Intern",
        organization: "Nova Labs",
        category: "internship",
        requiredSkills: ["React", "JavaScript", "TypeScript"],
        location: "Bengaluru, India",
        workMode: "onsite",
        isRemote: false,
        compensationType: "stipend",
        compensationAmount: 40000,
        compensationText: "₹40,000 / month",
        isPaid: true,
        experienceLevel: "student",
        deadline: soon,
      }),
      remoteJob: await createOpportunity(source, {
        title: "Remote Backend Engineer",
        organization: "Cloud Nine",
        category: "full_time_job",
        requiredSkills: ["Node.js", "MongoDB", "AWS"],
        location: "Remote",
        workMode: "remote",
        isRemote: true,
        compensationType: "salary",
        compensationAmount: 1200000,
        compensationText: "$40,000 / year",
        isPaid: true,
        experienceLevel: "fresher",
        deadline: later,
      }),
      unpaidHackathon: await createOpportunity(source, {
        title: "Smart India Hackathon",
        organization: "Ministry of Education",
        category: "hackathon",
        description: "Build solutions for real problems. Registration closes soon.",
        requiredSkills: ["Python", "Machine Learning"],
        location: "Online",
        workMode: "remote",
        isRemote: true,
        compensationType: "prize",
        compensationAmount: 100000,
        compensationText: "₹1,00,000 prize pool",
        isPaid: true,
        experienceLevel: "any",
        deadline: medium,
      }),
      scholarship: await createOpportunity(source, {
        title: "Merit Scholarship for Women in Tech",
        organization: "Future Foundation",
        category: "scholarship",
        requiredSkills: [],
        location: "Delhi, India",
        workMode: "onsite",
        compensationType: "none",
        compensationAmount: null,
        compensationText: "",
        isPaid: false,
        experienceLevel: "student",
        deadline: later,
      }),
      expiredJob: await createOpportunity(source, {
        title: "Expired Data Analyst Role",
        category: "full_time_job",
        deadline: new Date(now - 2 * DAY_MS),
      }),
      removedJob: await createOpportunity(source, {
        title: "Removed Role",
        status: "removed",
        deadline: later,
      }),
      archivedJob: await createOpportunity(source, {
        title: "Archived Role",
        status: "archived",
        deadline: later,
      }),
      duplicateJob: await createOpportunity(source, {
        title: "Possible Duplicate Role",
        category: "fellowship",
        deadline: later,
        verificationStatus: "flagged",
        flagReasons: ["possible_duplicate"],
      }),
      noDeadlineJob: await createOpportunity(source, {
        title: "Rolling Part-time Designer",
        category: "part_time_job",
        requiredSkills: ["Figma"],
        location: "Hybrid — Pune",
        workMode: "hybrid",
        isRemote: false,
        experienceLevel: "any",
        deadline: null,
      }),
    };
  });

  afterAll(async () => {
    await closeDatabase();
  });

  describe("Preferences API", () => {
    it("returns defaults for a new user and requires auth", async () => {
      expect((await request(app).get("/api/preferences")).status).toBe(401);
      const user = await registerUser({ name: "Prefs User" });
      const res = await request(app).get("/api/preferences").set(user.auth);
      expect(res.status).toBe(200);
      expect(res.body.preferences).toMatchObject({
        fullName: "Prefs User",
        skills: [],
        preferredCategories: [],
        remotePreference: "any",
        experienceLevel: "student",
        preferredStipendMin: 0,
        remindersEnabled: true,
        reminderOffsetsDays: [7, 3, 1, 0],
      });
      expect(res.body.preferences.emailNotifications.deadlineReminders).toBe(true);
    });

    it("validates categories, reminder offsets and numeric coercion", async () => {
      const user = await registerUser({ name: "Validation User" });

      const badCategory = await request(app)
        .put("/api/preferences")
        .set(user.auth)
        .send({ preferredCategories: ["internship", "not_a_category"] });
      expect(badCategory.status).toBe(400);
      expect(badCategory.body.error.message).toMatch(/unknown or inactive categories/i);

      const badOffset = await request(app).put("/api/preferences").set(user.auth).send({ reminderOffsetsDays: [7, 7] });
      expect(badOffset.status).toBe(400);
      const unsupportedOffset = await request(app).put("/api/preferences").set(user.auth).send({ reminderOffsetsDays: [4] });
      expect(unsupportedOffset.status).toBe(400);

      const badGradYear = await request(app).put("/api/preferences").set(user.auth).send({ graduationYear: "soon" });
      expect(badGradYear.status).toBe(400);

      const negativeStipend = await request(app).put("/api/preferences").set(user.auth).send({ preferredStipendMin: -5 });
      expect(negativeStipend.status).toBe(400);

      const good = await request(app)
        .put("/api/preferences")
        .set(user.auth)
        .send({
          fullName: "  Renamed User  ",
          graduationYear: "",
          preferredStipendMin: "25000",
          skills: ["  React  ", "Node.js"],
          preferredCategories: ["internship", "hackathon"],
          emailNotifications: { newMatches: false },
        });
      expect(good.status).toBe(200);
      expect(good.body.preferences.fullName).toBe("Renamed User");
      expect(good.body.user.name).toBe("Renamed User");
      expect(good.body.preferences.graduationYear).toBeNull();
      expect(good.body.preferences.preferredStipendMin).toBe(25000);
      expect(good.body.preferences.skills).toEqual(["React", "Node.js"]);
      // Partial nested patches keep the other flags intact.
      expect(good.body.preferences.emailNotifications.newMatches).toBe(false);
      expect(good.body.preferences.emailNotifications.deadlineReminders).toBe(true);
    });

    it("completes onboarding only when a full name exists", async () => {
      const noName = await registerUser({ name: "" });
      const blocked = await request(app).post("/api/preferences/complete").set(noName.auth);
      expect(blocked.status).toBe(400);

      const user = await registerUser({ name: "Onboard Me" });
      expect(user.user.isOnboarded).toBe(false);
      const completed = await request(app).post("/api/preferences/complete").set(user.auth);
      expect(completed.status).toBe(200);
      expect(completed.body.user.isOnboarded).toBe(true);
    });
  });

  describe("Opportunities API", () => {
    let account;

    beforeAll(async () => {
      account = await registerUser({ name: "Explorer" });
      await onboardUser(account);
    });

    it("requires authentication and lists only live, non-duplicate opportunities", async () => {
      expect((await request(app).get("/api/opportunities")).status).toBe(401);
      const res = await request(app).get("/api/opportunities").set(account.auth);
      expect(res.status).toBe(200);
      const titles = res.body.items.map((item) => item.title);
      expect(titles).toContain("Frontend React Intern");
      expect(titles).toContain("Remote Backend Engineer");
      expect(titles).toContain("Smart India Hackathon");
      expect(titles).toContain("Merit Scholarship for Women in Tech");
      expect(titles).toContain("Rolling Part-time Designer");
      expect(titles).not.toContain("Expired Data Analyst Role");
      expect(titles).not.toContain("Removed Role");
      expect(titles).not.toContain("Archived Role");
      expect(titles).not.toContain("Possible Duplicate Role");
      expect(res.body.pagination.total).toBe(5);
      expect(res.body.items[0].match).toBeTruthy();
      expect(res.body.items[0].match.eligibilityNote).toMatch(/does not guarantee eligibility/i);
    });

    it("filters by category, search text, skills, work mode, paid status, experience and deadline", async () => {
      const byCategory = await request(app).get("/api/opportunities?category=internship,scholarship").set(account.auth);
      expect(byCategory.body.items.map((item) => item.title).sort()).toEqual([
        "Frontend React Intern",
        "Merit Scholarship for Women in Tech",
      ]);

      const bySearch = await request(app).get("/api/opportunities?q=hackathon").set(account.auth);
      expect(bySearch.body.items.map((item) => item.title)).toEqual(["Smart India Hackathon"]);

      const bySkill = await request(app).get("/api/opportunities?skills=nodejs").set(account.auth);
      expect(bySkill.body.items.map((item) => item.title)).toEqual(["Remote Backend Engineer"]);

      const remote = await request(app).get("/api/opportunities?workMode=remote").set(account.auth);
      expect(remote.body.items.map((item) => item.title).sort()).toEqual(["Remote Backend Engineer", "Smart India Hackathon"]);

      const hybrid = await request(app).get("/api/opportunities?workMode=hybrid").set(account.auth);
      expect(hybrid.body.items.map((item) => item.title)).toEqual(["Rolling Part-time Designer"]);

      const unpaid = await request(app).get("/api/opportunities?paid=unpaid").set(account.auth);
      expect(unpaid.body.items.map((item) => item.title)).toEqual(["Merit Scholarship for Women in Tech"]);

      const byExperience = await request(app).get("/api/opportunities?experienceLevel=fresher").set(account.auth);
      expect(byExperience.body.items.map((item) => item.title)).toEqual(["Remote Backend Engineer"]);

      const byLocation = await request(app).get("/api/opportunities?location=pune").set(account.auth);
      expect(byLocation.body.items.map((item) => item.title)).toEqual(["Rolling Part-time Designer"]);

      const from = new Date(Date.now() + 10 * DAY_MS).toISOString();
      const byDeadline = await request(app).get(`/api/opportunities?deadlineFrom=${encodeURIComponent(from)}`).set(account.auth);
      const deadlineTitles = byDeadline.body.items.map((item) => item.title);
      expect(deadlineTitles).not.toContain("Frontend React Intern");
      expect(deadlineTitles).toContain("Remote Backend Engineer");
      expect(deadlineTitles).not.toContain("Rolling Part-time Designer");
    });

    it("supports sorting and pagination", async () => {
      const closing = await request(app).get("/api/opportunities?sort=closing_soon&limit=48").set(account.auth);
      expect(closing.body.sort).toBe("closing_soon");
      const dated = closing.body.items.filter((item) => item.deadline);
      for (let i = 1; i < dated.length; i += 1) {
        expect(new Date(dated[i - 1].deadline).getTime()).toBeLessThanOrEqual(new Date(dated[i].deadline).getTime());
      }

      const relevance = await request(app).get("/api/opportunities?sort=relevance&limit=48").set(account.auth);
      expect(relevance.body.sort).toBe("relevance");
      const scores = relevance.body.items.map((item) => item.match.score);
      for (let i = 1; i < scores.length; i += 1) {
        expect(scores[i - 1]).toBeGreaterThanOrEqual(scores[i]);
      }

      const page1 = await request(app).get("/api/opportunities?limit=2&page=1").set(account.auth);
      const page2 = await request(app).get("/api/opportunities?limit=2&page=2").set(account.auth);
      expect(page1.body.items).toHaveLength(2);
      expect(page2.body.items).toHaveLength(2);
      expect(page1.body.pagination).toMatchObject({ page: 1, limit: 2, total: 5, pages: 3 });
      const ids1 = page1.body.items.map((item) => item.id);
      const ids2 = page2.body.items.map((item) => item.id);
      expect(ids1.some((id) => ids2.includes(id))).toBe(false);
    });

    it("returns opportunity details with match and related items, and 404 for unknown ids", async () => {
      const res = await request(app).get(`/api/opportunities/${fixtures.reactIntern._id}`).set(account.auth);
      expect(res.status).toBe(200);
      expect(res.body.opportunity.title).toBe("Frontend React Intern");
      expect(res.body.opportunity.saved).toBe(false);
      expect(res.body.opportunity.match.matchingSkills).toEqual(expect.arrayContaining(["React", "JavaScript"]));
      expect(res.body.opportunity.match.missingSkills).toEqual(["TypeScript"]);
      expect(res.body.related.every((item) => item.category === "internship")).toBe(true);

      const missing = await request(app).get("/api/opportunities/64b7f0c2f1a2b3c4d5e6f7a8").set(account.auth);
      expect(missing.status).toBe(404);

      const removed = await request(app).get(`/api/opportunities/${fixtures.removedJob._id}`).set(account.auth);
      expect(removed.status).toBe(404);
    });

    it("excludes archived and expired listings from the default view", async () => {
      const res = await request(app).get("/api/opportunities?limit=48").set(account.auth);
      const ids = res.body.items.map((item) => item.id);
      expect(ids).not.toContain(String(fixtures.expiredJob._id));
      expect(ids).not.toContain(String(fixtures.archivedJob._id));
      expect(ids).not.toContain(String(fixtures.duplicateJob._id));
      expect(ids).toContain(String(fixtures.noDeadlineJob._id));
    });
  });

  describe("Recommendations API", () => {
    it("ranks live opportunities by explainable score and filters by minScore", async () => {
      const user = await registerUser({ name: "Match Seeker" });
      await onboardUser(user, {
        skills: ["React", "JavaScript", "TypeScript", "Node.js", "MongoDB"],
        preferredCategories: ["internship", "full_time_job"],
        preferredLocation: "Bengaluru",
        remotePreference: "any",
        experienceLevel: "student",
        preferredStipendMin: 20000,
      });

      const res = await request(app).get("/api/recommendations?limit=20").set(user.auth);
      expect(res.status).toBe(200);
      expect(res.body.profileReady).toBe(true);
      const items = res.body.items;
      expect(items.length).toBeGreaterThan(0);
      expect(items.length).toBeLessThanOrEqual(5);
      const scores = items.map((item) => item.match.score);
      for (let i = 1; i < scores.length; i += 1) {
        expect(scores[i - 1]).toBeGreaterThanOrEqual(scores[i]);
      }
      // A fully matching preferred role should outrank the unpaid scholarship.
      const intern = items.find((item) => item.title === "Frontend React Intern");
      const scholarship = items.find((item) => item.title === "Merit Scholarship for Women in Tech");
      expect(intern.match.score).toBeGreaterThan(scholarship.match.score);
      expect(intern.match.matchingSkills).toEqual(expect.arrayContaining(["React", "JavaScript", "TypeScript"]));
      expect(intern.match.breakdown.skills).toBe(40);
      expect(intern.match.breakdown.category).toBe(20);
      expect(intern.match.reasons.length).toBeGreaterThan(0);
      expect(res.body.totalMatches).toBeGreaterThanOrEqual(1);

      const high = await request(app).get("/api/recommendations?minScore=75&limit=20").set(user.auth);
      expect(high.status).toBe(200);
      expect(high.body.items.every((item) => item.match.score >= 75)).toBe(true);
      expect(high.body.items.length).toBeLessThanOrEqual(items.length);
    });

    it("flags a thin profile and returns a grounded rule-based explanation", async () => {
      const thin = await registerUser({ name: "" });
      const list = await request(app).get("/api/recommendations").set(thin.auth);
      expect(list.status).toBe(200);
      expect(list.body.profileReady).toBe(false);

      const explain = await request(app)
        .post("/api/recommendations/explain")
        .set(thin.auth)
        .send({ opportunityId: String(fixtures.reactIntern._id) });
      expect(explain.status).toBe(200);
      expect(explain.body.source).toBe("rules");
      expect(explain.body.score).toBeGreaterThanOrEqual(0);
      expect(explain.body.score).toBeLessThanOrEqual(100);
      expect(explain.body.eligibilityNote).toMatch(/does not guarantee eligibility/i);
      expect(Array.isArray(explain.body.reasons)).toBe(true);

      const missing = await request(app)
        .post("/api/recommendations/explain")
        .set(thin.auth)
        .send({ opportunityId: "64b7f0c2f1a2b3c4d5e6f7a8" });
      expect(missing.status).toBe(404);
    });

    it("never exposes removed opportunities in recommendations", async () => {
      const user = await registerUser({ name: "Removed Check" });
      await onboardUser(user);
      const res = await request(app).get("/api/recommendations?limit=36").set(user.auth);
      expect(res.body.items.map((item) => item.title)).not.toContain("Removed Role");
    });
  });
});
