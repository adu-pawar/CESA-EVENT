import bcrypt from "bcryptjs";
import cors from "cors";
import dotenv from "dotenv";
import express from "express";
import mongoose from "mongoose";
import path from "path";
import { fileURLToPath } from "url";
import {
  requireAdminAuth,
  requireAdminOrEventCoordinator,
  requireAuth,
  signAdminToken,
  signAuthToken,
} from "./middleware/auth.js";
import { Admin } from "./models/Admin.js";
import { Coordinator } from "./models/Coordinator.js";
import { Event } from "./models/Event.js";
import { Registration } from "./models/Registration.js";
import { Setting } from "./models/Setting.js";
import { ScoreGroup } from "./models/ScoreGroup.js";
import { SubAdmin } from "./models/SubAdmin.js";
import { Upload } from "./models/Upload.js";
import { DEFAULT_EVENTS, ensureSeeded } from "./seed.js";
import dns from "node:dns";

dns.setServers([
  "8.8.8.8",
  "8.8.4.4"
]);

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, ".env") });

const app = express();
const PORT = Number(process.env.PORT) || 5000;
const MONGO_URI = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/cesa";
const CORS_ORIGIN = process.env.CORS_ORIGIN || "*";
const allowedOrigins =
  CORS_ORIGIN === "*"
    ? true
    : [
        ...CORS_ORIGIN.split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        "https://adu-pawar.github.io",
      ];

app.use(
  cors({
    origin: allowedOrigins,
    credentials: true,
  }),
);

import cors from "cors";

app.use(
  cors({
    origin: allowedOrigins,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    credentials: true,
  })
);
// 15mb limit allows uploading compressed images and PDF rulebooks as data URLs
app.use(express.json({ limit: "15mb" }));

function slugify(text) {
  return (
    String(text || "")
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || `event-${Date.now()}`
  );
}

function generateRegistrationId(eventTitle) {
  const prefix =
    String(eventTitle || "EV")
      .replace(/[^a-zA-Z0-9]/g, "")
      .slice(0, 3)
      .toUpperCase() || "EVT";
  const rand = Math.floor(1000 + Math.random() * 9000);
  const tail = String(Date.now()).slice(-3);
  return `CESA-${prefix}-${rand}${tail}`;
}

function stripMongoMeta(doc) {
  if (!doc) return doc;
  const obj = typeof doc.toObject === "function" ? doc.toObject() : { ...doc };
  delete obj._id;
  return obj;
}

// ==================== HEALTH ====================
app.get("/api/health", (_req, res) => {
  const dbState = mongoose.connection.readyState; // 1 = connected
  res.json({
    ok: dbState === 1,
    db: dbState === 1 ? "connected" : "disconnected",
    timestamp: new Date().toISOString(),
  });
});

// ==================== SITE SETTINGS ====================
function cleanScheduleRows(rawRows) {
  if (!Array.isArray(rawRows)) return [];
  return rawRows
    .map((r) => ({
      time: String(r?.time || "").trim(),
      event: String(r?.event || "").trim(),
      venue: String(r?.venue || "").trim(),
    }))
    .filter((r) => r.time || r.event || r.venue);
}

function formatSiteSettings(doc) {
  const rawSched = doc?.eventSchedule || {};
  return {
    showScoresNav: doc ? Boolean(doc.showScoresNav) : true,
    showSubAdminCollection:
      doc && typeof doc.showSubAdminCollection === "boolean"
        ? doc.showSubAdminCollection
        : true,
    showRegistrationTimer:
      doc && typeof doc.showRegistrationTimer === "boolean"
        ? doc.showRegistrationTimer
        : true,
    registrationStartAt: String(doc?.registrationStartAt || ""),
    registrationTimerTitle:
      String(doc?.registrationTimerTitle || "").trim() ||
      "Registration Starts In",
    registrationTimerSubtitle:
      String(doc?.registrationTimerSubtitle || "").trim() ||
      "Get ready! Event registrations will open soon.",
    registrationOpenTitle:
      String(doc?.registrationOpenTitle || "").trim() ||
      "Registrations Are Now Open!",
    registrationButtonText:
      String(doc?.registrationButtonText || "").trim() || "Register Now",
    showRegistrationButtonAfterTimer:
      doc && typeof doc.showRegistrationButtonAfterTimer === "boolean"
        ? doc.showRegistrationButtonAfterTimer
        : true,
    showEventSchedule:
      doc && typeof doc.showEventSchedule === "boolean"
        ? doc.showEventSchedule
        : true,
    eventSchedule: {
      day1Label: String(rawSched.day1Label || "").trim() || "Day 1",
      day1Rows: cleanScheduleRows(rawSched.day1Rows),
      day2Label: String(rawSched.day2Label || "").trim() || "Day 2",
      day2Rows: cleanScheduleRows(rawSched.day2Rows),
    },
  };
}

app.get("/api/settings", async (_req, res, next) => {
  try {
    const doc = await Setting.findOne({ key: "site" }).lean();
    res.json(formatSiteSettings(doc));
  } catch (err) {
    next(err);
  }
});

app.get("/",(req,res)=>{
  res.send("hello world")
})

app.put("/api/settings", requireAdminAuth, async (req, res, next) => {
  try {
    const body = req.body || {};
    const update = { key: "site" };
    if ("showScoresNav" in body) {
      update.showScoresNav = Boolean(body.showScoresNav);
    }
    if ("showSubAdminCollection" in body) {
      update.showSubAdminCollection = Boolean(body.showSubAdminCollection);
    }
    if ("showRegistrationTimer" in body) {
      update.showRegistrationTimer = Boolean(body.showRegistrationTimer);
    }
    if ("registrationStartAt" in body) {
      update.registrationStartAt = String(body.registrationStartAt || "").trim();
    }
    if ("registrationTimerTitle" in body) {
      update.registrationTimerTitle = String(
        body.registrationTimerTitle || "",
      ).trim();
    }
    if ("registrationTimerSubtitle" in body) {
      update.registrationTimerSubtitle = String(
        body.registrationTimerSubtitle || "",
      ).trim();
    }
    if ("registrationOpenTitle" in body) {
      update.registrationOpenTitle = String(
        body.registrationOpenTitle || "",
      ).trim();
    }
    if ("registrationButtonText" in body) {
      update.registrationButtonText = String(
        body.registrationButtonText || "",
      ).trim();
    }
    if ("showRegistrationButtonAfterTimer" in body) {
      update.showRegistrationButtonAfterTimer = Boolean(
        body.showRegistrationButtonAfterTimer,
      );
    }
    if ("showEventSchedule" in body) {
      update.showEventSchedule = Boolean(body.showEventSchedule);
    }
    if (body.eventSchedule && typeof body.eventSchedule === "object") {
      update.eventSchedule = {
        day1Label:
          String(body.eventSchedule.day1Label || "").trim() || "Day 1",
        day1Rows: cleanScheduleRows(body.eventSchedule.day1Rows),
        day2Label:
          String(body.eventSchedule.day2Label || "").trim() || "Day 2",
        day2Rows: cleanScheduleRows(body.eventSchedule.day2Rows),
      };
    }
    const updated = await Setting.findOneAndUpdate(
      { key: "site" },
      { $set: update },
      { upsert: true, new: true },
    ).lean();
    res.json(formatSiteSettings(updated));
  } catch (err) {
    next(err);
  }
});

// ==================== AUTH (ADMIN & COORDINATOR) ====================
app.post("/api/auth/login", async (req, res, next) => {
  try {
    const username = String(req.body?.username || "").trim();
    const password = String(req.body?.password || "");
    if (!username || !password) {
      return res
        .status(400)
        .json({ error: "Username and password are required." });
    }

    // Check Admin collection first
    const admin = await Admin.findOne({ username });
    if (admin) {
      const matches = await bcrypt.compare(password, admin.passwordHash);
      if (!matches) {
        return res.status(401).json({ error: "Invalid username or password." });
      }
      const role = admin.role === "subadmin" ? "subadmin" : "admin";
      const user = {
        id: admin._id.toString(),
        username: admin.username,
        name: admin.name || (role === "subadmin" ? "Sub Admin" : "Admin"),
        role,
        eventId: null,
      };
      const token = signAuthToken(user);
      return res.json({ token, username: user.username, user });
    }

    // Check SubAdmin collection
    const subAdmin = await SubAdmin.findOne({ username });
    if (subAdmin) {
      const matches = await bcrypt.compare(password, subAdmin.passwordHash);
      if (!matches) {
        return res.status(401).json({ error: "Invalid username or password." });
      }
      const user = {
        id: subAdmin._id.toString(),
        username: subAdmin.username,
        name: subAdmin.name || "Sub Admin",
        role: "subadmin",
        eventId: null,
      };
      const token = signAuthToken(user);
      return res.json({ token, username: user.username, user });
    }

    // Check Coordinator collection
    const coord = await Coordinator.findOne({ username });
    if (coord) {
      const matches = await bcrypt.compare(password, coord.passwordHash);
      if (!matches) {
        return res.status(401).json({ error: "Invalid username or password." });
      }
      const user = {
        id: coord._id.toString(),
        username: coord.username,
        name: coord.name,
        role: "coordinator",
        eventId: coord.eventId,
      };
      const token = signAuthToken(user);
      return res.json({ token, username: user.username, user });
    }

    return res.status(401).json({ error: "Invalid username or password." });
  } catch (err) {
    return next(err);
  }
});

app.get("/api/auth/verify", requireAuth, (req, res) => {
  res.json({ ok: true, username: req.user.username, user: req.user });
});

app.put("/api/auth/credentials", requireAdminAuth, async (req, res, next) => {
  try {
    const username = String(req.body?.username || "").trim();
    const password = String(req.body?.password || "");
    if (!username || !password) {
      return res
        .status(400)
        .json({ error: "Username and new password are required." });
    }
    if (password.length < 4) {
      return res
        .status(400)
        .json({ error: "Password must be at least 4 characters long." });
    }

    const existsOther =
      (await Coordinator.exists({ username })) ||
      (await SubAdmin.exists({ username }));
    if (existsOther) {
      return res
        .status(409)
        .json({ error: "Username is already used by another account." });
    }

    const admin = await Admin.findById(req.user.id);
    if (!admin) {
      return res.status(404).json({ error: "Admin account not found." });
    }

    admin.username = username;
    admin.passwordHash = await bcrypt.hash(password, 10);
    await admin.save();

    const user = {
      id: admin._id.toString(),
      username: admin.username,
      name: admin.name || "Admin",
      role: "admin",
      eventId: null,
    };
    const token = signAdminToken(admin);
    return res.json({ ok: true, username: admin.username, token, user });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ error: "Username already exists." });
    }
    return next(err);
  }
});

// ==================== COORDINATOR ACCOUNTS (ADMIN ONLY) ====================
function sanitizeCoordinator(doc) {
  return {
    id: doc._id.toString(),
    username: doc.username,
    name: doc.name,
    eventId: doc.eventId,
    createdAt: doc.createdAt,
  };
}

app.get("/api/coordinators", requireAdminAuth, async (_req, res, next) => {
  try {
    const list = await Coordinator.find().sort({ createdAt: -1 }).lean();
    res.json(list.map(sanitizeCoordinator));
  } catch (err) {
    next(err);
  }
});

app.post("/api/coordinators", requireAdminAuth, async (req, res, next) => {
  try {
    const username = String(req.body?.username || "").trim();
    const password = String(req.body?.password || "");
    const name = String(req.body?.name || "").trim() || username;
    const eventId = String(req.body?.eventId || "").trim();

    if (!username || !password || !eventId) {
      return res.status(400).json({
        error: "Username, password, and assigned event are required.",
      });
    }
    if (password.length < 4) {
      return res
        .status(400)
        .json({ error: "Password must be at least 4 characters long." });
    }

    const evtExists = await Event.exists({ id: eventId });
    if (!evtExists) {
      return res.status(404).json({ error: "Assigned event not found." });
    }

    if (
      (await Admin.exists({ username })) ||
      (await SubAdmin.exists({ username })) ||
      (await Coordinator.exists({ username }))
    ) {
      return res.status(409).json({ error: "Username already exists." });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const created = await Coordinator.create({
      username,
      name,
      passwordHash,
      eventId,
    });
    return res.status(201).json(sanitizeCoordinator(created));
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ error: "Username already exists." });
    }
    return next(err);
  }
});

app.put("/api/coordinators/:id", requireAdminAuth, async (req, res, next) => {
  try {
    const coord = await Coordinator.findById(req.params.id);
    if (!coord) {
      return res.status(404).json({ error: "Coordinator not found." });
    }

    const username =
      req.body?.username !== undefined
        ? String(req.body.username).trim()
        : coord.username;
    const name =
      req.body?.name !== undefined ? String(req.body.name).trim() : coord.name;
    const eventId =
      req.body?.eventId !== undefined
        ? String(req.body.eventId).trim()
        : coord.eventId;
    const password =
      req.body?.password !== undefined ? String(req.body.password) : "";

    if (!username || !eventId) {
      return res
        .status(400)
        .json({ error: "Username and assigned event are required." });
    }
    const evtExists = await Event.exists({ id: eventId });
    if (!evtExists) {
      return res.status(404).json({ error: "Assigned event not found." });
    }

    if (username !== coord.username) {
      if (
        (await Admin.exists({ username })) ||
        (await SubAdmin.exists({ username })) ||
        (await Coordinator.exists({ username }))
      ) {
        return res.status(409).json({ error: "Username already exists." });
      }
      coord.username = username;
    }

    coord.name = name || username;
    coord.eventId = eventId;
    if (password) {
      if (password.length < 4) {
        return res
          .status(400)
          .json({ error: "Password must be at least 4 characters long." });
      }
      coord.passwordHash = await bcrypt.hash(password, 10);
    }

    await coord.save();
    return res.json(sanitizeCoordinator(coord));
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ error: "Username already exists." });
    }
    return next(err);
  }
});

app.delete(
  "/api/coordinators/:id",
  requireAdminAuth,
  async (req, res, next) => {
    try {
      const deleted = await Coordinator.findByIdAndDelete(req.params.id).lean();
      if (!deleted) {
        return res.status(404).json({ error: "Coordinator not found." });
      }
      return res.json({ ok: true, id: req.params.id });
    } catch (err) {
      return next(err);
    }
  },
);

// ==================== SUB-ADMIN ACCOUNTS (ADMIN ONLY) ====================
function sanitizeSubAdmin(doc) {
  return {
    id: doc._id.toString(),
    username: doc.username,
    name: doc.name || doc.username,
    role: "subadmin",
    createdAt: doc.createdAt,
  };
}

app.get("/api/subadmins", requireAdminAuth, async (_req, res, next) => {
  try {
    const list = await SubAdmin.find()
      .sort({ createdAt: -1 })
      .lean();
    res.json(list.map(sanitizeSubAdmin));
  } catch (err) {
    next(err);
  }
});

app.post("/api/subadmins", requireAdminAuth, async (req, res, next) => {
  try {
    const username = String(req.body?.username || "").trim();
    const password = String(req.body?.password || "");
    const name = String(req.body?.name || "").trim() || username;

    if (!username || !password) {
      return res.status(400).json({
        error: "Username and password are required.",
      });
    }
    if (password.length < 4) {
      return res
        .status(400)
        .json({ error: "Password must be at least 4 characters long." });
    }

    if (
      (await Admin.exists({ username })) ||
      (await SubAdmin.exists({ username })) ||
      (await Coordinator.exists({ username }))
    ) {
      return res.status(409).json({ error: "Username already exists." });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const created = await SubAdmin.create({
      username,
      name,
      passwordHash,
    });
    return res.status(201).json(sanitizeSubAdmin(created));
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ error: "Username already exists." });
    }
    return next(err);
  }
});

app.put("/api/subadmins/:id", requireAdminAuth, async (req, res, next) => {
  try {
    const subAdmin = await SubAdmin.findById(req.params.id);
    if (!subAdmin) {
      return res.status(404).json({ error: "Account not found." });
    }

    const username =
      req.body?.username !== undefined
        ? String(req.body.username).trim()
        : subAdmin.username;
    const name =
      req.body?.name !== undefined ? String(req.body.name).trim() : subAdmin.name;
    const password =
      req.body?.password !== undefined ? String(req.body.password) : "";

    if (!username) {
      return res.status(400).json({ error: "Username is required." });
    }

    if (username !== subAdmin.username) {
      if (
        (await Admin.exists({ username })) ||
        (await SubAdmin.exists({ username })) ||
        (await Coordinator.exists({ username }))
      ) {
        return res.status(409).json({ error: "Username already exists." });
      }
      subAdmin.username = username;
    }

    subAdmin.name = name || username;
    if (password) {
      if (password.length < 4) {
        return res
          .status(400)
          .json({ error: "Password must be at least 4 characters long." });
      }
      subAdmin.passwordHash = await bcrypt.hash(password, 10);
    }

    await subAdmin.save();
    return res.json(sanitizeSubAdmin(subAdmin));
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ error: "Username already exists." });
    }
    return next(err);
  }
});

app.delete("/api/subadmins/:id", requireAdminAuth, async (req, res, next) => {
  try {
    const deleted = await SubAdmin.findByIdAndDelete(req.params.id).lean();
    if (!deleted) {
      return res.status(404).json({ error: "Account not found." });
    }
    return res.json({ ok: true, id: req.params.id });
  } catch (err) {
    return next(err);
  }
});

// ==================== FILE UPLOADS (IMAGES & RULEBOOKS IN MONGODB) ====================
const ALLOWED_MIME_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "image/gif",
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
]);
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

// Upload an image or rulebook (PDF/DOC) as a base64 data URL and store binary Buffer in MongoDB
app.post("/api/uploads", async (req, res, next) => {
  try {
    const dataUrl = String(req.body?.dataUrl || "");
    const filename = String(req.body?.filename || "file").slice(0, 120);
    const purpose = ["qr", "form", "event", "rulebook"].includes(req.body?.purpose)
      ? req.body.purpose
      : "form";

    const match = /^data:([a-zA-Z0-9/+.-]+);base64,(.+)$/.exec(dataUrl);
    if (!match) {
      return res
        .status(400)
        .json({ error: "Invalid file data. Please upload a valid image or PDF/DOC file." });
    }

    const mimeType = match[1].toLowerCase();
    if (!ALLOWED_MIME_TYPES.has(mimeType)) {
      return res
        .status(400)
        .json({ error: "Unsupported format. Use PNG, JPG, WebP, GIF, PDF, DOC, or DOCX." });
    }

    const buffer = Buffer.from(match[2], "base64");
    if (buffer.length === 0) {
      return res.status(400).json({ error: "Uploaded file is empty." });
    }
    if (buffer.length > MAX_UPLOAD_BYTES) {
      return res
        .status(413)
        .json({ error: "File is too large. Maximum allowed size is 10 MB." });
    }

    const rand = Math.random().toString(36).slice(2, 8);
    const id = `${purpose === "rulebook" ? "rb" : "img"}_${Date.now()}_${rand}`;

    await Upload.create({
      id,
      filename,
      mimeType: mimeType === "image/jpg" ? "image/jpeg" : mimeType,
      size: buffer.length,
      purpose,
      data: buffer,
    });

    return res.status(201).json({
      id,
      url: `/api/uploads/${id}`,
      filename,
      mimeType: mimeType === "image/jpg" ? "image/jpeg" : mimeType,
      size: buffer.length,
      purpose,
    });
  } catch (err) {
    return next(err);
  }
});

// Serve stored file binary directly from MongoDB
app.get("/api/uploads/:id", async (req, res, next) => {
  try {
    const doc = await Upload.findOne({ id: req.params.id }).lean();
    if (!doc) {
      return res.status(404).json({ error: "File not found." });
    }
    res.setHeader("Content-Type", doc.mimeType);
    res.setHeader("Cache-Control", "public, max-age=86400");
    if (req.query.download === "1" || doc.purpose === "rulebook") {
      const safeName = String(doc.filename || "rulebook")
        .replace(/["\r\n]/g, "")
        .replace(/[\\/:*?<>|]/g, "_");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${safeName}"`,
      );
    }
    // Ensure raw Buffer is sent correctly whether Mongoose returns Binary or Buffer
    const buf = Buffer.isBuffer(doc.data)
      ? doc.data
      : doc.data?.buffer
        ? Buffer.from(doc.data.buffer)
        : Buffer.from(doc.data);
    return res.send(buf);
  } catch (err) {
    return next(err);
  }
});

// Admin: delete an uploaded image from MongoDB
app.delete("/api/uploads/:id", requireAdminAuth, async (req, res, next) => {
  try {
    const deleted = await Upload.findOneAndDelete({ id: req.params.id }).lean();
    if (!deleted) {
      return res.status(404).json({ error: "Image not found." });
    }
    return res.json({ ok: true, id: req.params.id });
  } catch (err) {
    return next(err);
  }
});

// ==================== PUBLIC EVENTS ====================
app.get("/api/events", async (_req, res, next) => {
  try {
    const [events, counts, allGroups] = await Promise.all([
      Event.find().sort({ createdAt: 1 }).lean(),
      Registration.aggregate([
        { $group: { _id: "$eventId", count: { $sum: 1 } } },
      ]),
      ScoreGroup.find().sort({ order: 1, createdAt: 1 }).lean(),
    ]);
    const countMap = {};
    for (const row of counts) countMap[row._id] = row.count;

    const groupsByEvent = new Map();
    for (const g of allGroups) {
      if (!groupsByEvent.has(g.eventId)) groupsByEvent.set(g.eventId, []);
      groupsByEvent.get(g.eventId).push(stripMongoMeta(g));
    }

    const toCloseIds = [];
    const result = events.map((evt) => {
      const maxRegs = Number(evt.maxRegistrations) || 0;
      const regCount = countMap[evt.id] || 0;
      const status =
        evt.registrationStatus || (evt.isOpen === false ? "closed" : "open");
      const scoreGroups = groupsByEvent.get(evt.id) || [];
      if (maxRegs > 0 && status === "open" && regCount >= maxRegs) {
        toCloseIds.push(evt.id);
        return stripMongoMeta({
          ...evt,
          registrationStatus: "closed",
          isOpen: false,
          scoreGroups,
        });
      }
      return stripMongoMeta({ ...evt, scoreGroups });
    });

    if (toCloseIds.length > 0) {
      await Event.updateMany(
        { id: { $in: toCloseIds } },
        { $set: { registrationStatus: "closed", isOpen: false } },
      );
    }

    res.json(result);
  } catch (err) {
    next(err);
  }
});

app.get("/api/events/:id", async (req, res, next) => {
  try {
    const [evt, groups] = await Promise.all([
      Event.findOne({ id: req.params.id }).lean(),
      ScoreGroup.find({ eventId: req.params.id })
        .sort({ order: 1, createdAt: 1 })
        .lean(),
    ]);
    if (!evt) return res.status(404).json({ error: "Event not found." });
    const scoreGroups = groups.map(stripMongoMeta);
    const maxRegs = Number(evt.maxRegistrations) || 0;
    const status =
      evt.registrationStatus || (evt.isOpen === false ? "closed" : "open");
    if (maxRegs > 0 && status === "open") {
      const regCount = await Registration.countDocuments({ eventId: evt.id });
      if (regCount >= maxRegs) {
        await Event.updateOne(
          { id: evt.id },
          { $set: { registrationStatus: "closed", isOpen: false } },
        );
        return res.json(
          stripMongoMeta({
            ...evt,
            registrationStatus: "closed",
            isOpen: false,
            scoreGroups,
          }),
        );
      }
    }
    return res.json(stripMongoMeta({ ...evt, scoreGroups }));
  } catch (err) {
    return next(err);
  }
});

// Public counts only (so EventsPage can show registration counts without exposing personal data)
app.get("/api/events-stats", async (_req, res, next) => {
  try {
    const counts = await Registration.aggregate([
      { $group: { _id: "$eventId", count: { $sum: 1 } } },
    ]);
    const map = {};
    for (const row of counts) {
      map[row._id] = row.count;
    }
    res.json(map);
  } catch (err) {
    next(err);
  }
});

// ==================== ADMIN EVENTS ====================
app.post("/api/events", requireAdminAuth, async (req, res, next) => {
  try {
    const body = req.body || {};
    const title = String(body.title || "").trim();
    if (!title) {
      return res.status(400).json({ error: "Event title is required." });
    }

    let id = body.id ? slugify(body.id) : slugify(title);
    let counter = 2;
    while (await Event.exists({ id })) {
      id = `${slugify(title)}-${counter}`;
      counter += 1;
    }

    const rawStatus = body.registrationStatus;
    const registrationStatus = ["upcoming", "open", "closed"].includes(rawStatus)
      ? rawStatus
      : body.isOpen === false
        ? "closed"
        : "open";

    const created = await Event.create({
      id,
      title,
      date: String(body.date || "").trim(),
      venue: String(body.venue || "").trim(),
      image: String(body.image || "").trim(),
      image2: String(body.image2 || "").trim(),
      description: String(body.description || "").trim(),
      teamSize: String(body.teamSize || "").trim(),
      EventCoordinatorName: String(body.EventCoordinatorName || "").trim(),
      EventCoordinatorNumber: String(body.EventCoordinatorNumber || "").trim(),
      entryFee: String(body.entryFee || "").trim(),
      qrImage: String(body.qrImage || "").trim(),
      upiId: String(body.upiId || "").trim(),
      rulebookUrl: String(body.rulebookUrl || "").trim(),
      rulebookName: String(body.rulebookName || "").trim(),
      whatsappLink: String(body.whatsappLink || "").trim(),
      isOpen: registrationStatus === "open",
      registrationStatus,
      maxRegistrations: Math.max(
        0,
        parseInt(body.maxRegistrations, 10) || 0,
      ),
      notStartedTitle: String(body.notStartedTitle || "").trim(),
      notStartedMessage: String(body.notStartedMessage || "").trim(),
      closedTitle: String(body.closedTitle || "").trim(),
      closedMessage: String(body.closedMessage || "").trim(),
      showWinners: Boolean(body.showWinners),
      winners: body.winners && typeof body.winners === "object"
        ? body.winners
        : {
            first: { teamName: "", members: "", prize: "" },
            second: { teamName: "", members: "", prize: "" },
            third: { teamName: "", members: "", prize: "" },
            note: "",
          },
      prize: body.prize && typeof body.prize === "object" ? body.prize : {},
      fields: Array.isArray(body.fields) ? body.fields : [],
    });

    return res.status(201).json(stripMongoMeta(created));
  } catch (err) {
    return next(err);
  }
});

app.put("/api/events/:id", requireAdminOrEventCoordinator, async (req, res, next) => {
  try {
    const body = req.body || {};
    const update = {};
    const allowedKeys = [
      "title",
      "date",
      "venue",
      "image",
      "image2",
      "description",
      "teamSize",
      "EventCoordinatorName",
      "EventCoordinatorNumber",
      "entryFee",
      "qrImage",
      "upiId",
      "rulebookUrl",
      "rulebookName",
      "whatsappLink",
      "isOpen",
      "registrationStatus",
      "maxRegistrations",
      "notStartedTitle",
      "notStartedMessage",
      "closedTitle",
      "closedMessage",
      "showWinners",
      "showScoreList",
      "winners",
      "prize",
      "fields",
    ];
    for (const key of allowedKeys) {
      if (key in body) update[key] = body[key];
    }

    if ("maxRegistrations" in update) {
      update.maxRegistrations = Math.max(
        0,
        parseInt(update.maxRegistrations, 10) || 0,
      );
    }

    if ("registrationStatus" in update) {
      if (!["upcoming", "open", "closed"].includes(update.registrationStatus)) {
        return res.status(400).json({ error: "Invalid registration status." });
      }
      update.isOpen = update.registrationStatus === "open";
    } else if ("isOpen" in update) {
      update.registrationStatus = update.isOpen ? "open" : "closed";
    }

    if ("maxRegistrations" in update && update.maxRegistrations > 0) {
      const currentCount = await Registration.countDocuments({
        eventId: req.params.id,
      });
      if (currentCount >= update.maxRegistrations) {
        update.registrationStatus = "closed";
        update.isOpen = false;
      }
    }

    const updated = await Event.findOneAndUpdate(
      { id: req.params.id },
      { $set: update },
      { new: true, runValidators: true },
    ).lean();

    if (!updated) {
      return res.status(404).json({ error: "Event not found." });
    }
    return res.json(stripMongoMeta(updated));
  } catch (err) {
    return next(err);
  }
});

app.delete("/api/events/:id", requireAdminAuth, async (req, res, next) => {
  try {
    const deleted = await Event.findOneAndDelete({ id: req.params.id }).lean();
    if (!deleted) {
      return res.status(404).json({ error: "Event not found." });
    }
    return res.json({ ok: true, id: req.params.id });
  } catch (err) {
    return next(err);
  }
});

app.post("/api/events/reset", requireAdminAuth, async (_req, res, next) => {
  try {
    await Event.deleteMany({});
    const inserted = await Event.insertMany(DEFAULT_EVENTS);
    res.json(inserted.map(stripMongoMeta));
  } catch (err) {
    next(err);
  }
});

// ==================== REGISTRATIONS ====================
// Public: submit a registration form for an event
app.post("/api/registrations", async (req, res, next) => {
  try {
    const eventId = String(req.body?.eventId || "").trim();
    const rawData = req.body?.data;
    if (!eventId || !rawData || typeof rawData !== "object") {
      return res
        .status(400)
        .json({ error: "eventId and form data are required." });
    }

    const evt = await Event.findOne({ id: eventId }).lean();
    if (!evt) {
      return res.status(404).json({ error: "Event not found." });
    }
    const regStatus =
      evt.registrationStatus || (evt.isOpen === false ? "closed" : "open");
    if (regStatus === "upcoming") {
      return res.status(403).json({
        error: "Registration has not started yet for this event.",
      });
    }
    if (regStatus === "closed" || evt.isOpen === false) {
      return res
        .status(403)
        .json({ error: "Registrations for this event are currently closed." });
    }

    const maxRegs = Number(evt.maxRegistrations) || 0;
    let currentCount = 0;
    if (maxRegs > 0) {
      currentCount = await Registration.countDocuments({ eventId: evt.id });
      if (currentCount >= maxRegs) {
        await Event.updateOne(
          { id: evt.id },
          { $set: { registrationStatus: "closed", isOpen: false } },
        );
        return res.status(403).json({
          error: "Registrations for this event are full and now closed.",
        });
      }
    }

    // Validate required fields server-side
    const cleanData = {};
    for (const [k, v] of Object.entries(rawData)) {
      cleanData[k] = String(v ?? "").trim();
    }
    for (const field of evt.fields || []) {
      if (field.required && !cleanData[field.id]) {
        return res
          .status(400)
          .json({ error: `${field.label} is required.` });
      }
    }

    let regId = generateRegistrationId(evt.title);
    while (await Registration.exists({ id: regId })) {
      regId = generateRegistrationId(evt.title);
    }

    const created = await Registration.create({
      id: regId,
      eventId: evt.id,
      eventTitle: evt.title,
      submittedAt: new Date().toISOString(),
      status: "Pending",
      data: cleanData,
    });

    if (maxRegs > 0 && currentCount + 1 >= maxRegs) {
      await Event.updateOne(
        { id: evt.id },
        { $set: { registrationStatus: "closed", isOpen: false } },
      );
    }

    return res.status(201).json(stripMongoMeta(created));
  } catch (err) {
    return next(err);
  }
});

// Coordinator or Admin: update event registration status & custom status page messages
app.patch(
  "/api/events/:id/status",
  requireAdminOrEventCoordinator,
  async (req, res, next) => {
    try {
      const body = req.body || {};
      const update = {};
      if ("registrationStatus" in body) {
        if (
          !["upcoming", "open", "closed"].includes(body.registrationStatus)
        ) {
          return res
            .status(400)
            .json({ error: "Invalid registration status." });
        }
        update.registrationStatus = body.registrationStatus;
        update.isOpen = body.registrationStatus === "open";
      }
      for (const key of [
        "notStartedTitle",
        "notStartedMessage",
        "closedTitle",
        "closedMessage",
      ]) {
        if (key in body) update[key] = String(body[key] || "").trim();
      }

      const updated = await Event.findOneAndUpdate(
        { id: req.params.id },
        { $set: update },
        { new: true, runValidators: true },
      ).lean();
      if (!updated) {
        return res.status(404).json({ error: "Event not found." });
      }
      return res.json(stripMongoMeta(updated));
    } catch (err) {
      return next(err);
    }
  },
);

// Coordinator or Admin: update winning team info & toggle visibility on event page
app.patch(
  "/api/events/:id/winners",
  requireAdminOrEventCoordinator,
  async (req, res, next) => {
    try {
      const body = req.body || {};
      const cleanSlot = (slot) => ({
        teamName: String(slot?.teamName || "").trim(),
        members: String(slot?.members || "").trim(),
        prize: String(slot?.prize || "").trim(),
      });
      const cleanValues = (raw) => {
        if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
        const out = {};
        for (const [k, v] of Object.entries(raw)) {
          const key = String(k || "").trim();
          if (!key) continue;
          out[key] = String(v ?? "").trim();
        }
        return out;
      };
      const columns = Array.isArray(body.winners?.columns)
        ? body.winners.columns
            .map((col) => ({
              key: String(col?.key || "").trim(),
              label: String(col?.label || "").trim(),
            }))
            .filter((col) => col.key && col.label)
        : undefined;
      const standings = Array.isArray(body.winners?.standings)
        ? body.winners.standings
            .map((row) => ({
              teamName: String(row?.teamName || "").trim(),
              points: String(row?.points ?? "").trim(),
              kills: String(row?.kills ?? "").trim(),
              group: String(row?.group || "").trim(),
              values: cleanValues(row?.values),
            }))
            .filter(
              (row) =>
                row.teamName ||
                row.points ||
                row.kills ||
                Object.values(row.values).some(Boolean),
            )
        : [];
      const winners = {
        first: cleanSlot(body.winners?.first),
        second: cleanSlot(body.winners?.second),
        third: cleanSlot(body.winners?.third),
        note: String(body.winners?.note || "").trim(),
        ...(columns && columns.length > 0 ? { columns } : {}),
        standings,
      };
      const showScoreList = Boolean(body.showScoreList);
      const showWinners = showScoreList ? false : Boolean(body.showWinners);

      const updated = await Event.findOneAndUpdate(
        { id: req.params.id },
        { $set: { showWinners, showScoreList, winners } },
        { new: true, runValidators: true },
      ).lean();
      if (!updated) {
        return res.status(404).json({ error: "Event not found." });
      }
      const scoreGroups = await syncScoreGroupsForEvent(
        req.params.id,
        standings,
      );
      return res.json(stripMongoMeta({ ...updated, scoreGroups }));
    } catch (err) {
      return next(err);
    }
  },
);

async function syncScoreGroupsForEvent(eventId, standings) {
  await ScoreGroup.deleteMany({ eventId });
  const grouped = new Map();
  for (const row of standings || []) {
    const groupName = String(row?.group || "").trim();
    const teamName = String(row?.teamName || "").trim();
    if (!groupName) continue;
    if (!grouped.has(groupName)) grouped.set(groupName, []);
    if (teamName) grouped.get(groupName).push(teamName);
  }
  if (grouped.size === 0) return [];
  const docs = Array.from(grouped.entries()).map(([name, teams], idx) => ({
    eventId,
    name,
    teams,
    order: idx,
  }));
  const inserted = await ScoreGroup.insertMany(docs);
  return inserted.map(stripMongoMeta);
}

// Public: get score groups for an event
app.get("/api/events/:id/groups", async (req, res, next) => {
  try {
    const groups = await ScoreGroup.find({ eventId: req.params.id })
      .sort({ order: 1, createdAt: 1 })
      .lean();
    res.json(groups.map(stripMongoMeta));
  } catch (err) {
    next(err);
  }
});

// Coordinator or Admin: save/replace score groups in ScoreGroup collection
app.put(
  "/api/events/:id/groups",
  requireAdminOrEventCoordinator,
  async (req, res, next) => {
    try {
      const evt = await Event.findOne({ id: req.params.id }).lean();
      if (!evt) {
        return res.status(404).json({ error: "Event not found." });
      }

      const incomingStandings = Array.isArray(req.body?.standings)
        ? req.body.standings
        : null;
      let scoreGroups = [];

      if (incomingStandings) {
        const cleanStandings = incomingStandings.map((row) => ({
          teamName: String(row?.teamName || "").trim(),
          points: String(row?.points ?? "").trim(),
          kills: String(row?.kills ?? "").trim(),
          group: String(row?.group || "").trim(),
          values:
            row?.values &&
            typeof row.values === "object" &&
            !Array.isArray(row.values)
              ? Object.fromEntries(
                  Object.entries(row.values)
                    .filter(([k]) => String(k || "").trim())
                    .map(([k, v]) => [String(k).trim(), String(v ?? "").trim()]),
                )
              : {},
        }));
        await Event.updateOne(
          { id: req.params.id },
          { $set: { "winners.standings": cleanStandings } },
        );
        scoreGroups = await syncScoreGroupsForEvent(
          req.params.id,
          cleanStandings,
        );
      } else {
        const rawGroups = Array.isArray(req.body?.groups)
          ? req.body.groups
          : [];
        await ScoreGroup.deleteMany({ eventId: req.params.id });
        const docs = rawGroups
          .map((g, idx) => ({
            eventId: req.params.id,
            name: String(g?.name || "").trim(),
            teams: Array.isArray(g?.teams)
              ? g.teams.map((t) => String(t || "").trim()).filter(Boolean)
              : [],
            order: idx,
          }))
          .filter((g) => g.name);
        if (docs.length > 0) {
          const inserted = await ScoreGroup.insertMany(docs);
          scoreGroups = inserted.map(stripMongoMeta);
        }
      }

      return res.json({ ok: true, scoreGroups });
    } catch (err) {
      return next(err);
    }
  },
);

// Coordinator or Admin: delete all score groups for an event
app.delete(
  "/api/events/:id/groups",
  requireAdminOrEventCoordinator,
  async (req, res, next) => {
    try {
      await ScoreGroup.deleteMany({ eventId: req.params.id });
      const evt = await Event.findOne({ id: req.params.id }).lean();
      if (evt && Array.isArray(evt.winners?.standings)) {
        const cleared = evt.winners.standings.map((row) => ({
          ...row,
          group: "",
        }));
        await Event.updateOne(
          { id: req.params.id },
          { $set: { "winners.standings": cleared } },
        );
      }
      return res.json({ ok: true, scoreGroups: [] });
    } catch (err) {
      return next(err);
    }
  },
);

// Admin: list registrations (Coordinator: strictly scoped to their assigned event ONLY)
app.get("/api/registrations", requireAuth, async (req, res, next) => {
  try {
    const filter = {};
    if (req.user.role === "coordinator") {
      filter.eventId = req.user.eventId;
    } else if (req.query.eventId && req.query.eventId !== "all") {
      filter.eventId = String(req.query.eventId);
    }
    const list = await Registration.find(filter)
      .sort({ createdAt: -1 })
      .lean();
    res.json(list.map(stripMongoMeta));
  } catch (err) {
    next(err);
  }
});

// Admin: update status
app.patch(
  "/api/registrations/:id/status",
  requireAdminAuth,
  async (req, res, next) => {
    try {
      const status = String(req.body?.status || "");
      if (!["Pending", "Verified", "Rejected"].includes(status)) {
        return res.status(400).json({ error: "Invalid status value." });
      }
      const updated = await Registration.findOneAndUpdate(
        { id: req.params.id },
        { $set: { status } },
        { new: true },
      ).lean();
      if (!updated) {
        return res.status(404).json({ error: "Registration not found." });
      }
      return res.json(stripMongoMeta(updated));
    } catch (err) {
      return next(err);
    }
  },
);

// Admin: delete single registration
app.delete(
  "/api/registrations/:id",
  requireAdminAuth,
  async (req, res, next) => {
    try {
      const deleted = await Registration.findOneAndDelete({
        id: req.params.id,
      }).lean();
      if (!deleted) {
        return res.status(404).json({ error: "Registration not found." });
      }
      return res.json({ ok: true, id: req.params.id });
    } catch (err) {
      return next(err);
    }
  },
);

// Admin: clear all registrations
app.delete("/api/registrations", requireAdminAuth, async (_req, res, next) => {
  try {
    await Registration.deleteMany({});
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// Admin: import JSON backup
app.post("/api/backup/import", requireAdminAuth, async (req, res, next) => {
  try {
    const incomingEvents = req.body?.events;
    const incomingRegs = req.body?.registrations;
    if (!Array.isArray(incomingEvents) || !Array.isArray(incomingRegs)) {
      return res.status(400).json({ error: "Invalid backup format." });
    }

    if (incomingEvents.length > 0) {
      const evOps = incomingEvents.map((ev) => ({
        updateOne: {
          filter: { id: ev.id },
          update: { $set: stripMongoMeta(ev) },
          upsert: true,
        },
      }));
      await Event.bulkWrite(evOps);
    }

    if (incomingRegs.length > 0) {
      const regOps = incomingRegs.map((r) => ({
        updateOne: {
          filter: { id: r.id },
          update: { $set: stripMongoMeta(r) },
          upsert: true,
        },
      }));
      await Registration.bulkWrite(regOps);
    }

    const events = await Event.find().sort({ createdAt: 1 }).lean();
    const registrations = await Registration.find()
      .sort({ createdAt: -1 })
      .lean();
    return res.json({
      events: events.map(stripMongoMeta),
      registrations: registrations.map(stripMongoMeta),
    });
  } catch (err) {
    return next(err);
  }
});

// ==================== ERROR HANDLER ====================
app.use((err, _req, res, _next) => {
  console.error("API error:", err);
  if (err?.type === "entity.too.large") {
    return res
      .status(413)
      .json({ error: "Payload too large. Please upload a smaller image." });
  }
  return res.status(500).json({ error: err?.message || "Internal server error." });
});

// ==================== START SERVER ====================
async function start() {
  try {
    await mongoose.connect(MONGO_URI);
    console.log(`MongoDB connected`);
    await ensureSeeded();
    app.listen(PORT, () => {
      console.log(`CESA backend running`);
      const baseUrl = (
        process.env.RENDER_EXTERNAL_URL ||
        process.env.SELF_URL ||
        `http://127.0.0.1:${PORT}`
      ).replace(/\/+$/, "");
      const healthUrl = `${baseUrl}/api/health`;
      setInterval(async () => {
        try {
          const res = await fetch(healthUrl);
          const data = await res.json();
          console.log("Health check:", res.status, data);
        } catch (err) {
          console.error("Health check error:", err?.message || err);
        }
      }, 5000).unref();
    });
  } catch (err) {
    console.error("Failed to start backend:", err.message);
    process.exit(1);
  }
}

start();
