import { z } from "zod";
import {
  ALLOWED_REMINDER_OFFSETS,
  APPLICATION_STATUSES,
  EXPERIENCE_LEVELS,
  REMOTE_PREFERENCES,
  OPPORTUNITY_STATUSES,
  VERIFICATION_STATUSES,
  CATEGORY_KEYS,
} from "../constants.js";

export const objectIdSchema = z.string().regex(/^[a-f\d]{24}$/i, "Invalid identifier.");
const text = (max, label = "Value") => z.string().trim().max(max, `${label} is too long.`);

const emailSchema = z.string().trim().toLowerCase().email("Enter a valid email address.").max(254);
const passwordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters.")
  .max(128, "Password is too long.");

const nullableDate = (label) =>
  z.preprocess((value) => {
    if (value === undefined) return undefined;
    if (value === null || value === "") return null;
    const date = value instanceof Date ? value : new Date(value);
    return Number.isNaN(date.getTime()) ? value : date;
  }, z.date({ invalid_type_error: `${label} must be a valid date.` }).nullable().optional());

const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Color must be a hex value like #4f46e5.");

// ── Auth ────────────────────────────────────────────────────────────────────

export const registerSchema = z.object({
  name: text(100, "Name").optional().default(""),
  email: emailSchema,
  password: passwordSchema,
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Password is required.").max(128),
});

export const googleAuthSchema = z.object({
  idToken: z.string().min(10, "Google ID token is required."),
});

export const forgotPasswordSchema = z.object({ email: emailSchema });

export const resetPasswordSchema = z.object({
  token: z.string().min(10, "Reset token is required."),
  password: passwordSchema,
});

// ── Preferences ─────────────────────────────────────────────────────────────

const channelFlags = (fields) => z.object(Object.fromEntries(fields.map((field) => [field, z.boolean().optional()]))).partial();

export const preferencesUpdateSchema = z.object({
  fullName: text(100, "Full name").optional(),
  qualification: text(120, "Qualification").optional(),
  college: text(160, "College").optional(),
  graduationYear: z.preprocess(
    (value) => (value === "" || value === null ? null : value === undefined ? undefined : Number(value)),
    z.number().int("Graduation year must be a whole number.").min(1950).max(2100).nullable().optional()
  ),
  skills: z.array(text(50, "Skill").min(1, "Skill cannot be empty.")).max(60, "Too many skills.").optional(),
  preferredCategories: z.array(text(50, "Category")).max(30, "Too many categories.").optional(),
  preferredLocation: text(100, "Preferred location").optional(),
  remotePreference: z.enum(REMOTE_PREFERENCES).optional(),
  experienceLevel: z.enum(EXPERIENCE_LEVELS).optional(),
  preferredStipendMin: z.preprocess(
    (value) => (value === "" || value === undefined ? value : Number(value)),
    z.number().min(0, "Minimum cannot be negative.").max(1_000_000_000).optional()
  ),
  remindersEnabled: z.boolean().optional(),
  reminderOffsetsDays: z
    .array(z.number().int().refine((value) => ALLOWED_REMINDER_OFFSETS.includes(value), "Unsupported reminder offset."))
    .max(ALLOWED_REMINDER_OFFSETS.length)
    .refine((values) => new Set(values).size === values.length, "Reminder offsets must be unique.")
    .optional(),
  timezone: text(60, "Timezone").optional(),
  emailNotifications: channelFlags(["deadlineReminders", "newMatches", "applicationFollowUps", "account"]).optional(),
  inAppNotifications: channelFlags(["deadlineReminders", "newMatches", "applicationFollowUps"]).optional(),
});

// ── Applications ────────────────────────────────────────────────────────────

export const applicationCreateSchema = z.object({
  opportunityId: objectIdSchema.nullable().optional(),
  title: text(240, "Title").optional(),
  organization: text(160, "Organization").optional().default(""),
  category: text(50, "Category").optional().default(""),
  jobUrl: z.union([z.literal(""), z.string().trim().url("Job URL must be a valid URL.").max(1000)]).optional().default(""),
  location: text(160, "Location").optional().default(""),
  status: z.enum(APPLICATION_STATUSES).optional(),
  applicationDate: nullableDate("Application date"),
  deadline: nullableDate("Deadline"),
  interviewDate: nullableDate("Interview date"),
  followUpDate: nullableDate("Follow-up date"),
  notes: text(5000, "Notes").optional().default(""),
  statusNote: text(500, "Status note").optional(),
});

export const applicationUpdateSchema = z.object({
  title: text(240, "Title").min(1, "Title cannot be empty.").optional(),
  organization: text(160, "Organization").optional(),
  category: text(50, "Category").optional(),
  jobUrl: z.union([z.literal(""), z.string().trim().url("Job URL must be a valid URL.").max(1000)]).optional(),
  location: text(160, "Location").optional(),
  status: z.enum(APPLICATION_STATUSES).optional(),
  applicationDate: nullableDate("Application date"),
  deadline: nullableDate("Deadline"),
  interviewDate: nullableDate("Interview date"),
  followUpDate: nullableDate("Follow-up date"),
  notes: text(5000, "Notes").optional(),
  statusNote: text(500, "Status note").optional(),
});

// ── Saved ───────────────────────────────────────────────────────────────────

export const savedCreateSchema = z.object({
  opportunityId: objectIdSchema,
  folder: text(60, "Folder").optional().default("General"),
  tags: z.array(text(30, "Tag")).max(20).optional().default([]),
  notes: text(3000, "Notes").optional().default(""),
});

export const savedUpdateSchema = z.object({
  folder: text(60, "Folder").optional(),
  tags: z.array(text(30, "Tag")).max(20).optional(),
  notes: text(3000, "Notes").optional(),
});

// ── Reminders ───────────────────────────────────────────────────────────────

export const customReminderCreateSchema = z.object({
  title: text(230, "Title").min(1, "Title is required."),
  message: text(1900, "Message").optional().default(""),
  remindAt: z.string().min(1, "Reminder time is required."),
  link: text(300, "Link").optional().default(""),
});

export const customReminderUpdateSchema = z.object({
  title: text(230, "Title").min(1, "Title cannot be empty.").optional(),
  message: text(1900, "Message").optional(),
  remindAt: z.string().min(1, "Reminder time is required.").optional(),
  link: text(300, "Link").optional(),
  channels: z
    .object({ inApp: z.boolean().optional(), email: z.boolean().optional() })
    .optional(),
});

// ── Admin ───────────────────────────────────────────────────────────────────

export const adminUserUpdateSchema = z.object({
  isActive: z.boolean().optional(),
  role: z.enum(["user", "admin"]).optional(),
});

export const categoryCreateSchema = z.object({
  key: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z][a-z0-9_]{1,39}$/, "Key must be 2-40 lowercase letters, numbers or underscores."),
  name: text(80, "Name").min(1, "Name is required."),
  description: text(300, "Description").optional().default(""),
  color: hexColor.optional().default("#4f46e5"),
  icon: text(40, "Icon").optional().default("Sparkles"),
  order: z.number().int().min(0).max(999).optional().default(99),
  isActive: z.boolean().optional().default(true),
});

export const categoryUpdateSchema = categoryCreateSchema.partial().omit({ key: true });

export const sourceCreateSchema = z.object({
  name: text(120, "Name").min(2, "Name is required."),
  type: z.enum(["rss", "json", "seed"]),
  adapter: z.enum(["generic", "remotive", "arbeitnow", "remoteok", "seed"]).optional(),
  url: z.string().trim().max(500).optional().default(""),
  categoryHint: z.string().trim().max(50).optional().default(""),
  enabled: z.boolean().optional().default(true),
  config: z.record(z.any()).optional().default({}),
  fetchIntervalMinutes: z.number().int().min(5).max(10080).optional().default(60),
});

export const sourceUpdateSchema = z.object({
  name: text(120, "Name").min(2, "Name is required.").optional(),
  type: z.enum(["rss", "json", "seed"]).optional(),
  adapter: z.enum(["generic", "remotive", "arbeitnow", "remoteok", "seed"]).optional(),
  url: z.string().trim().max(500).optional(),
  categoryHint: z.string().trim().max(50).optional(),
  enabled: z.boolean().optional(),
  config: z.record(z.any()).optional(),
  fetchIntervalMinutes: z.number().int().min(5).max(10080).optional(),
});

export const opportunityAdminUpdateSchema = z.object({
  verificationStatus: z.enum(VERIFICATION_STATUSES).optional(),
  status: z.enum(OPPORTUNITY_STATUSES).optional(),
  category: z.string().trim().min(1).max(50).optional(),
  flagReasons: z.array(text(60, "Flag")).max(20).optional(),
});

export const recommendExplainSchema = z.object({ opportunityId: objectIdSchema });

export { CATEGORY_KEYS };
