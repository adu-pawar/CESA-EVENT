import mongoose from "mongoose";

const UploadSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    filename: { type: String, default: "file" },
    mimeType: {
      type: String,
      required: true,
      enum: [
        "image/png",
        "image/jpeg",
        "image/jpg",
        "image/webp",
        "image/gif",
        "application/pdf",
        "application/msword",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      ],
    },
    size: { type: Number, required: true },
    purpose: {
      type: String,
      enum: ["qr", "form", "event", "rulebook"],
      default: "form",
    },
    data: { type: Buffer, required: true },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

export const Upload = mongoose.model("Upload", UploadSchema);
