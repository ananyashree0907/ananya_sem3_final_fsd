import mongoose from "mongoose";
import request from "supertest";
import bcrypt from "bcryptjs";
import { createApp } from "../app.js";
import { connectDb, disconnectDb } from "../config/db.js";
import { Opportunity } from "../models/Opportunity.js";
import { Source } from "../models/Source.js";
import { User } from "../models/User.js";
import { ensureDefaultCategories } from "../services/categoryService.js";

export const app = createApp();

export const DAY_MS = 24 * 60 * 60 * 1000;

let sequence = 0;

export function uniqueEmail(prefix = "user") {
  sequence += 1;
  return `${prefix}.${Date.now()}.${sequence}@test.opportrack.dev`;
}

/** Drop and rebuild the test database with default categories. */
export async function resetDatabase() {
  await connectDb();
  await mongoose.connection.dropDatabase();
  await mongoose.connection.syncIndexes();
  await ensureDefaultCategories();
}

export async function closeDatabase() {
  await disconnectDb();
}

export function bearer(token) {
  return { Authorization: `Bearer ${token}` };
}

export async function registerUser(overrides = {}) {
  const email = overrides.email || uniqueEmail(overrides.prefix);
  const password = overrides.password || "Str0ngPass!23";
  const name = overrides.name ?? "Test User";
  const res = await request(app).post("/api/auth/register").send({ name, email, password });
  if (res.status !== 201) {
    throw new Error(`registerUser failed (${res.status}): ${JSON.stringify(res.body)}`);
  }
  return {
    token: res.body.token,
    user: res.body.user,
    preferences: res.body.preferences,
    email,
    password,
    auth: bearer(res.body.token),
  };
}

/** Promote a registered user to admin directly in the database. */
export async function promoteToAdmin(account) {
  await User.updateOne({ _id: account.user.id }, { $set: { role: "admin" } });
  account.user.role = "admin";
  return account;
}

/** Complete onboarding for a freshly registered account with a rich profile. */
export async function onboardUser(account, preferences = {}) {
  const payload = {
    fullName: preferences.fullName ?? "Test User",
    qualification: "B.Tech / B.E.",
    college: "Test Institute of Technology",
    graduationYear: 2027,
    skills: ["React", "JavaScript", "Node.js", "MongoDB"],
    preferredCategories: ["internship", "hackathon"],
    preferredLocation: "Bengaluru",
    remotePreference: "any",
    experienceLevel: "student",
    preferredStipendMin: 0,
    ...preferences,
  };
  const put = await request(app).put("/api/preferences").set(account.auth).send(payload);
  if (put.status !== 200) {
    throw new Error(`onboardUser preferences failed (${put.status}): ${JSON.stringify(put.body)}`);
  }
  const done = await request(app).post("/api/preferences/complete").set(account.auth);
  if (done.status !== 200) {
    throw new Error(`onboardUser complete failed (${done.status}): ${JSON.stringify(done.body)}`);
  }
  account.user = done.body.user;
  account.preferences = done.body.preferences;
  return account;
}

export async function createSource(overrides = {}) {
  const name = overrides.name || `Test Source ${Date.now()}-${++sequence}`;
  return Source.create({
    name,
    type: "seed",
    adapter: "seed",
    url: "seed://builtin",
    enabled: true,
    fetchIntervalMinutes: 60,
    ...overrides,
  });
}

/** Insert a live opportunity directly, with sensible defaults. */
export async function createOpportunity(source, overrides = {}) {
  const now = new Date();
  const index = ++sequence;
  const deadline = overrides.deadline !== undefined ? overrides.deadline : new Date(now.getTime() + 10 * DAY_MS);
  return Opportunity.create({
    title: overrides.title || `Software Engineering Intern ${index}`,
    organization: overrides.organization ?? "Acme Corp",
    category: overrides.category || "internship",
    description: overrides.description || "Work on real products with our engineering team. Apply by the deadline.",
    eligibility: overrides.eligibility || "",
    requiredSkills: overrides.requiredSkills || ["React", "JavaScript"],
    location: overrides.location || "Bengaluru, India",
    isRemote: overrides.isRemote ?? false,
    workMode: overrides.workMode || "onsite",
    compensationType: overrides.compensationType || "stipend",
    compensationText: overrides.compensationText || "₹30,000 / month",
    compensationAmount: overrides.compensationAmount ?? 30000,
    isPaid: overrides.isPaid ?? true,
    experienceLevel: overrides.experienceLevel || "student",
    applicationOpensAt: overrides.applicationOpensAt ?? null,
    deadline,
    applyUrl: overrides.applyUrl || `https://example.com/apply/${index}`,
    canonicalUrl: overrides.canonicalUrl || `https://example.com/apply/${index}`,
    source: source._id,
    sourceName: source.name,
    sourceType: source.type,
    dedupeKey: overrides.dedupeKey || `test-dedupe-${Date.now()}-${index}`,
    duplicateGroupKey: overrides.duplicateGroupKey || `test-group-${Date.now()}-${index}`,
    status: overrides.status || "active",
    verificationStatus: overrides.verificationStatus || "verified",
    flagReasons: overrides.flagReasons || [],
    discoveredAt: overrides.discoveredAt || now,
    ...(overrides.extra || {}),
  });
}

/** Create an admin account through the API and promote it. */
export async function createAdmin() {
  const account = await registerUser({ name: "Admin User", prefix: "admin" });
  await promoteToAdmin(account);
  await onboardUser(account, { fullName: "Admin User" });
  return account;
}

/** Create a pre-hashed user directly (useful when avoiding the register flow). */
export async function createUserDirect({ email, password = "Str0ngPass!23", role = "user", isOnboarded = true, name = "Direct User" }) {
  const passwordHash = await bcrypt.hash(password, 4);
  const user = await User.create({ name, email: email || uniqueEmail("direct"), passwordHash, authProvider: "local", role, isOnboarded, isActive: true });
  return { user, password, email: user.email };
}

export { mongoose, request };
