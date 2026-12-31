import mongoose from "mongoose";

const ScoreGroupSchema = new mongoose.Schema(
  {
    eventId: { type: String, required: true, trim: true, index: true },
    name: { type: String, required: true, trim: true },
    teams: { type: [String], default: [] },
    order: { type: Number, default: 0 },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

ScoreGroupSchema.index({ eventId: 1, name: 1 }, { unique: true });

export const ScoreGroup = mongoose.model("ScoreGroup", ScoreGroupSchema);
