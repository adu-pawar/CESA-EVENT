import FFscore from "../imgs/ffscore.jpg";
import { DEFAULT_SCORE_COLUMNS } from "./store";

export const API_BASE = import.meta.env.VITE_API_URL || "https://cesa-event.onrender.com/api";
const TOKEN_KEY = "cesa_auth_token_v1";

export function getAuthToken() {
  return sessionStorage.getItem(TOKEN_KEY) || "";
}

export function setAuthToken(token) {
  if (token) {
    sessionStorage.setItem(TOKEN_KEY, token);
  } else {
    sessionStorage.removeItem(TOKEN_KEY);
  }
}

// Keep aliases for minimal churn across components
export const getAdminToken = getAuthToken;
export const setAdminToken = setAuthToken;

function normalizeWinners(raw) {
  const slot = (s) => ({
    teamName: String(s?.teamName || ""),
    members: String(s?.members || ""),
    prize: String(s?.prize || ""),
  });
  const columns =
    Array.isArray(raw?.columns) && raw.columns.length > 0
      ? raw.columns
          .map((col) => ({
            key: String(col?.key || "").trim(),
            label: String(col?.label || "").trim(),
          }))
          .filter((col) => col.key && col.label)
      : DEFAULT_SCORE_COLUMNS.map((c) => ({ ...c }));
  const standings = Array.isArray(raw?.standings)
    ? raw.standings.map((row) => ({
        teamName: String(row?.teamName || ""),
        points: String(row?.points ?? ""),
        kills: String(row?.kills ?? ""),
        group: String(row?.group || ""),
        values:
          row?.values &&
          typeof row.values === "object" &&
          !Array.isArray(row.values)
            ? Object.fromEntries(
                Object.entries(row.values).map(([k, v]) => [k, String(v ?? "")]),
              )
            : {},
      }))
    : [];
  return {
    first: slot(raw?.first),
    second: slot(raw?.second),
    third: slot(raw?.third),
    note: String(raw?.note || ""),
    columns:
      columns.length > 0
        ? columns
        : DEFAULT_SCORE_COLUMNS.map((c) => ({ ...c })),
    standings,
  };
}

function hydrateEvent(evt) {
  const registrationStatus = ["upcoming", "open", "closed"].includes(
    evt?.registrationStatus,
  )
    ? evt.registrationStatus
    : evt?.isOpen === false
      ? "closed"
      : "open";
  const hydrated = {
    qrImage: "",
    upiId: "",
    rulebookUrl: "",
    rulebookName: "",
    whatsappLink: "",
    notStartedTitle: "",
    notStartedMessage: "",
    closedTitle: "",
    closedMessage: "",
    showWinners: false,
    showScoreList: false,
    isOpen: registrationStatus === "open",
    registrationStatus,
    maxRegistrations: 0,
    prize: {},
    fields: [],
    ...evt,
    registrationStatus,
    isOpen: registrationStatus === "open",
    maxRegistrations: Math.max(0, Number(evt?.maxRegistrations) || 0),
    scoreGroups: Array.isArray(evt?.scoreGroups) ? evt.scoreGroups : [],
    winners: normalizeWinners(evt?.winners),
  };
  if (hydrated.id === "free-fire" && !hydrated.image2) {
    hydrated.image2 = FFscore;
  }
  return hydrated;
}

async function request(path, { method = "GET", body, auth = false } = {}) {
  const headers = {};
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }
  if (auth) {
    const token = getAdminToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }

  let res;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    const err = new Error(
      "Cannot connect to backend server. Make sure MongoDB and the Express server (npm run server) are running.",
    );
    err.isNetworkError = true;
    throw err;
  }

  let payload = null;
  const contentType = res.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    payload = await res.json();
  }

  if (!res.ok) {
    const err = new Error(
      payload?.error || `Request failed with status ${res.status}`,
    );
    err.status = res.status;
    throw err;
  }

  return payload;
}

// Health
export async function checkHealth() {
  return request("/health");
}

// File Uploads (images & PDF/DOC rulebooks stored directly in MongoDB)
export async function uploadFileApi(dataUrl, filename = "file", purpose = "form") {
  return request("/uploads", {
    method: "POST",
    body: { dataUrl, filename, purpose },
  });
}

export async function uploadImageApi(dataUrl, filename = "image.png", purpose = "form") {
  return uploadFileApi(dataUrl, filename, purpose);
}

export function resolveRulebookUrl(value) {
  const url = resolveMediaUrl(value);
  if (!url) return "";
  if (url.includes("/api/uploads/") && !url.includes("download=")) {
    return `${url}${url.includes("?") ? "&" : "?"}download=1`;
  }
  return url;
}

export function resolveMediaUrl(value) {
  if (!value || typeof value !== "string") return "";
  if (value.startsWith("data:") || value.startsWith("http://") || value.startsWith("https://")) {
    return value;
  }
  if (value.startsWith("/api/")) {
    const base = API_BASE.replace(/\/api\/?$/, "");
    return base ? `${base}${value}` : value;
  }
  return value;
}

export function isImageValue(value) {
  if (!value || typeof value !== "string") return false;
  return (
    value.startsWith("/api/uploads/") ||
    value.startsWith("data:image/") ||
    /\.(png|jpe?g|webp|gif)(\?.*)?$/i.test(value)
  );
}

// Auth (Admin & Coordinator — stored exclusively in MongoDB)
export async function loginUser(username, password) {
  const data = await request("/auth/login", {
    method: "POST",
    body: { username, password },
  });
  setAuthToken(data.token);
  return data;
}

export const loginAdmin = loginUser;

export async function verifySession() {
  if (!getAuthToken()) return null;
  try {
    const data = await request("/auth/verify", { auth: true });
    return data?.user || null;
  } catch {
    setAuthToken("");
    return null;
  }
}

export async function verifyAdminSession() {
  const user = await verifySession();
  return user?.role === "admin";
}

export async function updateAdminCredentialsApi(username, password) {
  const data = await request("/auth/credentials", {
    method: "PUT",
    body: { username, password },
    auth: true,
  });
  if (data.token) setAuthToken(data.token);
  return data;
}

export function logoutUser() {
  setAuthToken("");
}

export const logoutAdmin = logoutUser;

// Coordinators (Admin only)
export async function fetchCoordinatorsApi() {
  return request("/coordinators", { auth: true });
}

export async function createCoordinatorApi(payload) {
  return request("/coordinators", {
    method: "POST",
    body: payload,
    auth: true,
  });
}

export async function updateCoordinatorApi(id, payload) {
  return request(`/coordinators/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: payload,
    auth: true,
  });
}

export async function deleteCoordinatorApi(id) {
  return request(`/coordinators/${encodeURIComponent(id)}`, {
    method: "DELETE",
    auth: true,
  });
}

// Sub-Admins (Admin only)
export async function fetchSubAdminsApi() {
  return request("/subadmins", { auth: true });
}

export async function createSubAdminApi(payload) {
  return request("/subadmins", {
    method: "POST",
    body: payload,
    auth: true,
  });
}

export async function updateSubAdminApi(id, payload) {
  return request(`/subadmins/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: payload,
    auth: true,
  });
}

export async function deleteSubAdminApi(id) {
  return request(`/subadmins/${encodeURIComponent(id)}`, {
    method: "DELETE",
    auth: true,
  });
}

// Coordinator or Admin: update event status & status page text
export async function updateEventStatusApi(eventId, payload) {
  const updated = await request(
    `/events/${encodeURIComponent(eventId)}/status`,
    {
      method: "PATCH",
      body: payload,
      auth: true,
    },
  );
  return hydrateEvent(updated);
}

// Coordinator or Admin: update winning team info
export async function updateEventWinnersApi(eventId, payload) {
  const updated = await request(
    `/events/${encodeURIComponent(eventId)}/winners`,
    {
      method: "PATCH",
      body: payload,
      auth: true,
    },
  );
  return hydrateEvent(updated);
}

// Coordinator or Admin: save/delete score groups in separate ScoreGroup collection
export async function saveEventGroupsApi(eventId, standings) {
  return request(`/events/${encodeURIComponent(eventId)}/groups`, {
    method: "PUT",
    body: { standings },
    auth: true,
  });
}

export async function deleteEventGroupsApi(eventId) {
  return request(`/events/${encodeURIComponent(eventId)}/groups`, {
    method: "DELETE",
    auth: true,
  });
}

// Events (public)
export async function fetchEvents() {
  const data = await request("/events");
  return Array.isArray(data) ? data.map(hydrateEvent) : [];
}

export async function fetchEventStats() {
  return request("/events-stats");
}

const SITE_SETTINGS_KEY = "cesa_site_settings_v1";

export const DEFAULT_EVENT_SCHEDULE = {
  day1Label: "Day 1",
  day1Rows: [],
  day2Label: "Day 2",
  day2Rows: [],
};

export const DEFAULT_SITE_SETTINGS = {
  showScoresNav: true,
  showSubAdminCollection: true,
  showRegistrationTimer: true,
  registrationStartAt: "",
  registrationTimerTitle: "Registration Starts In",
  registrationTimerSubtitle: "Get ready! Event registrations will open soon.",
  registrationOpenTitle: "Registrations Are Now Open!",
  registrationButtonText: "Register Now",
  showRegistrationButtonAfterTimer: true,
  showEventSchedule: true,
  eventSchedule: DEFAULT_EVENT_SCHEDULE,
};

function cleanScheduleRows(rawRows) {
  if (!Array.isArray(rawRows)) return [];
  return rawRows
    .map((r) => ({
      time: String(r?.time || ""),
      event: String(r?.event || ""),
      venue: String(r?.venue || ""),
    }))
    .filter((r) => r.time || r.event || r.venue);
}

function normalizeSiteSettings(raw, base = DEFAULT_SITE_SETTINGS) {
  const baseSched = base.eventSchedule || DEFAULT_EVENT_SCHEDULE;
  const rawSched = raw?.eventSchedule;
  return {
    showScoresNav:
      typeof raw?.showScoresNav === "boolean"
        ? raw.showScoresNav
        : base.showScoresNav,
    showSubAdminCollection:
      typeof raw?.showSubAdminCollection === "boolean"
        ? raw.showSubAdminCollection
        : base.showSubAdminCollection,
    showRegistrationTimer:
      typeof raw?.showRegistrationTimer === "boolean"
        ? raw.showRegistrationTimer
        : base.showRegistrationTimer,
    registrationStartAt:
      typeof raw?.registrationStartAt === "string"
        ? raw.registrationStartAt
        : base.registrationStartAt,
    registrationTimerTitle:
      typeof raw?.registrationTimerTitle === "string" &&
      raw.registrationTimerTitle.trim()
        ? raw.registrationTimerTitle.trim()
        : base.registrationTimerTitle,
    registrationTimerSubtitle:
      typeof raw?.registrationTimerSubtitle === "string" &&
      raw.registrationTimerSubtitle.trim()
        ? raw.registrationTimerSubtitle.trim()
        : base.registrationTimerSubtitle,
    registrationOpenTitle:
      typeof raw?.registrationOpenTitle === "string" &&
      raw.registrationOpenTitle.trim()
        ? raw.registrationOpenTitle.trim()
        : base.registrationOpenTitle,
    registrationButtonText:
      typeof raw?.registrationButtonText === "string" &&
      raw.registrationButtonText.trim()
        ? raw.registrationButtonText.trim()
        : base.registrationButtonText,
    showRegistrationButtonAfterTimer:
      typeof raw?.showRegistrationButtonAfterTimer === "boolean"
        ? raw.showRegistrationButtonAfterTimer
        : base.showRegistrationButtonAfterTimer,
    showEventSchedule:
      typeof raw?.showEventSchedule === "boolean"
        ? raw.showEventSchedule
        : base.showEventSchedule,
    eventSchedule:
      rawSched && typeof rawSched === "object"
        ? {
            day1Label:
              typeof rawSched.day1Label === "string" &&
              rawSched.day1Label.trim()
                ? rawSched.day1Label.trim()
                : baseSched.day1Label,
            day1Rows: Array.isArray(rawSched.day1Rows)
              ? cleanScheduleRows(rawSched.day1Rows)
              : baseSched.day1Rows,
            day2Label:
              typeof rawSched.day2Label === "string" &&
              rawSched.day2Label.trim()
                ? rawSched.day2Label.trim()
                : baseSched.day2Label,
            day2Rows: Array.isArray(rawSched.day2Rows)
              ? cleanScheduleRows(rawSched.day2Rows)
              : baseSched.day2Rows,
          }
        : baseSched,
  };
}

function readCachedSiteSettings() {
  try {
    const raw = localStorage.getItem(SITE_SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SITE_SETTINGS };
    const parsed = JSON.parse(raw);
    return normalizeSiteSettings(parsed, DEFAULT_SITE_SETTINGS);
  } catch {
    return { ...DEFAULT_SITE_SETTINGS };
  }
}

function writeCachedSiteSettings(settings) {
  try {
    localStorage.setItem(SITE_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage errors
  }
}

// Site settings
export async function fetchSiteSettingsApi() {
  const cached = readCachedSiteSettings();
  try {
    const data = await request("/settings");
    const clean = normalizeSiteSettings(data, cached);
    writeCachedSiteSettings(clean);
    return clean;
  } catch {
    return cached;
  }
}

export async function updateSiteSettingsApi(payload) {
  const prev = readCachedSiteSettings();
  const clean = normalizeSiteSettings(payload, prev);
  writeCachedSiteSettings(clean);
  try {
    const data = await request("/settings", {
      method: "PUT",
      body: payload,
      auth: true,
    });
    const serverClean = normalizeSiteSettings(data, clean);
    writeCachedSiteSettings(serverClean);
    return serverClean;
  } catch {
    return clean;
  }
}

// Events (admin)
export async function createEventApi(eventData) {
  const created = await request("/events", {
    method: "POST",
    body: eventData,
    auth: true,
  });
  return hydrateEvent(created);
}

export async function updateEventApi(eventId, patch) {
  const cleanPatch = { ...patch };
  // Never store Vite-resolved local bundle path in MongoDB
  if (eventId === "free-fire" && cleanPatch.image2 === FFscore) {
    cleanPatch.image2 = "";
  }
  const updated = await request(`/events/${encodeURIComponent(eventId)}`, {
    method: "PUT",
    body: cleanPatch,
    auth: true,
  });
  return hydrateEvent(updated);
}

export async function deleteEventApi(eventId) {
  return request(`/events/${encodeURIComponent(eventId)}`, {
    method: "DELETE",
    auth: true,
  });
}

export async function resetEventsApi() {
  const data = await request("/events/reset", {
    method: "POST",
    auth: true,
  });
  return Array.isArray(data) ? data.map(hydrateEvent) : [];
}

// Registrations
export async function submitRegistrationApi(eventId, data) {
  return request("/registrations", {
    method: "POST",
    body: { eventId, data },
  });
}

export async function fetchRegistrationsApi() {
  return request("/registrations", { auth: true });
}

export async function updateRegistrationStatusApi(regId, status) {
  return request(`/registrations/${encodeURIComponent(regId)}/status`, {
    method: "PATCH",
    body: { status },
    auth: true,
  });
}

export async function deleteRegistrationApi(regId) {
  return request(`/registrations/${encodeURIComponent(regId)}`, {
    method: "DELETE",
    auth: true,
  });
}

export async function clearRegistrationsApi() {
  return request("/registrations", {
    method: "DELETE",
    auth: true,
  });
}

export async function importBackupApi(events, registrations) {
  const cleanEvents = events.map((ev) => {
    if (ev.id === "free-fire" && ev.image2 === FFscore) {
      return { ...ev, image2: "" };
    }
    return ev;
  });
  const data = await request("/backup/import", {
    method: "POST",
    body: { events: cleanEvents, registrations },
    auth: true,
  });
  return {
    events: (data.events || []).map(hydrateEvent),
    registrations: data.registrations || [],
  };
}
