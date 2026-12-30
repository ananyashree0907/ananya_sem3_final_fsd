import mongoose from "mongoose";
import { DEFAULT_REMINDER_OFFSETS, EXPERIENCE_LEVELS, REMOTE_PREFERENCES } from "../constants.js";

const notificationFlags = () => ({
  deadlineReminders: { type: Boolean, default: true },
  newMatches: { type: Boolean, default: true },
  applicationFollowUps: { type: Boolean, default: true },
});

const userPreferencesSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
      index: true,
    },
    fullName: { type: String, default: "", trim: true, maxlength: 100 },
    qualification: { type: String, default: "", trim: true, maxlength: 120 },
    college: { type: String, default: "", trim: true, maxlength: 160 },
    graduationYear: { type: Number, default: null, min: 1950, max: 2100 },
    skills: { type: [String], default: [] },
    preferredCategories: { type: [String], default: [] },
    preferredLocation: { type: String, default: "", trim: true, maxlength: 100 },
    remotePreference: {
      type: String,
      enum: REMOTE_PREFERENCES,
      default: "any",
    },
    experienceLevel: {
      type: String,
      enum: EXPERIENCE_LEVELS,
      default: "student",
    },
    preferredStipendMin: { type: Number, default: 0, min: 0 },
    remindersEnabled: { type: Boolean, default: true },
    reminderOffsetsDays: { type: [Number], default: () => [...DEFAULT_REMINDER_OFFSETS] },
    timezone: { type: String, default: "Asia/Kolkata" },
    emailNotifications: {
      deadlineReminders: { type: Boolean, default: true },
      newMatches: { type: Boolean, default: true },
      applicationFollowUps: { type: Boolean, default: true },
      account: { type: Boolean, default: true },
    },
    inAppNotifications: notificationFlags(),
  },
  { timestamps: true }
);

export const UserPreferences =
  mongoose.models.UserPreferences || mongoose.model("UserPreferences", userPreferencesSchema);
export default UserPreferences;
