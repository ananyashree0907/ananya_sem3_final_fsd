import mongoose from "mongoose";
import {
  COMPENSATION_TYPES,
  OPPORTUNITY_STATUSES,
  VERIFICATION_STATUSES,
} from "../constants.js";

const opportunitySchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 240 },
    organization: { type: String, default: "", trim: true, maxlength: 160 },
    category: { type: String, required: true, index: true, trim: true },
    description: { type: String, default: "", maxlength: 20000 },
    eligibility: { type: String, default: "", maxlength: 3000 },
    requiredSkills: { type: [String], default: [] },
    location: { type: String, default: "", trim: true, maxlength: 160 },
    isRemote: { type: Boolean, default: false },
    workMode: {
      type: String,
      enum: ["remote", "hybrid", "onsite", "unknown"],
      default: "unknown",
    },
    compensationType: {
      type: String,
      enum: COMPENSATION_TYPES,
      default: "unknown",
    },
    compensationText: { type: String, default: "", trim: true, maxlength: 200 },
    compensationAmount: { type: Number, default: null, min: 0 },
    isPaid: { type: Boolean, default: false },
    experienceLevel: {
      type: String,
      enum: ["student", "fresher", "mid", "senior", "any"],
      default: "any",
      index: true,
    },
    applicationOpensAt: { type: Date, default: null },
    deadline: { type: Date, default: null },
    applyUrl: { type: String, required: true, trim: true },
    canonicalUrl: { type: String, default: "" },
    linkValid: { type: Boolean, default: null },
    linkCheckedAt: { type: Date, default: null },
    linkCheckError: { type: String, default: "" },
    source: { type: mongoose.Schema.Types.ObjectId, ref: "Source", required: true, index: true },
    sourceName: { type: String, default: "" },
    sourceType: { type: String, default: "" },
    externalId: { type: String, default: "" },
    dedupeKey: { type: String, required: true, unique: true, index: true },
    duplicateGroupKey: { type: String, default: "", index: true },
    possibleDuplicateOf: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Opportunity",
      default: null,
    },
    status: { type: String, enum: OPPORTUNITY_STATUSES, default: "active", index: true },
    verificationStatus: {
      type: String,
      enum: VERIFICATION_STATUSES,
      default: "unverified",
      index: true,
    },
    flagReasons: { type: [String], default: [] },
    discoveredAt: { type: Date, default: Date.now, index: true },
    lastSeenAt: { type: Date, default: Date.now },
    views: { type: Number, default: 0 },
  },
  { timestamps: true }
);

opportunitySchema.index({ status: 1, deadline: 1 });
opportunitySchema.index({ status: 1, category: 1, deadline: 1 });
opportunitySchema.index({ status: 1, discoveredAt: -1 });
opportunitySchema.index({ title: "text", organization: "text", description: "text", requiredSkills: "text" });

export const Opportunity =
  mongoose.models.Opportunity || mongoose.model("Opportunity", opportunitySchema);
export default Opportunity;
