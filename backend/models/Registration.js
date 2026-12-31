import mongoose from "mongoose";

const RegistrationSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, trim: true },
    eventId: { type: String, required: true, trim: true, index: true },
    eventTitle: { type: String, required: true, trim: true },
    submittedAt: { type: String, required: true },
    status: {
      type: String,
      enum: ["Pending", "Verified", "Rejected"],
      default: "Pending",
      index: true,
    },
    data: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

export const Registration = mongoose.model("Registration", RegistrationSchema);
