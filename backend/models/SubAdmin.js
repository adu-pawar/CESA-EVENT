import mongoose from "mongoose";

const SubAdminSchema = new mongoose.Schema(
  {
    username: { type: String, required: true, unique: true, trim: true },
    name: { type: String, required: true, trim: true },
    passwordHash: { type: String, required: true },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

export const SubAdmin = mongoose.model("SubAdmin", SubAdminSchema);
