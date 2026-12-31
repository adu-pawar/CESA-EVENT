import mongoose from "mongoose";

const CoordinatorSchema = new mongoose.Schema(
  {
    username: { type: String, required: true, unique: true, trim: true },
    name: { type: String, required: true, trim: true },
    passwordHash: { type: String, required: true },
    eventId: { type: String, required: true, trim: true, index: true },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

export const Coordinator = mongoose.model("Coordinator", CoordinatorSchema);
