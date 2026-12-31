import mongoose from "mongoose";

const AdminSchema = new mongoose.Schema(
  {
    username: { type: String, required: true, unique: true, trim: true },
    name: { type: String, default: "Admin", trim: true },
    role: {
      type: String,
      enum: ["admin", "subadmin"],
      default: "admin",
    },
    passwordHash: { type: String, required: true },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

export const Admin = mongoose.model("Admin", AdminSchema);
