import mongoose from "mongoose";
import { NOTIFICATION_TYPES } from "../constants.js";

const notificationSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    type: { type: String, enum: NOTIFICATION_TYPES, required: true },
    title: { type: String, required: true, maxlength: 240 },
    message: { type: String, default: "", maxlength: 2000 },
    link: { type: String, default: "" },
    opportunityId: { type: mongoose.Schema.Types.ObjectId, ref: "Opportunity", default: null },
    applicationId: { type: mongoose.Schema.Types.ObjectId, ref: "Application", default: null },
    reminderId: { type: mongoose.Schema.Types.ObjectId, ref: "Reminder", default: null },
    inApp: { type: Boolean, default: true },
    email: { type: Boolean, default: false },
    read: { type: Boolean, default: false, index: true },
    readAt: { type: Date, default: null },
    emailStatus: {
      type: String,
      enum: ["none", "pending", "sent", "failed", "skipped"],
      default: "none",
    },
    emailSentAt: { type: Date, default: null },
    emailError: { type: String, default: "" },
    dedupeKey: { type: String, required: true, unique: true },
  },
  { timestamps: true }
);

notificationSchema.index({ userId: 1, read: 1, createdAt: -1 });

export const Notification =
  mongoose.models.Notification || mongoose.model("Notification", notificationSchema);
export default Notification;
