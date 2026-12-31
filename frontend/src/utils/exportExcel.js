import * as XLSX from "xlsx";
import { API_BASE } from "../data/api";
import { formatTimestamp } from "../data/store";

function formatCellValue(value) {
  if (value == null) return "";
  const str = String(value);
  if (str.startsWith("/api/uploads/")) {
    const origin =
      API_BASE.startsWith("http://") || API_BASE.startsWith("https://")
        ? API_BASE.replace(/\/api\/?$/, "")
        : typeof window !== "undefined"
          ? window.location.origin
          : "";
    return `${origin}${str}`;
  }
  if (str.startsWith("data:image/")) {
    return "[Embedded Image]";
  }
  return str;
}

function sanitizeSheetName(name, fallback = "Sheet") {
  const cleaned = String(name || fallback)
    .replace(/[:\\/?*[\]]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return (cleaned || fallback).slice(0, 31);
}

function sanitizeFileName(name) {
  return (
    String(name || "CESA_Registrations")
      .replace(/[^a-zA-Z0-9_-]+/g, "_")
      .replace(/^_+|_+$/g, "") || "CESA_Registrations"
  );
}

function todayStamp() {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function computeColumnWidths(rows, headers) {
  return headers.map((header) => {
    let maxLen = String(header).length;
    for (const row of rows) {
      const val = row[header];
      const len = val == null ? 0 : String(val).length;
      if (len > maxLen) maxLen = len;
    }
    return { wch: Math.min(Math.max(maxLen + 3, 12), 45) };
  });
}

function buildRowsForEvent(event, eventRegistrations) {
  const fieldList = Array.isArray(event?.fields) ? event.fields : [];
  const knownIds = new Set(fieldList.map((f) => f.id));

  // Collect any extra keys stored on older registrations so no data is lost
  const extraKeys = [];
  const seenExtra = new Set();
  for (const reg of eventRegistrations) {
    const data = reg.data || {};
    for (const key of Object.keys(data)) {
      if (!knownIds.has(key) && !seenExtra.has(key)) {
        seenExtra.add(key);
        extraKeys.push(key);
      }
    }
  }

  const headers = [
    "Registration ID",
    "Event",
    "Submitted At",
    ...fieldList.map((f) => f.label),
    ...extraKeys,
  ];

  const rows = eventRegistrations.map((reg) => {
    const row = {
      "Registration ID": reg.id,
      Event: event?.title || reg.eventTitle || reg.eventId,
      "Submitted At": formatTimestamp(reg.submittedAt),
    };

    const data = reg.data || {};
    for (const field of fieldList) {
      row[field.label] = formatCellValue(data[field.id]);
    }
    for (const key of extraKeys) {
      row[key] = formatCellValue(data[key]);
    }
    return row;
  });

  return { headers, rows };
}

function makeWorksheet(headers, rows) {
  const worksheet =
    rows.length > 0
      ? XLSX.utils.json_to_sheet(rows, { header: headers })
      : XLSX.utils.aoa_to_sheet([headers]);
  worksheet["!cols"] = computeColumnWidths(rows, headers);
  return worksheet;
}

export function exportEventToExcel(event, registrations) {
  const eventRegs = registrations.filter((r) => r.eventId === event.id);
  const { headers, rows } = buildRowsForEvent(event, eventRegs);

  const workbook = XLSX.utils.book_new();
  const sheetName = sanitizeSheetName(event.title, "Registrations");
  const ws = makeWorksheet(headers, rows);
  XLSX.utils.book_append_sheet(workbook, ws, sheetName);

  const fileName = `${sanitizeFileName(event.title)}_Registrations_${todayStamp()}.xlsx`;
  XLSX.writeFile(workbook, fileName);
}

export function exportAllEventsToExcel(events, registrations) {
  const workbook = XLSX.utils.book_new();

  // Summary sheet
  const summaryHeaders = [
    "Event",
    "Date",
    "Venue",
    "Entry Fee",
    "Event Status",
    "Total Registrations",
  ];
  const summaryRows = events.map((evt) => {
    const evtRegs = registrations.filter((r) => r.eventId === evt.id);
    const regStatus =
      evt.registrationStatus || (evt.isOpen === false ? "closed" : "open");
    return {
      Event: evt.title,
      Date: evt.date || "-",
      Venue: evt.venue || "-",
      "Entry Fee": evt.entryFee || "-",
      "Event Status":
        regStatus === "upcoming"
          ? "Not Started"
          : regStatus === "closed"
            ? "Closed"
            : "Open",
      "Total Registrations": evtRegs.length,
    };
  });
  const summaryWs = makeWorksheet(summaryHeaders, summaryRows);
  XLSX.utils.book_append_sheet(workbook, summaryWs, "Summary");

  // One sheet per event with unique sheet names
  const usedNames = new Set(["Summary"]);
  for (const evt of events) {
    const evtRegs = registrations.filter((r) => r.eventId === evt.id);
    const { headers, rows } = buildRowsForEvent(evt, evtRegs);
    let baseName = sanitizeSheetName(evt.title, "Event");
    let sheetName = baseName;
    let counter = 2;
    while (usedNames.has(sheetName)) {
      const suffix = ` ${counter}`;
      sheetName = baseName.slice(0, 31 - suffix.length) + suffix;
      counter += 1;
    }
    usedNames.add(sheetName);
    XLSX.utils.book_append_sheet(
      workbook,
      makeWorksheet(headers, rows),
      sheetName,
    );
  }

  // Also add an "All Submissions" flat sheet for convenience if any registrations exist
  const flatHeaders = [
    "Registration ID",
    "Event",
    "Submitted At",
    "Details",
  ];
  const eventMap = new Map(events.map((e) => [e.id, e]));
  const flatRows = registrations.map((reg) => {
    const evt = eventMap.get(reg.eventId);
    const labelMap = new Map((evt?.fields || []).map((f) => [f.id, f.label]));
    const summaryText = Object.entries(reg.data || {})
      .map(([k, v]) => `${labelMap.get(k) || k}: ${formatCellValue(v)}`)
      .join(" | ");
    return {
      "Registration ID": reg.id,
      Event: evt?.title || reg.eventTitle || reg.eventId,
      "Submitted At": formatTimestamp(reg.submittedAt),
      Details: summaryText,
    };
  });
  XLSX.utils.book_append_sheet(
    workbook,
    makeWorksheet(flatHeaders, flatRows),
    "All Submissions",
  );

  const fileName = `CESA_2026_All_Registrations_${todayStamp()}.xlsx`;
  XLSX.writeFile(workbook, fileName);
}
