import bcrypt from "bcryptjs";
import config from "../config/env.js";
import { connectDb, disconnectDb } from "../config/db.js";
import { Application } from "../models/Application.js";
import { Opportunity } from "../models/Opportunity.js";
import { SavedOpportunity } from "../models/SavedOpportunity.js";
import { Source } from "../models/Source.js";
import { User } from "../models/User.js";
import { UserPreferences } from "../models/UserPreferences.js";
import { ensureDefaultCategories } from "../services/categoryService.js";
import { runDiscoveryAll } from "../services/discoveryService.js";
import { createNotification } from "../services/notificationService.js";
import { getPreferences } from "../services/recommendationService.js";
import { scheduleDeadlineReminders, syncApplicationReminders } from "../services/reminderService.js";
import logger from "../utils/logger.js";

const DAY_MS = 24 * 60 * 60 * 1000;

const DEFAULT_SOURCES = [
  {
    name: "Remotive — Remote Jobs",
    type: "json",
    adapter: "remotive",
    url: "https://remotive.com/api/remote-jobs",
    categoryHint: "",
    enabled: true,
    fetchIntervalMinutes: 360,
    config: {},
  },
  {
    name: "Arbeitnow Job Board",
    type: "json",
    adapter: "arbeitnow",
    url: "https://www.arbeitnow.com/api/job-board-api",
    categoryHint: "",
    enabled: true,
    fetchIntervalMinutes: 720,
    config: {},
  },
  {
    name: "Remote OK",
    type: "json",
    adapter: "remoteok",
    url: "https://remoteok.com/api",
    categoryHint: "",
    enabled: true,
    fetchIntervalMinutes: 720,
    config: {},
  },
  {
    name: "We Work Remotely — Programming Jobs",
    type: "rss",
    adapter: "generic",
    url: "https://weworkremotely.com/categories/remote-programming-jobs.rss",
    categoryHint: "full_time_job",
    enabled: true,
    fetchIntervalMinutes: 360,
    config: {},
  },
];

async function upsertUser({ name, email, password, role, isOnboarded }) {
  let user = await User.findOne({ email });
  if (!user) {
    user = await User.create({
      name,
      email,
      passwordHash: await bcrypt.hash(password, 10),
      authProvider: "local",
      role,
      isOnboarded,
      isActive: true,
      lastLoginAt: new Date(),
    });
    return { user, created: true };
  }
  if (role === "admin" && user.role !== "admin") {
    user.role = "admin";
    await user.save();
  }
  return { user, created: false };
}

async function main() {
  const withFeeds = process.argv.includes("--feeds");
  await connectDb();
  await ensureDefaultCategories();
  logger.info("Connected to MongoDB. Seeding OpporTrack…");

  // 1) Seed source + optional public feed/API sources.
  const seedSource = await Source.findOneAndUpdate(
    { type: "seed" },
    {
      $setOnInsert: {
        name: "OpporTrack Seed Collection",
        type: "seed",
        adapter: "seed",
        url: "seed://builtin",
        categoryHint: "",
        enabled: true,
        fetchIntervalMinutes: 1440,
        config: {},
      },
    },
    { upsert: true, new: true }
  );
  let sourcesAdded = 0;
  for (const source of DEFAULT_SOURCES) {
    const exists = await Source.findOne({ name: source.name }).select("_id").lean();
    if (!exists) {
      await Source.create(source);
      sourcesAdded += 1;
    }
  }
  logger.info(`Sources ready (${sourcesAdded} new public feed/API sources).`);

  // 2) Run discovery for the built-in seed collection (fast, offline-friendly).
  const logs = await runDiscoveryAll({ triggeredBy: "seed", sourceId: seedSource._id, notify: true });
  const seedLog = logs[0];
  logger.info(
    `Seed discovery: created=${seedLog?.created || 0} updated=${seedLog?.updated || 0} skipped=${seedLog?.skipped || 0} expired=${seedLog?.expired || 0} flagged=${seedLog?.flagged || 0}`
  );

  if (withFeeds) {
    const publicSources = await Source.find({ type: { $in: ["rss", "json"] }, enabled: true });
    for (const source of publicSources) {
      const feedLogs = await runDiscoveryAll({ triggeredBy: "seed", sourceId: source._id, notify: true });
      const log = feedLogs[0];
      logger.info(`Feed "${source.name}": ${log?.status} — created=${log?.created || 0} (${log?.errors?.[0] || "ok"})`);
    }
  }

  // 3) Admin account.
  const { user: admin, created: adminCreated } = await upsertUser({
    name: "Admin",
    email: config.adminEmail,
    password: config.adminPassword,
    role: "admin",
    isOnboarded: true,
  });
  await UserPreferences.findOneAndUpdate(
    { userId: admin._id },
    { $setOnInsert: { userId: admin._id, fullName: "Admin", preferredCategories: [], skills: [] } },
    { upsert: true }
  );

  // 4) Demo user with saved items + a tracked application.
  let demoSummary = null;
  if (config.seedDemoUser) {
    const demoEmail = "demo@opportrack.dev";
    const demoPassword = "Demo@12345";
    const { user: demo, created: demoCreated } = await upsertUser({
      name: "Demo Student",
      email: demoEmail,
      password: demoPassword,
      role: "user",
      isOnboarded: true,
    });
    const demoPrefs = await UserPreferences.findOneAndUpdate(
      { userId: demo._id },
      {
        $set: {
          fullName: "Demo Student",
          qualification: "B.Tech Computer Science",
          college: "Demo Institute of Technology",
          graduationYear: 2027,
          skills: ["React", "JavaScript", "Node.js", "Python", "MongoDB", "Tailwind CSS", "Git"],
          preferredCategories: ["internship", "hackathon", "full_time_job"],
          preferredLocation: "Bengaluru",
          remotePreference: "any",
          experienceLevel: "student",
          preferredStipendMin: 25000,
          remindersEnabled: true,
          reminderOffsetsDays: [7, 3, 1, 0],
        },
        $setOnInsert: { userId: demo._id },
      },
      { upsert: true, new: true }
    );

    await createNotification({
      userId: demo._id,
      type: "account",
      title: "Welcome to OpporTrack!",
      message: "Your demo account is ready with sample saved opportunities, a tracked application and reminders.",
      link: "/dashboard",
      inApp: true,
      email: false,
      dedupeKey: `welcome:${demo._id}`,
    });

    const now = new Date();
    const picks = await Opportunity.find({
      status: "active",
      $or: [
        { title: /Frontend Developer Intern/ },
        { title: /Smart India Hackathon/ },
        { title: /LeetCode Weekly/ },
        { title: /Google Summer of Code/ },
      ],
    });
    const savedTitles = [];
    for (const opportunity of picks) {
      const exists = await SavedOpportunity.findOne({ userId: demo._id, opportunityId: opportunity._id });
      if (exists) continue;
      await SavedOpportunity.create({ userId: demo._id, opportunityId: opportunity._id, folder: "Top picks", tags: ["demo"] });
      await scheduleDeadlineReminders({ userId: demo._id, prefs: demoPrefs, opportunity, now });
      savedTitles.push(opportunity.title);
    }

    const existingApp = await Application.findOne({ userId: demo._id, title: /Graduate Software Engineer/ });
    if (!existingApp) {
      const gradOpp = await Opportunity.findOne({ status: "active", title: /Graduate Software Engineer/ });
      if (gradOpp) {
        const app = await Application.create({
          userId: demo._id,
          opportunityId: gradOpp._id,
          title: gradOpp.title,
          organization: gradOpp.organization,
          category: gradOpp.category,
          jobUrl: gradOpp.applyUrl,
          location: gradOpp.location,
          status: "interview",
          applicationDate: new Date(now.getTime() - 2 * DAY_MS),
          deadline: gradOpp.deadline,
          interviewDate: new Date(now.getTime() + 3 * DAY_MS),
          followUpDate: new Date(now.getTime() + 5 * DAY_MS),
          notes: "Referred by senior. Revise graphs and system design basics before the interview.",
          statusHistory: [
            { status: "saved", at: new Date(now.getTime() - 2 * DAY_MS), note: "Saved during demo seeding" },
            { status: "applied", at: new Date(now.getTime() - 1 * DAY_MS), note: "Application submitted on careers portal" },
            { status: "interview", at: now, note: "Interview scheduled" },
          ],
        });
        const prefs = await getPreferences(demo._id);
        await syncApplicationReminders(app, prefs, now);
        demoSummary = { savedTitles, application: app.title };
      }
    }
    logger.info(
      `Demo user ready (${demoCreated ? "created" : "existing"}): ${demoEmail} / ${demoPassword}${savedTitles.length ? ` — newly saved: ${savedTitles.length}` : ""}`
    );
  }

  const opportunityCount = await Opportunity.countDocuments({});
  const savedCount = await SavedOpportunity.countDocuments({});
  const appCount = await Application.countDocuments({});

  console.log("\n────────────────────────────────────────────────────────────");
  console.log("  OpporTrack seed complete");
  console.log("────────────────────────────────────────────────────────────");
  console.log(`  Opportunities in database : ${opportunityCount}`);
  console.log(`  Saved entries             : ${savedCount}`);
  console.log(`  Tracked applications      : ${appCount}`);
  console.log(`  Admin login               : ${config.adminEmail} / ${config.adminPassword}${adminCreated ? " (created)" : " (existing)"}`);
  if (config.seedDemoUser) {
    console.log("  Demo user login           : demo@opportrack.dev / Demo@12345");
  }
  console.log("  Public sources added      : " + DEFAULT_SOURCES.length + " (run with --feeds or 'Run discovery' in admin to fetch them)");
  console.log("────────────────────────────────────────────────────────────\n");
}

main()
  .then(async () => {
    await disconnectDb();
    process.exit(0);
  })
  .catch(async (error) => {
    logger.error("Seed failed:", error);
    try {
      await disconnectDb();
    } catch {
      // ignore
    }
    process.exit(1);
  });
