export function createStarterFields() {
  return [
    {
      id: "full_name",
      label: "Participant / Leader Name",
      type: "text",
      placeholder: "Enter full name",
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
      id: "team_members",
      label: "Team Name & Member Names (if team event)",
      type: "textarea",
      placeholder: "Optional: list teammate names",
      required: false,
    },
    {
      id: "payment_screenshot",
      label: "Payment Screenshot / Proof Image",
      type: "image",
      placeholder: "Upload payment screenshot (PNG/JPG/WebP)",
      required: false,
    },
  ];
}

export function slugify(text) {
  return (
    String(text || "")
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || `event-${Date.now()}`
  );
}

export function compressImageToDataUrl(file, maxSize = 640, quality = 0.85) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith("image/")) {
      reject(new Error("Please select a valid image file (PNG, JPG, WebP)."));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Failed to read the image file."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Invalid or unsupported image."));
      img.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        const pngUrl = canvas.toDataURL("image/png");
        if (pngUrl.length <= 220_000) {
          resolve(pngUrl);
        } else {
          resolve(canvas.toDataURL("image/jpeg", quality));
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function formatTimestamp(isoString) {
  if (!isoString) return "";
  try {
    return new Date(isoString).toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return isoString;
  }
}

export const DEFAULT_SCORE_COLUMNS = [
  { key: "teamName", label: "Team Name" },
  { key: "points", label: "Points" },
  { key: "kills", label: "Kills" },
];

export function getScoreCellValue(row, key) {
  if (!row) return "";
  if (key === "teamName") return row.teamName || "";
  if (key === "points") return row.points || "";
  if (key === "kills") return row.kills || "";
  return row.values?.[key] || "";
}

export function createEmptyWinners() {
  return {
    first: { teamName: "", members: "", prize: "" },
    second: { teamName: "", members: "", prize: "" },
    third: { teamName: "", members: "", prize: "" },
    note: "",
    columns: DEFAULT_SCORE_COLUMNS.map((c) => ({ ...c })),
    standings: [],
  };
}

export function hasWinnersData(event) {
  if (!event?.showWinners || !event?.winners) return false;
  const w = event.winners;
  const hasPodium = Boolean(
    w.first?.teamName?.trim() ||
      w.second?.teamName?.trim() ||
      w.third?.teamName?.trim(),
  );
  const hasStandings =
    Array.isArray(w.standings) &&
    w.standings.some((row) => row?.teamName?.trim());
  return hasPodium || hasStandings;
}

export function extractRegisteredTeamNames(event, registrations = []) {
  if (!event || !Array.isArray(registrations) || registrations.length === 0) {
    return [];
  }
  const fields = Array.isArray(event.fields) ? event.fields : [];
  const teamField =
    fields.find(
      (f) => f.type !== "image" && /team/i.test(`${f.id} ${f.label}`),
    ) ||
    fields.find(
      (f) =>
        f.type !== "image" && /name|leader|squad|player/i.test(`${f.id} ${f.label}`),
    ) ||
    fields.find((f) => f.type === "text");

  const seen = new Set();
  const names = [];
  for (const reg of registrations) {
    const data = reg?.data || {};
    let raw = teamField ? data[teamField.id] : "";
    if (!raw || typeof raw !== "string") {
      raw =
        Object.values(data).find(
          (v) =>
            typeof v === "string" &&
            v.trim() &&
            !v.startsWith("/api/uploads/") &&
            !v.startsWith("data:image/"),
        ) || "";
    }
    const clean = String(raw).trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      names.push(clean);
    }
  }
  return names;
}
