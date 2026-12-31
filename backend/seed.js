import bcrypt from "bcryptjs";
import dotenv from "dotenv";
import mongoose from "mongoose";
import path from "path";
import { fileURLToPath } from "url";
import { Admin } from "./models/Admin.js";
import { Event } from "./models/Event.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, ".env") });

const REMOVED_FIELD_IDS = new Set(["email", "department", "year"]);

export const DEFAULT_EVENTS = [
  {
    id: "free-fire",
    title: "FREE FIRE",
    date: "28/09/2026",
    venue: "Seminar Hall (304) NEW Building",
    image:
      "https://d8it4huxumps7.cloudfront.net/uploads/images/opportunity/mobile_banner/6603209476368_war-mania-free-fire.jpg",
    image2: "",
    description:
      "Squad battle royale tournament. Register your 4-player team with accurate UIDs before slots fill up.",
    teamSize: "4 students",
    EventCoordinatorName: "",
    EventCoordinatorNumber: "",
    entryFee: "₹200",
    qrImage: "",
    upiId: "",
    rulebookUrl: "",
    rulebookName: "",
    whatsappLink: "",
    isOpen: false,
    registrationStatus: "upcoming",
    prize: {
      first: "₹3500",
      Second: "₹2200",
      third: "₹1300",
    },
    fields: [
      {
        id: "team_name",
        label: "Team Name",
        type: "text",
        placeholder: "Enter your squad name",
        required: true,
      },
      {
        id: "leader_name",
        label: "Team Leader Full Name",
        type: "text",
        placeholder: "e.g. Rohan Patil",
        required: true,
      },
      {
        id: "phone",
        label: "WhatsApp / Phone Number",
        type: "tel",
        placeholder: "10-digit mobile number",
        required: true,
      },
      {
        id: "player_1",
        label: "Player 1 (Leader) Name & UID",
        type: "text",
        placeholder: "Name - 1234567890",
        required: true,
      },
      {
        id: "player_2",
        label: "Player 2 Name & UID",
        type: "text",
        placeholder: "Name - 1234567890",
        required: true,
      },
      {
        id: "player_3",
        label: "Player 3 Name & UID",
        type: "text",
        placeholder: "Name - 1234567890",
        required: true,
      },
      {
        id: "player_4",
        label: "Player 4 Name & UID",
        type: "text",
        placeholder: "Name - 1234567890",
        required: true,
      },
      {
        id: "payment_utr",
        label: "Payment Transaction ID / UTR",
        type: "text",
        placeholder: "Enter UTR / reference number (if paid)",
        required: false,
      },
      {
        id: "payment_screenshot",
        label: "Payment Screenshot / Proof Image",
        type: "image",
        placeholder: "Upload payment screenshot (PNG/JPG/WebP)",
        required: false,
      },
    ],
  },
  {
    id: "bgmi",
    title: "BGMI",
    date: "28/09/2026",
    venue: "106 (NB)",
    image:
      "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcTc6y9B1wJvchVB2wPNLTR0Vyd-E5RPGz1SPWzC53lr6A&s=10",
    image2: "",
    description:
      "Classic squad showdown. Submit your team roster, in-game names, and character IDs to confirm registration.",
    teamSize: "4 students",
    EventCoordinatorName: "",
    EventCoordinatorNumber: "",
    entryFee: "₹200",
    qrImage: "",
    upiId: "",
    rulebookUrl: "",
    rulebookName: "",
    whatsappLink: "",
    isOpen: false,
    registrationStatus: "upcoming",
    prize: {
      first: "₹3500",
      Second: "₹2200",
      third: "₹1300",
    },
    fields: [
      {
        id: "team_name",
        label: "Team Name",
        type: "text",
        placeholder: "Enter your squad name",
        required: true,
      },
      {
        id: "leader_name",
        label: "Team Leader Full Name",
        type: "text",
        placeholder: "e.g. Rohan Patil",
        required: true,
      },
      {
        id: "phone",
        label: "WhatsApp / Phone Number",
        type: "tel",
        placeholder: "10-digit mobile number",
        required: true,
      },
      {
        id: "player_1",
        label: "Player 1 (Leader) IGN & Character ID",
        type: "text",
        placeholder: "IGN - 5123456789",
        required: true,
      },
      {
        id: "player_2",
        label: "Player 2 IGN & Character ID",
        type: "text",
        placeholder: "IGN - 5123456789",
        required: true,
      },
      {
        id: "player_3",
        label: "Player 3 IGN & Character ID",
        type: "text",
        placeholder: "IGN - 5123456789",
        required: true,
      },
      {
        id: "player_4",
        label: "Player 4 IGN & Character ID",
        type: "text",
        placeholder: "IGN - 5123456789",
        required: true,
      },
      {
        id: "payment_utr",
        label: "Payment Transaction ID / UTR",
        type: "text",
        placeholder: "Enter UTR / reference number (if paid)",
        required: false,
      },
      {
        id: "payment_screenshot",
        label: "Payment Screenshot / Proof Image",
        type: "image",
        placeholder: "Upload payment screenshot (PNG/JPG/WebP)",
        required: false,
      },
    ],
  },
];

export async function ensureSeeded() {
  const adminCount = await Admin.countDocuments({ role: { $ne: "subadmin" } });
  if (adminCount === 0) {
    const username = process.env.DEFAULT_ADMIN_USERNAME || "admin";
    const password = process.env.DEFAULT_ADMIN_PASSWORD || "cesa2026";
    const passwordHash = await bcrypt.hash(password, 10);
    await Admin.create({ username, role: "admin", passwordHash });
    console.log(`Seeded default admin user: "${username}"`);
  }

  const eventCount = await Event.countDocuments();
  if (eventCount === 0) {
    await Event.insertMany(DEFAULT_EVENTS);
    console.log(`Seeded ${DEFAULT_EVENTS.length} default events.`);
  } else {
    // Sync existing events: remove deprecated fields and ensure image upload field exists
    const allEvents = await Event.find({});
    for (const evt of allEvents) {
      let changed = false;
      const filteredFields = (evt.fields || []).filter(
        (f) => !REMOVED_FIELD_IDS.has(f.id),
      );
      if (filteredFields.length !== (evt.fields || []).length) {
        evt.fields = filteredFields;
        changed = true;
      }
      if (
        (evt.id === "free-fire" || evt.id === "bgmi") &&
        !evt.fields.some((f) => f.type === "image")
      ) {
        evt.fields.push({
          id: "payment_screenshot",
          label: "Payment Screenshot / Proof Image",
          type: "image",
          placeholder: "Upload payment screenshot (PNG/JPG/WebP)",
          required: false,
        });
        changed = true;
      }
      if (!evt.registrationStatus) {
        evt.registrationStatus = evt.isOpen === false ? "closed" : "open";
        changed = true;
      }
      if (changed) {
        await evt.save();
        console.log(`Updated form fields for event "${evt.id}".`);
      }
    }
  }
}

// Allow running directly via `npm run seed`
const isDirectRun =
  process.argv[1] && process.argv[1].replace(/\\/g, "/").endsWith("/seed.js");

if (isDirectRun) {
  const uri = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/cesa";
  mongoose
    .connect(uri)
    .then(async () => {
      console.log("Connected to MongoDB");
      await ensureSeeded();
      await mongoose.disconnect();
      console.log("Seeding complete.");
      process.exit(0);
    })
    .catch((err) => {
      console.error("Seed failed:", err);
      process.exit(1);
    });
}
