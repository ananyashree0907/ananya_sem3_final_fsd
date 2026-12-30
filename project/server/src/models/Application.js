import mongoose from "mongoose";
import { APPLICATION_STATUSES } from "../constants.js";

const statusHistorySchema = new mongoose.Schema(
  {
    status: { type: String, enum: APPLICATION_STATUSES, required: true },
    at: { type: Date, default: Date.now },
    note: { type: String, default: "", maxlength: 500 },
  },
  { _id: false }
);

const applicationSchema = new mongoose.Schema(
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
      default: null,
      index: true,
    },
    title: { type: String, required: true, trim: true, maxlength: 240 },
    organization: { type: String, default: "", trim: true, maxlength: 160 },
    category: { type: String, default: "", trim: true },
    jobUrl: { type: String, default: "", trim: true, maxlength: 1000 },
    location: { type: String, default: "", trim: true, maxlength: 160 },
    status: { type: String, enum: APPLICATION_STATUSES, default: "interested", index: true },
    applicationDate: { type: Date, default: null },
    deadline: { type: Date, default: null },
    interviewDate: { type: Date, default: null },
    followUpDate: { type: Date, default: null },
    notes: { type: String, default: "", maxlength: 5000 },
    statusHistory: { type: [statusHistorySchema], default: [] },
  },
  { timestamps: true }
);

applicationSchema.index({ userId: 1, status: 1 });
applicationSchema.index({ userId: 1, followUpDate: 1 });
applicationSchema.index({ userId: 1, interviewDate: 1 });

export const Application =
  mongoose.models.Application || mongoose.model("Application", applicationSchema);
export default Application;
