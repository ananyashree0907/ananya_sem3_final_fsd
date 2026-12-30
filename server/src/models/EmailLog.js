import mongoose from "mongoose";

const emailLogSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null, index: true },
    to: { type: String, required: true },
    subject: { type: String, required: true },
    template: { type: String, default: "generic" },
    status: { type: String, enum: ["sent", "failed", "skipped"], required: true, index: true },
    providerId: { type: String, default: "" },
    error: { type: String, default: "" },
    dedupeKey: { type: String, default: null },
  },
  { timestamps: true }
);

emailLogSchema.index({ createdAt: -1 });

export const EmailLog = mongoose.models.EmailLog || mongoose.model("EmailLog", emailLogSchema);
export default EmailLog;
