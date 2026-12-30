import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const SERVER_ROOT = path.resolve(__dirname, "..", "..");
export const REPO_ROOT = path.resolve(SERVER_ROOT, "..");

// Load root .env first, then server/.env (server/.env wins if both exist).
dotenv.config({ path: path.join(REPO_ROOT, ".env") });
dotenv.config({ path: path.join(SERVER_ROOT, ".env"), override: true });

function bool(value, fallback = false) {
  if (value === undefined || value === null || value === "") return fallback;
  return ["1", "true", "yes", "on"].includes(String(value).trim().toLowerCase());
}

function int(value, fallback) {
  const parsed = Number.parseInt(String(value ?? ""), 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

const nodeEnv = process.env.NODE_ENV || "development";
const isProd = nodeEnv === "production";

export const config = {
  env: nodeEnv,
  isProd,
  isTest: nodeEnv === "test",
  port: int(process.env.PORT, 5000),
  clientUrl: (process.env.CLIENT_URL || "http://localhost:5173").replace(/\/$/, ""),
  clientUrls: (process.env.CLIENT_URL || "http://localhost:5173")
    .split(",")
    .map((s) => s.trim().replace(/\/$/, ""))
    .filter(Boolean),
  mongoUri: process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/opportrack",
  jwtSecret: process.env.JWT_SECRET || "dev-only-insecure-secret-change-me",
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "7d",
  adminEmail: (process.env.ADMIN_EMAIL || "admin@opportrack.dev").toLowerCase(),
  adminPassword: process.env.ADMIN_PASSWORD || "Admin@12345",
  seedDemoUser: bool(process.env.SEED_DEMO_USER, true),
  resendApiKey: process.env.RESEND_API_KEY || "",
  emailFrom: process.env.EMAIL_FROM || "OpporTrack <onboarding@resend.dev>",
  llmEnabled: bool(process.env.LLM_ENABLED, false),
  geminiApiKey: process.env.GEMINI_API_KEY || "",
  geminiModel: process.env.GEMINI_MODEL || "gemini-2.5-flash",
  firebaseProjectId: process.env.FIREBASE_PROJECT_ID || "",
  firebaseServiceAccountJson: process.env.FIREBASE_SERVICE_ACCOUNT_JSON || "",
  discoveryCron: process.env.DISCOVERY_CRON || "*/30 * * * *",
  reminderCron: process.env.REMINDER_CRON || "* * * * *",
  linkValidationEnabled: bool(process.env.LINK_VALIDATION_ENABLED, false),
  runDiscoveryOnStart: bool(process.env.RUN_DISCOVERY_ON_START, false),
  logLevel: process.env.LOG_LEVEL || "info",
};

if (isProd && !process.env.JWT_SECRET) {
  // Fail fast rather than shipping a known default secret.
  throw new Error("JWT_SECRET must be set in production.");
}
if (isProd && (!process.env.MONGODB_URI || !/^mongodb(\+srv)?:\/\//.test(process.env.MONGODB_URI))) {
  throw new Error("MONGODB_URI must be set to a valid MongoDB connection string in production.");
}

export default config;
