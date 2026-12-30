import mongoose from "mongoose";

const discoveryLogSchema = new mongoose.Schema(
  {
    sourceId: { type: mongoose.Schema.Types.ObjectId, ref: "Source", default: null, index: true },
    sourceName: { type: String, default: "" },
    sourceType: { type: String, default: "" },
    adapter: { type: String, default: "" },
    startedAt: { type: Date, default: Date.now, index: true },
    finishedAt: { type: Date, default: null },
    status: {
      type: String,
      enum: ["running", "success", "partial", "failed"],
      default: "running",
    },
    fetched: { type: Number, default: 0 },
    created: { type: Number, default: 0 },
    updated: { type: Number, default: 0 },
    skipped: { type: Number, default: 0 },
    flagged: { type: Number, default: 0 },
    expired: { type: Number, default: 0 },
    errors: { type: [String], default: [] },
    durationMs: { type: Number, default: 0 },
    triggeredBy: { type: String, default: "scheduler" },
  },
  { timestamps: true, suppressReservedKeysWarning: true }
);

export const DiscoveryLog =
  mongoose.models.DiscoveryLog || mongoose.model("DiscoveryLog", discoveryLogSchema);
export default DiscoveryLog;
