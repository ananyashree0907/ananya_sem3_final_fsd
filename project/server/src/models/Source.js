import mongoose from "mongoose";

const sourceSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, unique: true, trim: true, maxlength: 120 },
    type: { type: String, enum: ["rss", "json", "seed"], default: "rss" },
    adapter: {
      type: String,
      enum: ["generic", "remotive", "arbeitnow", "remoteok", "seed"],
      default: "generic",
    },
    url: { type: String, default: "", trim: true },
    categoryHint: { type: String, default: "" },
    enabled: { type: Boolean, default: true, index: true },
    config: { type: mongoose.Schema.Types.Mixed, default: {} },
    fetchIntervalMinutes: { type: Number, default: 60, min: 5, max: 10080 },
    lastRunAt: { type: Date, default: null },
    lastStatus: { type: String, enum: ["never", "running", "success", "partial", "failed"], default: "never" },
    lastError: { type: String, default: "" },
    lastRunStats: { type: mongoose.Schema.Types.Mixed, default: null },
  },
  { timestamps: true }
);

sourceSchema.pre("validate", function normalizeSource(next) {
  if (this.type === "seed") {
    this.adapter = "seed";
    if (!this.url) this.url = "seed://builtin";
    return next();
  }
  if (this.type === "json" && this.adapter === "generic") {
    return next(new Error("JSON sources need an adapter (remotive, arbeitnow or remoteok)."));
  }
  if (!this.url || !/^https?:\/\//i.test(this.url)) {
    return next(new Error("Source URL must start with http:// or https://."));
  }
  return next();
});

export const Source = mongoose.models.Source || mongoose.model("Source", sourceSchema);
export default Source;
