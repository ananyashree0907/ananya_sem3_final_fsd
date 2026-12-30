import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AdminLog } from "../models/AdminLog.js";
import { Notification } from "../models/Notification.js";
import { Opportunity } from "../models/Opportunity.js";
import { Reminder } from "../models/Reminder.js";
import { Source } from "../models/Source.js";
import { User } from "../models/User.js";
import {
  app,
  bearer,
  closeDatabase,
  createAdmin,
  createOpportunity,
  createSource,
  DAY_MS,
  onboardUser,
  registerUser,
  request,
  resetDatabase,
} from "./helpers.js";

describe("Admin API", () => {
  let admin;
  let regularUser;
  let source;
  let opportunity;

  beforeAll(async () => {
    await resetDatabase();
    admin = await createAdmin();
    regularUser = await registerUser({ name: "Regular Member" });
    await onboardUser(regularUser, {
      fullName: "Regular Member",
      skills: ["React", "JavaScript", "Node.js"],
      preferredCategories: ["internship"],
    });
    source = await createSource({ name: "Admin Test Source" });
    opportunity = await createOpportunity(source, {
      title: "Admin Curated Internship",
      organization: "Admin Co",
      category: "internship",
      requiredSkills: ["React", "JavaScript"],
      deadline: new Date(Date.now() + 9 * DAY_MS),
    });
  });

  afterAll(async () => {
    await closeDatabase();
  });

  describe("Access control", () => {
    const endpoints = [
      ["get", "/api/admin/stats"],
      ["get", "/api/admin/users"],
      ["get", "/api/admin/sources"],
      ["get", "/api/admin/opportunities"],
      ["get", "/api/admin/categories"],
      ["get", "/api/admin/email-logs"],
      ["get", "/api/admin/logs"],
      ["get", "/api/admin/discovery-logs"],
      ["post", "/api/admin/discovery/run"],
    ];

    it("requires authentication", async () => {
      for (const [method, url] of endpoints) {
        const res = await request(app)[method](url);
        expect(res.status, `${method.toUpperCase()} ${url}`).toBe(401);
      }
    });

    it("forbids regular users from every admin endpoint", async () => {
      for (const [method, url] of endpoints) {
        const res = await request(app)[method](url).set(regularUser.auth);
        expect(res.status, `${method.toUpperCase()} ${url}`).toBe(403);
      }
      const patch = await request(app).patch(`/api/admin/users/${admin.user.id}`).set(regularUser.auth).send({ isActive: false });
      expect(patch.status).toBe(403);
      const createCat = await request(app).post("/api/admin/categories").set(regularUser.auth).send({ key: "test_cat", name: "Test" });
      expect(createCat.status).toBe(403);
    });

    it("allows admins with the onboarding-independent admin role", async () => {
      const res = await request(app).get("/api/admin/stats").set(admin.auth);
      expect(res.status).toBe(200);
      expect(res.body.users.total).toBeGreaterThanOrEqual(2);
      expect(res.body.users.active).toBeGreaterThanOrEqual(2);
      expect(res.body.opportunities.total).toBeGreaterThanOrEqual(1);
      expect(res.body.opportunities.active).toBeGreaterThanOrEqual(1);
      expect(Array.isArray(res.body.sources.items)).toBe(true);
      expect(res.body.sources.total).toBeGreaterThanOrEqual(1);
      expect(Array.isArray(res.body.newOpportunitiesPerDay)).toBe(true);
      expect(Array.isArray(res.body.categoryBreakdown)).toBe(true);
      expect(res.body.emails).toHaveProperty("sent");
      expect(res.body.emails).toHaveProperty("skipped");
      expect(typeof res.body.saved).toBe("number");
      expect(typeof res.body.applications).toBe("number");
    });
  });

  describe("User management", () => {
    it("lists, searches and filters users with pagination", async () => {
      const all = await request(app).get("/api/admin/users?limit=50").set(admin.auth);
      expect(all.status).toBe(200);
      expect(all.body.items.map((u) => u.email)).toEqual(expect.arrayContaining([admin.email, regularUser.email]));
      expect(all.body.items.every((u) => u.passwordHash === undefined)).toBe(true);

      const search = await request(app).get(`/api/admin/users?q=${encodeURIComponent(regularUser.email)}`).set(admin.auth);
      expect(search.body.items).toHaveLength(1);
      expect(search.body.items[0].email).toBe(regularUser.email);

      const admins = await request(app).get("/api/admin/users?role=admin").set(admin.auth);
      expect(admins.body.items.every((u) => u.role === "admin")).toBe(true);
      expect(admins.body.items.map((u) => u.id)).toContain(admin.user.id);

      const byName = await request(app).get("/api/admin/users?q=Regular").set(admin.auth);
      expect(byName.body.items.map((u) => u.email)).toContain(regularUser.email);
    });

    it("prevents an admin from deactivating or demoting their own account", async () => {
      const selfDemote = await request(app).patch(`/api/admin/users/${admin.user.id}`).set(admin.auth).send({ role: "user" });
      expect(selfDemote.status).toBe(400);
      expect(selfDemote.body.error.message).toMatch(/own admin account/i);

      const selfDeactivate = await request(app).patch(`/api/admin/users/${admin.user.id}`).set(admin.auth).send({ isActive: false });
      expect(selfDeactivate.status).toBe(400);
    });

    it("promotes, demotes and deactivates users while invalidating sessions", async () => {
      const target = await registerUser({ name: "Promote Me" });
      await onboardUser(target);

      expect((await request(app).get("/api/admin/users").set(target.auth)).status).toBe(403);

      const promoted = await request(app).patch(`/api/admin/users/${target.user.id}`).set(admin.auth).send({ role: "admin" });
      expect(promoted.status).toBe(200);
      expect(promoted.body.user.role).toBe("admin");
      // Admin access is checked against the current database role, so the promotion applies immediately.
      expect((await request(app).get("/api/admin/stats").set(target.auth)).status).toBe(200);
      const relogin = await request(app).post("/api/auth/login").send({ email: target.email, password: target.password });
      const adminToken = bearer(relogin.body.token);
      expect((await request(app).get("/api/admin/stats").set(adminToken)).status).toBe(200);

      // Demoting removes admin access for existing sessions.
      const demoted = await request(app).patch(`/api/admin/users/${target.user.id}`).set(admin.auth).send({ role: "user" });
      expect(demoted.status).toBe(200);
      expect(demoted.body.user.role).toBe("user");
      expect((await request(app).get("/api/admin/stats").set(adminToken)).status).toBe(403);
      expect((await request(app).get("/api/admin/stats").set(target.auth)).status).toBe(403);
      // The regular account is still active and can use the app.
      expect((await request(app).get("/api/auth/me").set(target.auth)).status).toBe(200);

      // Deactivating a user revokes their session and records an account notification.
      const deactivated = await request(app).patch(`/api/admin/users/${target.user.id}`).set(admin.auth).send({ isActive: false });
      expect(deactivated.status).toBe(200);
      expect(deactivated.body.user.isActive).toBe(false);
      expect((await request(app).get("/api/auth/me").set(target.auth)).status).toBe(401);
      expect(await Notification.countDocuments({ userId: target.user.id, type: "account", title: /deactivated/i })).toBe(1);
      expect(await Notification.countDocuments({ userId: target.user.id, dedupeKey: /^account_deactivated:/ })).toBe(1);
      const login = await request(app).post("/api/auth/login").send({ email: target.email, password: target.password });
      expect(login.status).toBe(403);

      // Re-activating lets them log in again.
      const reactivated = await request(app).patch(`/api/admin/users/${target.user.id}`).set(admin.auth).send({ isActive: true });
      expect(reactivated.status).toBe(200);
      expect((await request(app).post("/api/auth/login").send({ email: target.email, password: target.password })).status).toBe(200);

      const missing = await request(app).patch("/api/admin/users/64b7f0c2f1a2b3c4d5e6f7a8").set(admin.auth).send({ role: "user" });
      expect(missing.status).toBe(404);
      const badBody = await request(app).patch(`/api/admin/users/${target.user.id}`).set(admin.auth).send({ role: "superuser" });
      expect(badBody.status).toBe(400);
    });
  });

  describe("Source management & discovery runs", () => {
    it("validates, creates, updates and deletes sources", async () => {
      const list = await request(app).get("/api/admin/sources").set(admin.auth);
      expect(list.status).toBe(200);
      expect(list.body.items.map((s) => s.name)).toContain("Admin Test Source");

      const badJson = await request(app)
        .post("/api/admin/sources")
        .set(admin.auth)
        .send({ name: "Bad JSON", type: "json", adapter: "generic", url: "https://example.com/feed.json" });
      expect(badJson.status).toBe(400);
      expect(badJson.body.error.message).toMatch(/adapter/i);

      const badUrl = await request(app)
        .post("/api/admin/sources")
        .set(admin.auth)
        .send({ name: "Bad URL", type: "rss", url: "ftp://example.com/feed.xml" });
      expect(badUrl.status).toBe(400);

      const badHint = await request(app)
        .post("/api/admin/sources")
        .set(admin.auth)
        .send({ name: "Bad Hint", type: "rss", url: "https://example.com/feed.xml", categoryHint: "not_a_cat" });
      expect(badHint.status).toBe(400);

      const seedAttempt = await request(app)
        .post("/api/admin/sources")
        .set(admin.auth)
        .send({ name: "Seed Clone", type: "seed", url: "seed://x" });
      expect(seedAttempt.status).toBe(400);

      const created = await request(app)
        .post("/api/admin/sources")
        .set(admin.auth)
        .send({
          name: "We Work Remotely — Programming",
          type: "rss",
          url: "https://weworkremotely.com/categories/remote-programming-jobs.rss",
          categoryHint: "full_time_job",
          fetchIntervalMinutes: 120,
        });
      expect(created.status).toBe(201);
      expect(created.body.source).toMatchObject({
        name: "We Work Remotely — Programming",
        type: "rss",
        adapter: "generic",
        enabled: true,
        categoryHint: "full_time_job",
        fetchIntervalMinutes: 120,
        lastStatus: "never",
      });
      const id = created.body.source.id;

      const duplicate = await request(app)
        .post("/api/admin/sources")
        .set(admin.auth)
        .send({ name: "We Work Remotely — Programming", type: "rss", url: "https://example.com/other.rss" });
      expect(duplicate.status).toBe(409);

      const patched = await request(app)
        .patch(`/api/admin/sources/${id}`)
        .set(admin.auth)
        .send({ name: "WWR Programming", enabled: false, fetchIntervalMinutes: 30 });
      expect(patched.status).toBe(200);
      expect(patched.body.source).toMatchObject({ name: "WWR Programming", enabled: false, fetchIntervalMinutes: 30 });

      const badInterval = await request(app).patch(`/api/admin/sources/${id}`).set(admin.auth).send({ fetchIntervalMinutes: 1 });
      expect(badInterval.status).toBe(400);

      const missing = await request(app).patch("/api/admin/sources/64b7f0c2f1a2b3c4d5e6f7a8").set(admin.auth).send({ enabled: true });
      expect(missing.status).toBe(404);

      const removed = await request(app).delete(`/api/admin/sources/${id}`).set(admin.auth);
      expect(removed.status).toBe(200);
      expect(await Source.countDocuments({ _id: id })).toBe(0);
      expect((await request(app).delete(`/api/admin/sources/${id}`).set(admin.auth)).status).toBe(404);
    });

    it("protects the built-in seed source from deletion and conversion", async () => {
      const seed = await createSource({ name: "Built-in Seed", type: "seed", adapter: "seed", url: "seed://builtin" });

      const del = await request(app).delete(`/api/admin/sources/${seed._id}`).set(admin.auth);
      expect(del.status).toBe(400);
      expect(del.body.error.message).toMatch(/cannot be deleted/i);

      const convert = await request(app).patch(`/api/admin/sources/${seed._id}`).set(admin.auth).send({ type: "rss" });
      expect(convert.status).toBe(400);

      const disable = await request(app).patch(`/api/admin/sources/${seed._id}`).set(admin.auth).send({ enabled: false });
      expect(disable.status).toBe(200);
      await request(app).patch(`/api/admin/sources/${seed._id}`).set(admin.auth).send({ enabled: true });
    });

    it("runs discovery for one source and for all enabled sources, recording logs", async () => {
      const seed = await Source.findOne({ name: "Built-in Seed" });
      const runOne = await request(app).post(`/api/admin/sources/${seed._id}/run`).set(admin.auth);
      expect(runOne.status).toBe(200);
      expect(runOne.body.log).toMatchObject({ status: "success", triggeredBy: "admin" });
      expect(runOne.body.log.sourceName).toBe("Built-in Seed");
      expect(runOne.body.log.created).toBeGreaterThan(0);

      // The test-only seed source "Admin Test Source" also runs; disable it so only the curated seed runs.
      await Source.updateOne({ name: "Admin Test Source" }, { $set: { enabled: false } });

      const runAll = await request(app).post("/api/admin/discovery/run").set(admin.auth);
      expect(runAll.status).toBe(200);
      expect(Array.isArray(runAll.body.logs)).toBe(true);
      expect(runAll.body.logs.length).toBeGreaterThanOrEqual(1);
      expect(runAll.body.logs.every((log) => log.status === "success" && log.triggeredBy === "admin")).toBe(true);

      const logs = await request(app).get("/api/admin/discovery-logs?limit=50").set(admin.auth);
      expect(logs.status).toBe(200);
      expect(logs.body.pagination.total).toBeGreaterThanOrEqual(2);
      expect(logs.body.items[0].sourceName).toBeTruthy();

      const filtered = await request(app).get(`/api/admin/discovery-logs?status=failed&sourceId=${seed._id}`).set(admin.auth);
      expect(filtered.body.items).toHaveLength(0);

      const stats = await request(app).get("/api/admin/stats").set(admin.auth);
      expect(stats.body.latestDiscovery).toBeTruthy();
      expect(stats.body.opportunities.active).toBeGreaterThanOrEqual(22);
      expect(stats.body.categoryBreakdown.length).toBeGreaterThan(0);

      const missing = await request(app).post("/api/admin/sources/64b7f0c2f1a2b3c4d5e6f7a8/run").set(admin.auth);
      expect(missing.status).toBe(404);
    });
  });

  describe("Opportunity moderation", () => {
    let flaggedOpp;
    let savedOpp;

    beforeAll(async () => {
      flaggedOpp = await createOpportunity(source, {
        title: "Flagged Listing For Review",
        category: "fellowship",
        deadline: new Date(Date.now() + 8 * DAY_MS),
        verificationStatus: "flagged",
        flagReasons: ["missing_deadline"],
      });
      savedOpp = await createOpportunity(source, {
        title: "Saved Listing To Remove",
        category: "internship",
        deadline: new Date(Date.now() + 9 * DAY_MS),
      });
      const save = await request(app).post("/api/saved").set(regularUser.auth).send({ opportunityId: String(savedOpp._id) });
      expect(save.status).toBe(201);
      expect(await Reminder.countDocuments({ userId: regularUser.user.id, opportunityId: savedOpp._id, status: "pending" })).toBeGreaterThan(0);
    });

    it("lists and filters opportunities for moderation", async () => {
      const all = await request(app).get("/api/admin/opportunities?limit=50").set(admin.auth);
      expect(all.status).toBe(200);
      expect(all.body.items.map((o) => o.id)).toContain(String(flaggedOpp._id));

      const flagged = await request(app).get("/api/admin/opportunities?flagged=true&limit=50").set(admin.auth);
      expect(flagged.body.items.length).toBeGreaterThanOrEqual(1);
      expect(flagged.body.items.every((o) => o.verificationStatus === "flagged")).toBe(true);
      expect(flagged.body.items.map((o) => o.id)).toContain(String(flaggedOpp._id));

      const search = await request(app).get("/api/admin/opportunities?q=Flagged%20Listing").set(admin.auth);
      expect(search.body.items.map((o) => o.id)).toContain(String(flaggedOpp._id));

      const byCategory = await request(app).get("/api/admin/opportunities?category=fellowship&limit=50").set(admin.auth);
      expect(byCategory.body.items.every((o) => o.category === "fellowship")).toBe(true);
    });

    it("verifies, corrects category and flags opportunities", async () => {
      const patched = await request(app)
        .patch(`/api/admin/opportunities/${flaggedOpp._id}`)
        .set(admin.auth)
        .send({ verificationStatus: "verified", category: "scholarship" });
      expect(patched.status).toBe(200);
      expect(patched.body.opportunity.verificationStatus).toBe("verified");
      expect(patched.body.opportunity.flagReasons).toEqual([]);
      expect(patched.body.opportunity.category).toBe("scholarship");

      const reflag = await request(app)
        .patch(`/api/admin/opportunities/${flaggedOpp._id}`)
        .set(admin.auth)
        .send({ verificationStatus: "flagged", flagReasons: ["broken_link"] });
      expect(reflag.status).toBe(200);
      expect(reflag.body.opportunity.verificationStatus).toBe("flagged");
      expect(reflag.body.opportunity.flagReasons).toEqual(["broken_link"]);

      const clearFlags = await request(app)
        .patch(`/api/admin/opportunities/${flaggedOpp._id}`)
        .set(admin.auth)
        .send({ flagReasons: [] });
      expect(clearFlags.status).toBe(200);
      expect(clearFlags.body.opportunity.verificationStatus).toBe("unverified");

      const invalid = await request(app)
        .patch(`/api/admin/opportunities/${flaggedOpp._id}`)
        .set(admin.auth)
        .send({ status: "deleted" });
      expect(invalid.status).toBe(400);

      const missing = await request(app)
        .patch("/api/admin/opportunities/64b7f0c2f1a2b3c4d5e6f7a8")
        .set(admin.auth)
        .send({ status: "removed" });
      expect(missing.status).toBe(404);
    });

    it("removing an opportunity cancels reminders and hides it from user discovery", async () => {
      const removed = await request(app)
        .patch(`/api/admin/opportunities/${savedOpp._id}`)
        .set(admin.auth)
        .send({ status: "removed" });
      expect(removed.status).toBe(200);
      expect(removed.body.opportunity.status).toBe("removed");
      expect(await Reminder.countDocuments({ opportunityId: savedOpp._id, status: "pending" })).toBe(0);

      const list = await request(app).get("/api/opportunities?limit=48").set(regularUser.auth);
      expect(list.body.items.map((o) => o.id)).not.toContain(String(savedOpp._id));
      expect((await request(app).get(`/api/opportunities/${savedOpp._id}`).set(regularUser.auth)).status).toBe(404);

      // Restoring an already-past listing keeps it expired rather than live.
      const pastOpp = await createOpportunity(source, { title: "Past Listing Restore", deadline: new Date(Date.now() - DAY_MS) });
      const restored = await request(app)
        .patch(`/api/admin/opportunities/${pastOpp._id}`)
        .set(admin.auth)
        .send({ status: "active" });
      expect(restored.status).toBe(200);
      expect(restored.body.opportunity.status).toBe("expired");
      await Opportunity.deleteOne({ _id: pastOpp._id });
    });

    it("deleting an opportunity cleans up related saves, reminders and applications", async () => {
      const target = await createOpportunity(source, {
        title: "Listing To Delete",
        category: "internship",
        deadline: new Date(Date.now() + 6 * DAY_MS),
      });
      await request(app).post("/api/saved").set(regularUser.auth).send({ opportunityId: String(target._id) });
      const application = await request(app)
        .post("/api/applications")
        .set(regularUser.auth)
        .send({ opportunityId: String(target._id), status: "interested" });
      expect(application.status).toBe(201);

      const removed = await request(app).delete(`/api/admin/opportunities/${target._id}`).set(admin.auth);
      expect(removed.status).toBe(200);
      expect(await Opportunity.countDocuments({ _id: target._id })).toBe(0);
      expect(await Reminder.countDocuments({ opportunityId: target._id })).toBe(0);

      const apps = await request(app).get("/api/applications?limit=50").set(regularUser.auth);
      const kept = apps.body.items.find((item) => item.id === application.body.application.id);
      expect(kept).toBeTruthy();
      expect(kept.opportunityId).toBeNull();
      expect(kept.title).toBe("Listing To Delete");

      expect((await request(app).delete(`/api/admin/opportunities/${target._id}`).set(admin.auth)).status).toBe(404);
    });
  });

  describe("Category management", () => {
    let categoryId;

    it("creates and validates custom categories", async () => {
      const badKey = await request(app)
        .post("/api/admin/categories")
        .set(admin.auth)
        .send({ key: "Bad Key!", name: "Bad" });
      expect(badKey.status).toBe(400);

      const noName = await request(app).post("/api/admin/categories").set(admin.auth).send({ key: "volunteering" });
      expect(noName.status).toBe(400);

      const duplicate = await request(app)
        .post("/api/admin/categories")
        .set(admin.auth)
        .send({ key: "internship", name: "Duplicate Internships" });
      expect(duplicate.status).toBe(409);

      const created = await request(app)
        .post("/api/admin/categories")
        .set(admin.auth)
        .send({ key: "volunteering", name: "Volunteering", description: "Social impact programs", color: "#16a34a", order: 8 });
      expect(created.status).toBe(201);
      expect(created.body.category).toMatchObject({ key: "volunteering", name: "Volunteering", color: "#16a34a", isActive: true });
      categoryId = created.body.category.id;
    });

    it("updates categories and exposes only active ones to users", async () => {
      const patched = await request(app)
        .patch(`/api/admin/categories/${categoryId}`)
        .set(admin.auth)
        .send({ name: "Volunteering & Service", isActive: false });
      expect(patched.status).toBe(200);
      expect(patched.body.category).toMatchObject({ name: "Volunteering & Service", isActive: false });

      const publicList = await request(app).get("/api/categories").set(regularUser.auth);
      expect(publicList.status).toBe(200);
      expect(publicList.body.items.map((c) => c.key)).not.toContain("volunteering");
      expect(publicList.body.items.map((c) => c.key)).toContain("internship");

      const adminList = await request(app).get("/api/admin/categories").set(admin.auth);
      expect(adminList.body.items.map((c) => c.key)).toContain("volunteering");

      const inactivePref = await request(app)
        .put("/api/preferences")
        .set(regularUser.auth)
        .send({ preferredCategories: ["volunteering"] });
      expect(inactivePref.status).toBe(400);

      const missing = await request(app)
        .patch("/api/admin/categories/64b7f0c2f1a2b3c4d5e6f7a8")
        .set(admin.auth)
        .send({ name: "Ghost" });
      expect(missing.status).toBe(404);
    });

    it("refuses to delete categories still in use, and deletes unused ones", async () => {
      const categories = await request(app).get("/api/admin/categories").set(admin.auth);
      const internship = categories.body.items.find((c) => c.key === "internship");
      const inUse = await request(app).delete(`/api/admin/categories/${internship.id}`).set(admin.auth);
      expect(inUse.status).toBe(409);
      expect(inUse.body.error.message).toMatch(/use it/i);

      const removed = await request(app).delete(`/api/admin/categories/${categoryId}`).set(admin.auth);
      expect(removed.status).toBe(200);
      expect((await request(app).delete(`/api/admin/categories/${categoryId}`).set(admin.auth)).status).toBe(404);
    });
  });

  describe("Email logs & audit trail", () => {
    it("lists email logs with status filtering", async () => {
      await request(app).post("/api/auth/forgot-password").send({ email: regularUser.email });
      const logs = await request(app).get("/api/admin/email-logs?status=skipped&limit=50").set(admin.auth);
      expect(logs.status).toBe(200);
      expect(logs.body.items.length).toBeGreaterThanOrEqual(1);
      expect(logs.body.items.every((log) => log.status === "skipped")).toBe(true);
      expect(logs.body.items.some((log) => log.to === regularUser.email && log.template === "password_reset")).toBe(true);
      expect(logs.body.items[0].html).toBeUndefined();
    });

    it("records admin actions in the audit log with actor details", async () => {
      const logs = await request(app).get("/api/admin/logs?limit=50").set(admin.auth);
      expect(logs.status).toBe(200);
      expect(logs.body.pagination.total).toBeGreaterThanOrEqual(5);
      const actions = logs.body.items.map((log) => log.action);
      expect(actions).toEqual(
        expect.arrayContaining(["user.update", "source.create", "source.update", "source.delete", "category.create", "opportunity.update"])
      );
      const entry = logs.body.items.find((log) => log.action === "source.create");
      expect(entry.admin).toMatchObject({ id: admin.user.id, email: admin.email });
      expect(entriesHaveNoSensitiveData(logs.body.items)).toBe(true);
      expect(await AdminLog.countDocuments({})).toBeGreaterThanOrEqual(logs.body.pagination.total);

      // Admin audit log list is paginated.
      const page1 = await request(app).get("/api/admin/logs?limit=2&page=1").set(admin.auth);
      expect(page1.body.items).toHaveLength(2);
      expect(page1.body.pagination).toMatchObject({ page: 1, limit: 2 });
    });
  });
});

function entriesHaveNoSensitiveData(items) {
  return items.every((item) => {
    const serialized = JSON.stringify(item.details || {});
    return !serialized.includes("passwordHash") && !serialized.includes("resetPasswordToken") && !serialized.includes("Str0ngPass");
  });
}
