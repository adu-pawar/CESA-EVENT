import jwt from "jsonwebtoken";
import { Admin } from "../models/Admin.js";
import { Coordinator } from "../models/Coordinator.js";
import { SubAdmin } from "../models/SubAdmin.js";

const getSecret = () =>
  process.env.JWT_SECRET || "cesa-2026-dev-secret-change-in-production";

export function signAuthToken({ id, username, name, role, eventId = null }) {
  return jwt.sign(
    { sub: String(id), username, name: name || username, role, eventId },
    getSecret(),
    { expiresIn: "24h" },
  );
}

// Keep alias for compatibility
export function signAdminToken(admin) {
  return signAuthToken({
    id: admin._id,
    username: admin.username,
    name: admin.name || "Admin",
    role: "admin",
    eventId: null,
  });
}

// Verifies JWT and loads live user from MongoDB so revoked/reassigned accounts take effect immediately
export async function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization || "";
  if (!authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Authentication required." });
  }
  const token = authHeader.slice(7).trim();
  try {
    const payload = jwt.verify(token, getSecret());
    if (payload.role === "coordinator") {
      const coord = await Coordinator.findById(payload.sub).lean();
      if (!coord) {
        return res
          .status(401)
          .json({ error: "Coordinator account no longer exists." });
      }
      req.user = {
        id: coord._id.toString(),
        username: coord.username,
        name: coord.name,
        role: "coordinator",
        eventId: coord.eventId,
      };
      return next();
    }

    if (payload.role === "subadmin") {
      const subAdmin = await SubAdmin.findById(payload.sub).lean();
      if (!subAdmin) {
        return res
          .status(401)
          .json({ error: "Account no longer exists." });
      }
      req.user = {
        id: subAdmin._id.toString(),
        username: subAdmin.username,
        name: subAdmin.name || "Sub Admin",
        role: "subadmin",
        eventId: null,
      };
      return next();
    }

    const admin = await Admin.findById(payload.sub).lean();
    if (!admin) {
      return res.status(401).json({ error: "Admin account no longer exists." });
    }
    const role = admin.role === "subadmin" ? "subadmin" : "admin";
    req.user = {
      id: admin._id.toString(),
      username: admin.username,
      name: admin.name || (role === "subadmin" ? "Sub Admin" : "Admin"),
      role,
      eventId: null,
    };
    if (role === "admin") {
      req.admin = { sub: req.user.id, username: req.user.username, role: "admin" };
    }
    return next();
  } catch {
    return res
      .status(401)
      .json({ error: "Invalid or expired session. Please sign in again." });
  }
}

export async function requireAdminAuth(req, res, next) {
  return requireAuth(req, res, () => {
    if (req.user?.role !== "admin") {
      return res.status(403).json({ error: "Admin access required." });
    }
    return next();
  });
}

export async function requireAdminOrEventCoordinator(req, res, next) {
  return requireAuth(req, res, () => {
    if (req.user?.role === "admin") return next();
    if (
      req.user?.role === "coordinator" &&
      req.user.eventId === req.params.id
    ) {
      return next();
    }
    return res
      .status(403)
      .json({ error: "You do not have permission to edit this event." });
  });
}
