import mongoose from "mongoose";

const savedOpportunitySchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    opportunityId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Opportunity",
      required: true,
      index: true,
    },
    folder: { type: String, default: "General", trim: true, maxlength: 60 },
    tags: { type: [String], default: [] },
    notes: { type: String, default: "", maxlength: 3000 },
  },
  { timestamps: true }
);

savedOpportunitySchema.index({ userId: 1, opportunityId: 1 }, { unique: true });

export const SavedOpportunity =
  mongoose.models.SavedOpportunity || mongoose.model("SavedOpportunity", savedOpportunitySchema);
export default SavedOpportunity;
