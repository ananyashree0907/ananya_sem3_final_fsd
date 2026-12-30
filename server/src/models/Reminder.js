import mongoose from "mongoose";

const reminderSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: ["deadline", "interview", "follow_up", "custom"],
      required: true,
    },
    auto: { type: Boolean, default: true },
    opportunityId: { type: mongoose.Schema.Types.ObjectId, ref: "Opportunity", default: null },
    applicationId: { type: mongoose.Schema.Types.ObjectId, ref: "Application", default: null },
    offsetDays: { type: Number, default: null },
    title: { type: String, required: true, maxlength: 240 },
    message: { type: String, default: "", maxlength: 2000 },
    link: { type: String, default: "" },
    remindAt: { type: Date, required: true, index: true },
    channels: {
      inApp: { type: Boolean, default: true },
      email: { type: Boolean, default: false },
    },
    status: {
      type: String,
      enum: ["pending", "sent", "cancelled", "failed"],
      default: "pending",
      index: true,
    },
    sentAt: { type: Date, default: null },
    error: { type: String, default: "" },
    dedupeKey: { type: String, required: true, unique: true },
  },
  { timestamps: true }
);

reminderSchema.index({ status: 1, remindAt: 1 });
reminderSchema.index({ userId: 1, status: 1, remindAt: 1 });

export const Reminder = mongoose.models.Reminder || mongoose.model("Reminder", reminderSchema);
export default Reminder;
