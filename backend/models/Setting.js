import mongoose from "mongoose";

const ScheduleRowSchema = new mongoose.Schema(
  {
    time: { type: String, default: "", trim: true },
    event: { type: String, default: "", trim: true },
    venue: { type: String, default: "", trim: true },
  },
  { _id: false },
);

const SettingSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, trim: true },
    showScoresNav: { type: Boolean, default: true },
    showSubAdminCollection: { type: Boolean, default: true },
    showRegistrationTimer: { type: Boolean, default: true },
    registrationStartAt: { type: String, default: "" },
    registrationTimerTitle: { type: String, default: "Registration Starts In" },
    registrationTimerSubtitle: {
      type: String,
      default: "Get ready! Event registrations will open soon.",
    },
    registrationOpenTitle: {
      type: String,
      default: "Registrations Are Now Open!",
    },
    registrationButtonText: { type: String, default: "Register Now" },
    showRegistrationButtonAfterTimer: { type: Boolean, default: true },
    showEventSchedule: { type: Boolean, default: true },
    eventSchedule: {
      day1Label: { type: String, default: "Day 1" },
      day1Rows: { type: [ScheduleRowSchema], default: [] },
      day2Label: { type: String, default: "Day 2" },
      day2Rows: { type: [ScheduleRowSchema], default: [] },
    },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

export const Setting = mongoose.model("Setting", SettingSchema);
