import mongoose from "mongoose";

const FormFieldSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, trim: true },
    label: { type: String, required: true, trim: true },
    type: {
      type: String,
      enum: ["text", "email", "tel", "number", "select", "textarea", "image"],
      default: "text",
    },
    placeholder: { type: String, default: "" },
    options: { type: [String], default: undefined },
    required: { type: Boolean, default: false },
  },
  { _id: false },
);

const ScoreColumnSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, trim: true },
    label: { type: String, required: true, trim: true },
  },
  { _id: false },
);

const ScoreRowSchema = new mongoose.Schema(
  {
    teamName: { type: String, default: "", trim: true },
    points: { type: String, default: "", trim: true },
    kills: { type: String, default: "", trim: true },
    group: { type: String, default: "", trim: true },
    values: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { _id: false },
);

const EventSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, trim: true },
    title: { type: String, required: true, trim: true },
    date: { type: String, default: "" },
    venue: { type: String, default: "" },
    image: { type: String, default: "" },
    image2: { type: String, default: "" },
    description: { type: String, default: "" },
    teamSize: { type: String, default: "" },
    EventCoordinatorName: { type: String, default: "" },
    EventCoordinatorNumber: { type: String, default: "" },
    entryFee: { type: String, default: "" },
    qrImage: { type: String, default: "" },
    upiId: { type: String, default: "" },
    rulebookUrl: { type: String, default: "" },
    rulebookName: { type: String, default: "" },
    whatsappLink: { type: String, default: "" },
    isOpen: { type: Boolean, default: true },
    registrationStatus: {
      type: String,
      enum: ["upcoming", "open", "closed"],
      default: "open",
    },
    maxRegistrations: { type: Number, default: 0, min: 0 },
    notStartedTitle: { type: String, default: "" },
    notStartedMessage: { type: String, default: "" },
    closedTitle: { type: String, default: "" },
    closedMessage: { type: String, default: "" },
    showWinners: { type: Boolean, default: false },
    showScoreList: { type: Boolean, default: false },
    winners: {
      first: {
        teamName: { type: String, default: "" },
        members: { type: String, default: "" },
        prize: { type: String, default: "" },
      },
      second: {
        teamName: { type: String, default: "" },
        members: { type: String, default: "" },
        prize: { type: String, default: "" },
      },
      third: {
        teamName: { type: String, default: "" },
        members: { type: String, default: "" },
        prize: { type: String, default: "" },
      },
      note: { type: String, default: "" },
      columns: { type: [ScoreColumnSchema], default: undefined },
      standings: { type: [ScoreRowSchema], default: [] },
    },
    prize: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    fields: {
      type: [FormFieldSchema],
      default: [],
    },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

export const Event = mongoose.model("Event", EventSchema);
