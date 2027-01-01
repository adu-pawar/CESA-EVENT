import { useEffect, useMemo, useState } from "react";
import {
  createCoordinatorApi,
  createSubAdminApi,
  deleteCoordinatorApi,
  deleteEventGroupsApi,
  deleteSubAdminApi,
  fetchCoordinatorsApi,
  fetchSubAdminsApi,
  getAdminToken,
  isImageValue,
  loginAdmin,
  logoutAdmin,
  resolveMediaUrl,
  resolveRulebookUrl,
  saveEventGroupsApi,
  updateAdminCredentialsApi,
  updateCoordinatorApi,
  updateEventWinnersApi,
  updateSiteSettingsApi,
  updateSubAdminApi,
  uploadFileApi,
  uploadImageApi,
  verifySession,
} from "../data/api";
import {
  compressImageToDataUrl,
  createEmptyWinners,
  createStarterFields,
  DEFAULT_SCORE_COLUMNS,
  extractRegisteredTeamNames,
  formatTimestamp,
  slugify,
} from "../data/store";
import StandingsEditor from "./StandingsEditor";
import WinnersShowcase from "./WinnersShowcase";
import {
  exportAllEventsToExcel,
  exportEventToExcel,
} from "../utils/exportExcel";

const EMPTY_EVENT_DRAFT = {
  id: "",
  title: "",
  date: "",
  venue: "",
  teamSize: "",
  entryFee: "",
  qrImage: "",
  upiId: "",
  rulebookUrl: "",
  rulebookName: "",
  whatsappLink: "",
  image: "",
  image2: "",
  description: "",
  EventCoordinatorName: "",
  EventCoordinatorNumber: "",
  isOpen: true,
  registrationStatus: "open",
  maxRegistrations: "",
  notStartedTitle: "",
  notStartedMessage: "",
  closedTitle: "",
  closedMessage: "",
  prizeFirst: "",
  prizeSecond: "",
  prizeThird: "",
};

const EMPTY_FIELD_DRAFT = {
  label: "",
  type: "text",
  placeholder: "",
  optionsText: "",
  required: true,
};

const FIELD_TYPES = [
  { value: "text", label: "Short Text" },
  { value: "email", label: "Email" },
  { value: "tel", label: "Phone / WhatsApp" },
  { value: "number", label: "Number" },
  { value: "select", label: "Dropdown Select" },
  { value: "textarea", label: "Long Text (Textarea)" },
  { value: "image", label: "Image Upload (stored in MongoDB)" },
];

function parseEntryFeeAmount(entryFee) {
  const raw = String(entryFee || "").trim();
  if (!raw || /\bfree\b/i.test(raw)) return 0;
  const match = raw.replace(/,/g, "").match(/\d+(?:\.\d+)?/);
  return match ? Number(match[0]) : 0;
}

function formatCurrencyINR(amount) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(amount || 0);
}

export default function AdminDashboard({
  events,
  registrations,
  siteSettings = { showScoresNav: true, showSubAdminCollection: true },
  onSiteSettingsUpdated,
  apiError = "",
  onCreateEvent,
  onUpdateEvent,
  onDeleteEvent,
  onDeleteRegistration,
  onClearRegistrations,
  onImportBackup,
  onResetEvents,
  onRefreshData,
  onRefreshRegistrations,
  onNavigate,
}) {
  const [authed, setAuthed] = useState(Boolean(getAdminToken()));
  const [userRole, setUserRole] = useState("admin");
  const isSubAdmin = userRole === "subadmin";
  const showCollection = !isSubAdmin || siteSettings.showSubAdminCollection !== false;
  const [checkingAuth, setCheckingAuth] = useState(Boolean(getAdminToken()));
  const [loginUser, setLoginUser] = useState("");
  const [loginPass, setLoginPass] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [loginError, setLoginError] = useState("");
  const [loggingIn, setLoggingIn] = useState(false);
  const [busySaving, setBusySaving] = useState(false);

  const [activeTab, setActiveTab] = useState("overview");
  const [filterEventId, setFilterEventId] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [viewingReg, setViewingReg] = useState(null);
  const [lightboxImg, setLightboxImg] = useState(null);
  const [toast, setToast] = useState("");

  // Event modal state
  const [editingEventId, setEditingEventId] = useState(null); // null = closed, "__new__" = create, else event.id
  const [eventDraft, setEventDraft] = useState(EMPTY_EVENT_DRAFT);
  const [qrUploading, setQrUploading] = useState(false);
  const [rulebookUploading, setRulebookUploading] = useState(false);

  // Quick QR modal state
  const [qrModalEventId, setQrModalEventId] = useState(null);
  const [qrModalImage, setQrModalImage] = useState("");
  const [qrModalUpi, setQrModalUpi] = useState("");

  // Quick Status Page Editor modal state
  const [statusModalEventId, setStatusModalEventId] = useState(null);
  const [statusDraft, setStatusDraft] = useState({
    registrationStatus: "open",
    notStartedTitle: "",
    notStartedMessage: "",
    closedTitle: "",
    closedMessage: "",
  });

  // Winners modal state
  const [winnersTabEventId, setWinnersTabEventId] = useState("");
  const [winnersModalEventId, setWinnersModalEventId] = useState(null);
  const [winnersDraft, setWinnersDraft] = useState({
    showWinners: false,
    showScoreList: false,
    winners: createEmptyWinners(),
  });
  const [winnersMode, setWinnersMode] = useState("winner");

  // Coordinators state (stored in MongoDB)
  const [coordinators, setCoordinators] = useState([]);
  const [coordLoading, setCoordLoading] = useState(false);
  const [coordEditId, setCoordEditId] = useState(null);
  const [coordDraft, setCoordDraft] = useState({
    name: "",
    username: "",
    password: "",
    eventId: "",
  });

  // Sub-admin accounts state (stored in MongoDB, managed by main admin)
  const [subAdmins, setSubAdmins] = useState([]);
  const [subAdminLoading, setSubAdminLoading] = useState(false);
  const [subAdminEditId, setSubAdminEditId] = useState(null);

  // Registration countdown timer settings draft
  const toLocalInputVal = (iso) => {
    if (!iso) return "";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };
  const [timerDraft, setTimerDraft] = useState(() => ({
    showRegistrationTimer: siteSettings?.showRegistrationTimer !== false,
    registrationStartLocal: toLocalInputVal(siteSettings?.registrationStartAt),
    registrationTimerTitle:
      siteSettings?.registrationTimerTitle || "Registration Starts In",
    registrationTimerSubtitle:
      siteSettings?.registrationTimerSubtitle ||
      "Get ready! Event registrations will open soon.",
    registrationOpenTitle:
      siteSettings?.registrationOpenTitle || "Registrations Are Now Open!",
    registrationButtonText:
      siteSettings?.registrationButtonText || "Register Now",
    showRegistrationButtonAfterTimer:
      siteSettings?.showRegistrationButtonAfterTimer !== false,
  }));

  useEffect(() => {
    setTimerDraft({
      showRegistrationTimer: siteSettings?.showRegistrationTimer !== false,
      registrationStartLocal: toLocalInputVal(
        siteSettings?.registrationStartAt,
      ),
      registrationTimerTitle:
        siteSettings?.registrationTimerTitle || "Registration Starts In",
      registrationTimerSubtitle:
        siteSettings?.registrationTimerSubtitle ||
        "Get ready! Event registrations will open soon.",
      registrationOpenTitle:
        siteSettings?.registrationOpenTitle || "Registrations Are Now Open!",
      registrationButtonText:
        siteSettings?.registrationButtonText || "Register Now",
      showRegistrationButtonAfterTimer:
        siteSettings?.showRegistrationButtonAfterTimer !== false,
    });
    setScheduleDraft({
      showEventSchedule: siteSettings?.showEventSchedule !== false,
      day1Label: siteSettings?.eventSchedule?.day1Label || "Day 1",
      day1Rows: Array.isArray(siteSettings?.eventSchedule?.day1Rows)
        ? siteSettings.eventSchedule.day1Rows.map((r) => ({ ...r }))
        : [],
      day2Label: siteSettings?.eventSchedule?.day2Label || "Day 2",
      day2Rows: Array.isArray(siteSettings?.eventSchedule?.day2Rows)
        ? siteSettings.eventSchedule.day2Rows.map((r) => ({ ...r }))
        : [],
    });
  }, [siteSettings]);

  const [scheduleEditDay, setScheduleEditDay] = useState("day1");
  const [scheduleDraft, setScheduleDraft] = useState(() => ({
    showEventSchedule: siteSettings?.showEventSchedule !== false,
    day1Label: siteSettings?.eventSchedule?.day1Label || "Day 1",
    day1Rows: Array.isArray(siteSettings?.eventSchedule?.day1Rows)
      ? siteSettings.eventSchedule.day1Rows.map((r) => ({ ...r }))
      : [],
    day2Label: siteSettings?.eventSchedule?.day2Label || "Day 2",
    day2Rows: Array.isArray(siteSettings?.eventSchedule?.day2Rows)
      ? siteSettings.eventSchedule.day2Rows.map((r) => ({ ...r }))
      : [],
  }));
  const [subAdminError, setSubAdminError] = useState("");
  const [subAdminDraft, setSubAdminDraft] = useState({
    name: "",
    username: "",
    password: "",
  });

  // Form builder state
  const [builderEventId, setBuilderEventId] = useState(null);
  const [fieldDraft, setFieldDraft] = useState(EMPTY_FIELD_DRAFT);
  const [editingFieldId, setEditingFieldId] = useState(null);

  // Settings state
  const [credUser, setCredUser] = useState("");
  const [credPass, setCredPass] = useState("");
  const [credConfirm, setCredConfirm] = useState("");

  const loadCoordinators = async () => {
    if (!getAdminToken()) return;
    setCoordLoading(true);
    try {
      const list = await fetchCoordinatorsApi();
      setCoordinators(Array.isArray(list) ? list : []);
    } catch (err) {
      notify(err.message || "Failed to load coordinators.");
    } finally {
      setCoordLoading(false);
    }
  };

  const loadSubAdmins = async () => {
    if (!getAdminToken()) return;
    setSubAdminLoading(true);
    try {
      const list = await fetchSubAdminsApi();
      setSubAdmins(Array.isArray(list) ? list : []);
    } catch (err) {
      notify(err.message || "Failed to load accounts.");
    } finally {
      setSubAdminLoading(false);
    }
  };

  // Verify existing JWT token against backend on mount
  useEffect(() => {
    let active = true;
    const check = async () => {
      if (!getAdminToken()) {
        setCheckingAuth(false);
        setAuthed(false);
        return;
      }
      const user = await verifySession();
      if (!active) return;
      if (user?.role === "coordinator") {
        setCheckingAuth(false);
        onNavigate("/coordinator");
        return;
      }
      const ok = user?.role === "admin" || user?.role === "subadmin";
      const role = user?.role === "subadmin" ? "subadmin" : "admin";
      setUserRole(role);
      setAuthed(ok);
      if (ok && role === "admin" && user?.username) setCredUser(user.username);
      setCheckingAuth(false);
      if (ok) {
        if (onRefreshRegistrations) {
          onRefreshRegistrations().catch((err) => console.error(err));
        }
        if (role === "admin") {
          loadCoordinators();
          loadSubAdmins();
        }
      }
    };
    check();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Refresh data from MongoDB whenever admin switches tab while logged in
  useEffect(() => {
    if (authed && onRefreshData) onRefreshData();
    if (authed && userRole === "admin" && activeTab === "coordinators") {
      loadCoordinators();
    }
    if (authed && userRole === "admin" && activeTab === "subadmins") {
      loadSubAdmins();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, authed, userRole]);

  const notify = (msg) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? "" : prev));
    }, 3000);
  };

  const eventMap = useMemo(
    () => new Map(events.map((e) => [e.id, e])),
    [events],
  );

  const stats = useMemo(() => {
    const total = registrations.length;
    const openEvents = events.filter(
      (e) =>
        (e.registrationStatus || (e.isOpen === false ? "closed" : "open")) ===
        "open",
    ).length;
    const notStartedEvents = events.filter(
      (e) =>
        (e.registrationStatus || (e.isOpen === false ? "closed" : "open")) ===
        "upcoming",
    ).length;
    const closedEvents = events.filter(
      (e) =>
        (e.registrationStatus || (e.isOpen === false ? "closed" : "open")) ===
        "closed",
    ).length;

    let totalRevenue = 0;
    let paidRegistrations = 0;
    const eventRevenueMap = new Map();
    for (const evt of events) {
      const fee = parseEntryFeeAmount(evt.entryFee);
      eventRevenueMap.set(evt.id, { fee, count: 0, total: 0 });
    }
    for (const reg of registrations) {
      const evt = eventMap.get(reg.eventId);
      const fee = parseEntryFeeAmount(evt?.entryFee);
      if (fee > 0) {
        totalRevenue += fee;
        paidRegistrations += 1;
      }
      const current = eventRevenueMap.get(reg.eventId) || {
        fee,
        count: 0,
        total: 0,
      };
      current.count += 1;
      current.total += fee;
      eventRevenueMap.set(reg.eventId, current);
    }

    return {
      total,
      openEvents,
      notStartedEvents,
      closedEvents,
      totalRevenue,
      paidRegistrations,
      eventRevenueMap,
    };
  }, [events, registrations, eventMap]);

  const selectedEventObj =
    filterEventId !== "all" ? eventMap.get(filterEventId) || null : null;

  const filteredRegistrations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return registrations.filter((reg) => {
      if (filterEventId !== "all" && reg.eventId !== filterEventId) return false;
      if (!q) return true;
      const haystack = [
        reg.id,
        reg.eventTitle,
        ...Object.values(reg.data || {}),
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [registrations, filterEventId, searchQuery]);

  const builderEvent = builderEventId ? eventMap.get(builderEventId) : null;

  // ========== AUTH ==========
  const handleLogin = async (e) => {
    e.preventDefault();
    setLoggingIn(true);
    setLoginError("");
    try {
      const data = await loginAdmin(loginUser.trim(), loginPass);
      setLoginPass("");
      if (data.user?.role === "coordinator") {
        onNavigate("/coordinator");
        return;
      }
      const role = data.user?.role === "subadmin" ? "subadmin" : "admin";
      setUserRole(role);
      setAuthed(true);
      setActiveTab("overview");
      if (role === "admin") {
        setCredUser(data.user?.username || data.username || "");
      }
      if (onRefreshData) await onRefreshData();
      if (role === "admin") {
        loadCoordinators();
        loadSubAdmins();
      }
    } catch (err) {
      setLoginError(err.message || "Invalid username or password.");
    } finally {
      setLoggingIn(false);
    }
  };

  // ========== WINNERS MODAL ==========
  const loadWinnersDraftFromEvent = (evt) => {
    if (!evt) return;
    setWinnersDraft({
      showWinners: Boolean(evt.showWinners),
      showScoreList: Boolean(evt.showScoreList),
      winners: {
        first: {
          teamName: evt.winners?.first?.teamName || "",
          members: evt.winners?.first?.members || "",
          prize: evt.winners?.first?.prize || "",
        },
        second: {
          teamName: evt.winners?.second?.teamName || "",
          members: evt.winners?.second?.members || "",
          prize: evt.winners?.second?.prize || "",
        },
        third: {
          teamName: evt.winners?.third?.teamName || "",
          members: evt.winners?.third?.members || "",
          prize: evt.winners?.third?.prize || "",
        },
        note: evt.winners?.note || "",
        columns:
          Array.isArray(evt.winners?.columns) && evt.winners.columns.length > 0
            ? evt.winners.columns.map((c) => ({ ...c }))
            : DEFAULT_SCORE_COLUMNS.map((c) => ({ ...c })),
        standings: Array.isArray(evt.winners?.standings)
          ? evt.winners.standings.map((r) => ({
              ...r,
              values: r.values ? { ...r.values } : {},
            }))
          : [],
      },
    });
  };

  const openWinnersModal = (evt) => {
    setWinnersModalEventId(evt.id);
    loadWinnersDraftFromEvent(evt);
  };

  const handleSaveWinnersTab = async (e) => {
    e.preventDefault();
    if (!winnersTabEventId) return;
    setBusySaving(true);
    try {
      await updateEventWinnersApi(winnersTabEventId, winnersDraft);
      if (onRefreshData) await onRefreshData();
      notify(
        winnersDraft.showScoreList
          ? "Result saved & published!"
          : winnersDraft.showWinners
            ? "Winning teams saved & published!"
            : "Saved (currently hidden from public).",
      );
    } catch (err) {
      notify(err.message || "Failed to save winners / score list.");
    } finally {
      setBusySaving(false);
    }
  };

  const handleSaveWinnersModal = async (e) => {
    e.preventDefault();
    setBusySaving(true);
    try {
      await updateEventWinnersApi(winnersModalEventId, winnersDraft);
      if (onRefreshData) await onRefreshData();
      notify(
        winnersDraft.showWinners
          ? "Winning team info published on event page!"
          : "Winning team info saved (hidden).",
      );
      setWinnersModalEventId(null);
    } catch (err) {
      notify(err.message || "Failed to save winning teams.");
    } finally {
      setBusySaving(false);
    }
  };

  const updateAdminWinnerSlot = (slotKey, field, value) => {
    setWinnersDraft((prev) => ({
      ...prev,
      winners: {
        ...prev.winners,
        [slotKey]: {
          ...prev.winners[slotKey],
          [field]: value,
        },
      },
    }));
  };

  // ========== COORDINATORS CRUD ==========
  const handleSaveCoordinator = async (e) => {
    e.preventDefault();
    const payload = {
      name: coordDraft.name.trim(),
      username: coordDraft.username.trim(),
      eventId: coordDraft.eventId,
      ...(coordDraft.password ? { password: coordDraft.password } : {}),
    };
    if (!payload.username || !payload.eventId) {
      notify("Username and assigned event are required.");
      return;
    }
    if (!coordEditId && !payload.password) {
      notify("Password is required for a new coordinator account.");
      return;
    }
    setBusySaving(true);
    try {
      if (coordEditId) {
        const updated = await updateCoordinatorApi(coordEditId, payload);
        setCoordinators((prev) =>
          prev.map((c) => (c.id === coordEditId ? updated : c)),
        );
        notify(`Updated coordinator "${updated.username}".`);
      } else {
        const created = await createCoordinatorApi(payload);
        setCoordinators((prev) => [created, ...prev]);
        notify(`Created coordinator "${created.username}" in MongoDB!`);
      }
      setCoordEditId(null);
      setCoordDraft({ name: "", username: "", password: "", eventId: "" });
    } catch (err) {
      notify(err.message || "Failed to save coordinator.");
    } finally {
      setBusySaving(false);
    }
  };

  const handleDeleteCoordinator = async (coord) => {
    if (!window.confirm(`Delete coordinator account "${coord.username}"?`)) {
      return;
    }
    try {
      await deleteCoordinatorApi(coord.id);
      setCoordinators((prev) => prev.filter((c) => c.id !== coord.id));
      if (coordEditId === coord.id) {
        setCoordEditId(null);
        setCoordDraft({ name: "", username: "", password: "", eventId: "" });
      }
      notify(`Deleted coordinator "${coord.username}".`);
    } catch (err) {
      notify(err.message || "Failed to delete coordinator.");
    }
  };

  const handleCopyCoordinatorUrl = async () => {
    const url = `${window.location.origin}${window.location.pathname}#/coordinator`;
    try {
      await navigator.clipboard.writeText(url);
      notify("Coordinator dashboard link copied!");
    } catch {
      notify("Link: #/coordinator");
    }
  };

  const handleSaveSubAdmin = async (e) => {
    e.preventDefault();
    setSubAdminError("");
    const payload = {
      name: subAdminDraft.name.trim(),
      username: subAdminDraft.username.trim(),
      ...(subAdminDraft.password ? { password: subAdminDraft.password } : {}),
    };
    if (!payload.username) {
      setSubAdminError("Username is required.");
      notify("Username is required.");
      return;
    }
    if (!subAdminEditId && !payload.password) {
      setSubAdminError("Password is required for a new account.");
      notify("Password is required for a new account.");
      return;
    }
    setBusySaving(true);
    try {
      if (subAdminEditId) {
        const updated = await updateSubAdminApi(subAdminEditId, payload);
        setSubAdmins((prev) =>
          prev.map((s) => (s.id === subAdminEditId ? updated : s)),
        );
        notify(`Updated account "${updated.username}".`);
      } else {
        const created = await createSubAdminApi(payload);
        setSubAdmins((prev) => [created, ...prev]);
        notify(`Created account "${created.username}" in MongoDB!`);
      }
      setSubAdminEditId(null);
      setSubAdminDraft({ name: "", username: "", password: "" });
    } catch (err) {
      const msg = err.message || "Failed to save account.";
      setSubAdminError(msg);
      notify(msg);
    } finally {
      setBusySaving(false);
    }
  };

  const handleDeleteSubAdmin = async (acc) => {
    if (!window.confirm(`Delete account "${acc.username}"?`)) {
      return;
    }
    try {
      await deleteSubAdminApi(acc.id);
      setSubAdmins((prev) => prev.filter((s) => s.id !== acc.id));
      if (subAdminEditId === acc.id) {
        setSubAdminEditId(null);
        setSubAdminDraft({ name: "", username: "", password: "" });
      }
      notify(`Deleted account "${acc.username}".`);
    } catch (err) {
      notify(err.message || "Failed to delete account.");
    }
  };

  const handleLogout = () => {
    logoutAdmin();
    setAuthed(false);
    setUserRole("admin");
    setActiveTab("overview");
    setLoginUser("");
    setLoginPass("");
  };

  const handleToggleSubAdminCollection = async () => {
    const nextVal = !(siteSettings.showSubAdminCollection !== false);
    if (onSiteSettingsUpdated) {
      onSiteSettingsUpdated((prev) => ({
        ...prev,
        showSubAdminCollection: nextVal,
      }));
    }
    const updated = await updateSiteSettingsApi({
      showSubAdminCollection: nextVal,
    });
    if (onSiteSettingsUpdated) onSiteSettingsUpdated(updated);
    notify(
      updated.showSubAdminCollection
        ? "Collection & Total Collection are now ON for sub admins."
        : "Collection & Total Collection are now OFF for sub admins.",
    );
  };

  // ========== EXCEL EXPORT ==========
  const handleDownloadEventExcel = (event) => {
    try {
      exportEventToExcel(event, registrations);
      notify(`Downloaded Excel file for ${event.title}`);
    } catch (err) {
      console.error(err);
      notify("Failed to generate Excel file.");
    }
  };

  const handleDownloadAllExcel = () => {
    try {
      exportAllEventsToExcel(events, registrations);
      notify("Downloaded Excel workbook with all events.");
    } catch (err) {
      console.error(err);
      notify("Failed to generate Excel workbook.");
    }
  };

  // ========== COPY FORM LINK ==========
  const handleCopyFormLink = async (eventId) => {
    const url = `${window.location.origin}${window.location.pathname}#/register/${eventId}`;
    try {
      await navigator.clipboard.writeText(url);
      notify("Registration form link copied!");
    } catch {
      notify(`Link: #/register/${eventId}`);
    }
  };

  // ========== EVENTS CRUD ==========
  const openCreateEvent = () => {
    setEventDraft(EMPTY_EVENT_DRAFT);
    setEditingEventId("__new__");
  };

  const openEditEvent = (evt) => {
    setEventDraft({
      id: evt.id,
      title: evt.title || "",
      date: evt.date || "",
      venue: evt.venue || "",
      teamSize: evt.teamSize || "",
      entryFee: evt.entryFee || "",
      qrImage: evt.qrImage || "",
      upiId: evt.upiId || "",
      rulebookUrl: evt.rulebookUrl || "",
      rulebookName: evt.rulebookName || "",
      whatsappLink: evt.whatsappLink || "",
      image: evt.image || "",
      image2: evt.image2 || "",
      description: evt.description || "",
      EventCoordinatorName: evt.EventCoordinatorName || "",
      EventCoordinatorNumber: evt.EventCoordinatorNumber || "",
      isOpen: evt.isOpen !== false,
      registrationStatus:
        evt.registrationStatus || (evt.isOpen === false ? "closed" : "open"),
      maxRegistrations:
        evt.maxRegistrations > 0 ? String(evt.maxRegistrations) : "",
      notStartedTitle: evt.notStartedTitle || "",
      notStartedMessage: evt.notStartedMessage || "",
      closedTitle: evt.closedTitle || "",
      closedMessage: evt.closedMessage || "",
      prizeFirst: evt.prize?.first || "",
      prizeSecond: evt.prize?.Second || evt.prize?.second || "",
      prizeThird: evt.prize?.third || "",
    });
    setEditingEventId(evt.id);
  };

  const handleDraftQrUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setQrUploading(true);
    try {
      const dataUrl = await compressImageToDataUrl(file, 800, 0.85);
      const uploaded = await uploadImageApi(dataUrl, file.name, "qr");
      setEventDraft((prev) => ({ ...prev, qrImage: uploaded.url }));
      notify("QR image uploaded to MongoDB! Click Save to apply.");
    } catch (err) {
      notify(err.message || "Could not upload QR image.");
    } finally {
      setQrUploading(false);
      e.target.value = "";
    }
  };

  const handleDraftRulebookUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      notify("Rulebook file must be under 10 MB.");
      e.target.value = "";
      return;
    }
    setRulebookUploading(true);
    try {
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error("Failed to read file."));
        reader.onload = () => resolve(String(reader.result));
        reader.readAsDataURL(file);
      });
      const uploaded = await uploadFileApi(dataUrl, file.name, "rulebook");
      setEventDraft((prev) => ({
        ...prev,
        rulebookUrl: uploaded.url,
        rulebookName: uploaded.filename || file.name,
      }));
      notify("Rulebook uploaded to MongoDB! Click Save to apply.");
    } catch (err) {
      notify(err.message || "Could not upload rulebook.");
    } finally {
      setRulebookUploading(false);
      e.target.value = "";
    }
  };

  const openQrModal = (evt) => {
    setQrModalEventId(evt.id);
    setQrModalImage(evt.qrImage || "");
    setQrModalUpi(evt.upiId || "");
  };

  const handleModalQrUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setQrUploading(true);
    try {
      const dataUrl = await compressImageToDataUrl(file, 800, 0.85);
      const uploaded = await uploadImageApi(dataUrl, file.name, "qr");
      setQrModalImage(uploaded.url);
      notify("QR image uploaded to MongoDB! Click Save QR Code to link it.");
    } catch (err) {
      notify(err.message || "Could not upload QR image.");
    } finally {
      setQrUploading(false);
      e.target.value = "";
    }
  };

  const handleSaveQrModal = async (e) => {
    e.preventDefault();
    setBusySaving(true);
    try {
      await onUpdateEvent(qrModalEventId, {
        qrImage: qrModalImage.trim(),
        upiId: qrModalUpi.trim(),
      });
      notify("Payment QR code saved to MongoDB!");
      setQrModalEventId(null);
    } catch (err) {
      notify(err.message || "Failed to save QR image.");
    } finally {
      setBusySaving(false);
    }
  };

  const openStatusModal = (evt) => {
    setStatusModalEventId(evt.id);
    setStatusDraft({
      registrationStatus:
        evt.registrationStatus || (evt.isOpen === false ? "closed" : "open"),
      notStartedTitle: evt.notStartedTitle || "",
      notStartedMessage: evt.notStartedMessage || "",
      closedTitle: evt.closedTitle || "",
      closedMessage: evt.closedMessage || "",
    });
  };

  const handleSaveStatusModal = async (e) => {
    e.preventDefault();
    setBusySaving(true);
    try {
      await onUpdateEvent(statusModalEventId, {
        registrationStatus: statusDraft.registrationStatus,
        isOpen: statusDraft.registrationStatus === "open",
        notStartedTitle: statusDraft.notStartedTitle.trim(),
        notStartedMessage: statusDraft.notStartedMessage.trim(),
        closedTitle: statusDraft.closedTitle.trim(),
        closedMessage: statusDraft.closedMessage.trim(),
      });
      notify("Event status page updated!");
      setStatusModalEventId(null);
    } catch (err) {
      notify(err.message || "Failed to update event status page.");
    } finally {
      setBusySaving(false);
    }
  };

  const handleSaveEventDraft = async (e) => {
    e.preventDefault();
    const title = eventDraft.title.trim();
    if (!title) {
      notify("Event title is required.");
      return;
    }

    const prize = {};
    if (eventDraft.prizeFirst.trim()) prize.first = eventDraft.prizeFirst.trim();
    if (eventDraft.prizeSecond.trim())
      prize.Second = eventDraft.prizeSecond.trim();
    if (eventDraft.prizeThird.trim()) prize.third = eventDraft.prizeThird.trim();

    const maxRegistrations = Math.max(
      0,
      parseInt(eventDraft.maxRegistrations, 10) || 0,
    );

    setBusySaving(true);
    try {
      if (editingEventId === "__new__") {
        const createdEvt = await onCreateEvent({
          title,
          date: eventDraft.date.trim(),
          venue: eventDraft.venue.trim(),
          teamSize: eventDraft.teamSize.trim(),
          entryFee: eventDraft.entryFee.trim(),
          qrImage: eventDraft.qrImage.trim(),
          upiId: eventDraft.upiId.trim(),
          rulebookUrl: eventDraft.rulebookUrl.trim(),
          rulebookName: eventDraft.rulebookName.trim(),
          whatsappLink: eventDraft.whatsappLink.trim(),
          image: eventDraft.image.trim(),
          image2: eventDraft.image2.trim(),
          description: eventDraft.description.trim(),
          EventCoordinatorName: eventDraft.EventCoordinatorName.trim(),
          EventCoordinatorNumber: eventDraft.EventCoordinatorNumber.trim(),
          registrationStatus: eventDraft.registrationStatus,
          isOpen: eventDraft.registrationStatus === "open",
          maxRegistrations,
          notStartedTitle: eventDraft.notStartedTitle.trim(),
          notStartedMessage: eventDraft.notStartedMessage.trim(),
          closedTitle: eventDraft.closedTitle.trim(),
          closedMessage: eventDraft.closedMessage.trim(),
          prize,
          fields: createStarterFields(),
        });
        if (
          maxRegistrations > 0 &&
          createdEvt?.maxRegistrations !== maxRegistrations
        ) {
          notify(
            `Created "${title}", but backend did not save Max Registrations. Restart the backend server.`,
          );
        } else {
          notify(`Created event "${title}" in MongoDB!`);
        }
      } else {
        const updatedEvt = await onUpdateEvent(editingEventId, {
          title,
          date: eventDraft.date.trim(),
          venue: eventDraft.venue.trim(),
          teamSize: eventDraft.teamSize.trim(),
          entryFee: eventDraft.entryFee.trim(),
          qrImage: eventDraft.qrImage.trim(),
          upiId: eventDraft.upiId.trim(),
          rulebookUrl: eventDraft.rulebookUrl.trim(),
          rulebookName: eventDraft.rulebookName.trim(),
          whatsappLink: eventDraft.whatsappLink.trim(),
          image: eventDraft.image.trim(),
          image2: eventDraft.image2.trim(),
          description: eventDraft.description.trim(),
          EventCoordinatorName: eventDraft.EventCoordinatorName.trim(),
          EventCoordinatorNumber: eventDraft.EventCoordinatorNumber.trim(),
          registrationStatus: eventDraft.registrationStatus,
          isOpen: eventDraft.registrationStatus === "open",
          maxRegistrations,
          notStartedTitle: eventDraft.notStartedTitle.trim(),
          notStartedMessage: eventDraft.notStartedMessage.trim(),
          closedTitle: eventDraft.closedTitle.trim(),
          closedMessage: eventDraft.closedMessage.trim(),
          prize,
        });
        if (
          maxRegistrations > 0 &&
          updatedEvt?.maxRegistrations !== maxRegistrations
        ) {
          notify(
            `Updated "${title}", but backend did not save Max Registrations. Restart the backend server.`,
          );
        } else {
          notify(`Updated event "${title}".`);
        }
      }
      setEditingEventId(null);
    } catch (err) {
      notify(err.message || "Failed to save event.");
    } finally {
      setBusySaving(false);
    }
  };

  const handleChangeEventStatus = async (eventId, nextStatus) => {
    try {
      await onUpdateEvent(eventId, {
        registrationStatus: nextStatus,
        isOpen: nextStatus === "open",
      });
      const label =
        nextStatus === "upcoming"
          ? "Not Started"
          : nextStatus === "closed"
            ? "Closed"
            : "Open";
      notify(`Registration status set to "${label}".`);
    } catch (err) {
      notify(err.message || "Failed to update event status.");
    }
  };

  const handleDeleteEvent = async (evt) => {
    const count = registrations.filter((r) => r.eventId === evt.id).length;
    const msg =
      count > 0
        ? `Delete "${evt.title}"? It has ${count} existing registration(s). Registrations remain safely in MongoDB.`
        : `Delete event "${evt.title}"?`;
    if (!window.confirm(msg)) return;
    try {
      await onDeleteEvent(evt.id);
      if (filterEventId === evt.id) setFilterEventId("all");
      if (builderEventId === evt.id) setBuilderEventId(null);
      notify(`Deleted "${evt.title}".`);
    } catch (err) {
      notify(err.message || "Failed to delete event.");
    }
  };

  // ========== FORM BUILDER ==========
  const openFormBuilder = (evt) => {
    setBuilderEventId(evt.id);
    setFieldDraft(EMPTY_FIELD_DRAFT);
    setEditingFieldId(null);
  };

  const handleSaveField = async (e) => {
    e.preventDefault();
    if (!builderEvent) return;
    const label = fieldDraft.label.trim();
    if (!label) {
      notify("Field label is required.");
      return;
    }

    const options =
      fieldDraft.type === "select"
        ? fieldDraft.optionsText
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean)
        : undefined;

    if (fieldDraft.type === "select" && (!options || options.length === 0)) {
      notify("Please enter comma-separated options for the dropdown.");
      return;
    }

    const currentFields = builderEvent.fields || [];
    let updatedFields;

    if (editingFieldId) {
      updatedFields = currentFields.map((f) =>
        f.id === editingFieldId
          ? {
              ...f,
              label,
              type: fieldDraft.type,
              placeholder: fieldDraft.placeholder.trim(),
              required: fieldDraft.required,
              ...(options ? { options } : { options: undefined }),
            }
          : f,
      );
    } else {
      let baseId = slugify(label).replace(/-/g, "_");
      let id = baseId;
      let i = 2;
      while (currentFields.some((f) => f.id === id)) {
        id = `${baseId}_${i}`;
        i += 1;
      }
      const newField = {
        id,
        label,
        type: fieldDraft.type,
        placeholder: fieldDraft.placeholder.trim(),
        required: fieldDraft.required,
        ...(options ? { options } : {}),
      };
      updatedFields = [...currentFields, newField];
    }

    try {
      await onUpdateEvent(builderEvent.id, { fields: updatedFields });
      notify(editingFieldId ? `Updated field "${label}".` : `Added field "${label}".`);
      setFieldDraft(EMPTY_FIELD_DRAFT);
      setEditingFieldId(null);
    } catch (err) {
      notify(err.message || "Failed to save form field.");
    }
  };

  const startEditField = (field) => {
    setEditingFieldId(field.id);
    setFieldDraft({
      label: field.label || "",
      type: field.type || "text",
      placeholder: field.placeholder || "",
      optionsText: Array.isArray(field.options) ? field.options.join(", ") : "",
      required: Boolean(field.required),
    });
  };

  const moveField = async (index, direction) => {
    if (!builderEvent) return;
    const list = [...(builderEvent.fields || [])];
    const target = index + direction;
    if (target < 0 || target >= list.length) return;
    [list[index], list[target]] = [list[target], list[index]];
    try {
      await onUpdateEvent(builderEvent.id, { fields: list });
    } catch (err) {
      notify(err.message || "Failed to reorder field.");
    }
  };

  const deleteField = async (fieldId) => {
    if (!builderEvent) return;
    if (!window.confirm("Remove this field from the registration form?")) return;
    const list = (builderEvent.fields || []).filter((f) => f.id !== fieldId);
    try {
      await onUpdateEvent(builderEvent.id, { fields: list });
      if (editingFieldId === fieldId) {
        setEditingFieldId(null);
        setFieldDraft(EMPTY_FIELD_DRAFT);
      }
      notify("Removed form field.");
    } catch (err) {
      notify(err.message || "Failed to remove field.");
    }
  };

  // ========== SETTINGS ==========
  const handleUpdateCredentials = async (e) => {
    e.preventDefault();
    const u = credUser.trim();
    if (!u || !credPass) {
      notify("Enter both username and new password.");
      return;
    }
    if (credPass !== credConfirm) {
      notify("Passwords do not match.");
      return;
    }
    try {
      await updateAdminCredentialsApi(u, credPass);
      setCredPass("");
      setCredConfirm("");
      notify("Admin login credentials updated in MongoDB.");
    } catch (err) {
      notify(err.message || "Failed to update credentials.");
    }
  };

  const handleExportJsonBackup = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      events,
      registrations,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `CESA_Backup_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify("JSON backup downloaded.");
  };

  const handleImportJsonBackup = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!Array.isArray(parsed.events) || !Array.isArray(parsed.registrations)) {
          notify("Invalid backup file format.");
          return;
        }
        await onImportBackup(parsed.events, parsed.registrations);
        notify("Backup restored into MongoDB successfully!");
      } catch (err) {
        notify(err.message || "Failed to import backup JSON file.");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  // ========== LOGIN SCREEN ==========
  if (checkingAuth) {
    return (
      <div className="admin-login-page">
        <div className="admin-login-card">
          <h2>Verifying Session...</h2>
          <p className="admin-login-copy">Connecting to backend server.</p>
        </div>
      </div>
    );
  }

  if (!authed) {
    return (
      <div className="admin-login-page">
        <div className="admin-login-card">
          <p className="eyebrow dark">
            <span className="eyebrow-line"></span> CESA 2K26 · RESTRICTED
          </p>
          <h1>Admin Panel Login</h1>
          <p className="admin-login-copy">
            Sign in to manage events, customize registration forms, review
            submissions, and download Excel sheets.
          </p>
          <form onSubmit={handleLogin} className="admin-login-form">
            <div className="form-field">
              <label htmlFor="admin-user">Username</label>
              <input
                id="admin-user"
                type="text"
                autoComplete="username"
                placeholder="Enter username"
                value={loginUser}
                onChange={(e) => setLoginUser(e.target.value)}
                required
              />
            </div>
            <div className="form-field">
              <label htmlFor="admin-pass">Password</label>
              <div className="password-input-wrap">
                <input
                  id="admin-pass"
                  type={showPass ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="Enter password"
                  value={loginPass}
                  onChange={(e) => setLoginPass(e.target.value)}
                  required
                />
                <button
                  type="button"
                  className="toggle-pass-btn"
                  onClick={() => setShowPass((s) => !s)}
                >
                  {showPass ? "Hide" : "Show"}
                </button>
              </div>
            </div>
            {loginError && <p className="field-error">{loginError}</p>}
            <button
              type="submit"
              className="button button-orange admin-login-btn"
              disabled={loggingIn}
            >
              {loggingIn ? "Signing in..." : "Sign In to Dashboard"}{" "}
              <span>→</span>
            </button>
          </form>
          <div className="admin-login-footer">
            <a
              href="#/"
              onClick={(e) => {
                e.preventDefault();
                onNavigate("/");
              }}
            >
              ← Back to Website
            </a>
          </div>
          {/* <p className="admin-local-note">
            Connected to <strong>Express + MongoDB</strong> backend. All events,
            QR images, and student registrations are stored securely in MongoDB
            and protected by JWT authentication.
          </p> */}
        </div>
      </div>
    );
  }

  // Dynamic columns when filtering a single event in Registrations table
  const dynamicColumns = selectedEventObj
    ? (selectedEventObj.fields || []).slice(0, 4)
    : [];

  return (
    <div className="admin-shell">
      {toast && <div className="admin-toast">{toast}</div>}

      <div className="admin-header">
        <div className="container admin-header-inner">
          <div>
            <p className="eyebrow">
              <span className="eyebrow-line"></span> CESA 2K26 · CONTROL PANEL
            </p>
            <h1>Admin Dashboard</h1>
          </div>
          <div className="admin-header-actions">
            <button
              type="button"
              className="btn-outline-light"
              onClick={() => {
                if (onRefreshData) onRefreshData();
                notify("Data refreshed!");
              }}
            >
              ↻ Refresh
            </button>
            <button
              type="button"
              className="button button-orange button-compact"
              onClick={handleDownloadAllExcel}
            >
              ↓ Download All (.xlsx)
            </button>
            <button
              type="button"
              className="btn-outline-light"
              onClick={() => onNavigate("/events")}
            >
              View Events
            </button>
            <button
              type="button"
              className="btn-outline-light"
              onClick={handleLogout}
            >
              Logout
            </button>
          </div>
        </div>
      </div>

      <div className="admin-tabs-bar">
        <div className="container admin-tabs">
          <button
            type="button"
            className={activeTab === "overview" ? "is-active" : ""}
            onClick={() => setActiveTab("overview")}
          >
            Overview
          </button>
          <button
            type="button"
            className={activeTab === "registrations" ? "is-active" : ""}
            onClick={() => setActiveTab("registrations")}
          >
            Registrations ({registrations.length})
          </button>
          <button
            type="button"
            className={activeTab === "events" ? "is-active" : ""}
            onClick={() => setActiveTab("events")}
          >
            {isSubAdmin
              ? `Events (${events.length})`
              : `Events & Forms (${events.length})`}
          </button>
          {!isSubAdmin && (
            <button
              type="button"
              className={activeTab === "winners" ? "is-active" : ""}
              onClick={() => {
                setActiveTab("winners");
                const target =
                  eventMap.get(winnersTabEventId) || events[0] || null;
                if (target) {
                  setWinnersTabEventId(target.id);
                  loadWinnersDraftFromEvent(target);
                }
              }}
            >
              Winners
            </button>
          )}
          {!isSubAdmin && (
            <button
              type="button"
              className={activeTab === "coordinators" ? "is-active" : ""}
              onClick={() => setActiveTab("coordinators")}
            >
              Coordinators ({coordinators.length})
            </button>
          )}
          {!isSubAdmin && (
            <button
              type="button"
              className={activeTab === "subadmins" ? "is-active" : ""}
              onClick={() => setActiveTab("subadmins")}
            >
              Sub Admins ({subAdmins.length})
            </button>
          )}
          {!isSubAdmin && (
            <button
              type="button"
              className={activeTab === "settings" ? "is-active" : ""}
              onClick={() => setActiveTab("settings")}
            >
              Settings
            </button>
          )}
        </div>
      </div>

      <div className="container admin-body">
        {/* ==================== OVERVIEW TAB ==================== */}
        {activeTab === "overview" && (
          <div className="admin-panel-section">
            <div className="kpi-grid">
              <div className="kpi-card">
                <span>Total Events</span>
                <strong>{events.length}</strong>
                <small>All published events</small>
              </div>
              <div className="kpi-card accent">
                <span>Total Registrations</span>
                <strong>{stats.total}</strong>
                <small>Across all events</small>
              </div>
              {showCollection && (
                <div className="kpi-card accent">
                  <span>Total Collection</span>
                  <strong>{formatCurrencyINR(stats.totalRevenue)}</strong>
                  <small>
                    From {stats.paidRegistrations} paid{" "}
                    {stats.paidRegistrations === 1 ? "entry" : "entries"}
                  </small>
                </div>
              )}
              <div className="kpi-card">
                <span>Open Events</span>
                <strong>{stats.openEvents}</strong>
                <small>Accepting entries</small>
              </div>
              <div className="kpi-card">
                <span>Not Started / Closed</span>
                <strong>{stats.notStartedEvents + stats.closedEvents}</strong>
                <small>
                  {stats.notStartedEvents} not started · {stats.closedEvents}{" "}
                  closed
                </small>
              </div>
            </div>

            <div className="panel-card">
              <div className="panel-card-header">
                <div>
                  <h2>Event-wise Registrations &amp; Excel Export</h2>
                  <p>
                    View participant data or download an Excel (.xlsx) sheet
                    for each event.
                  </p>
                </div>
                {!isSubAdmin && (
                  <div className="header-btn-group">
                    <button
                      type="button"
                      className="btn-outline"
                      onClick={handleToggleSubAdminCollection}
                    >
                      Sub Admin Collection:{" "}
                      {siteSettings.showSubAdminCollection !== false
                        ? "ON"
                        : "OFF"}
                    </button>
                    <button
                      type="button"
                      className="button button-orange button-compact"
                      onClick={() => {
                        setActiveTab("events");
                        openCreateEvent();
                      }}
                    >
                      + Add Event
                    </button>
                  </div>
                )}
              </div>

              {events.length === 0 ? (
                <div className="admin-empty">
                  No events yet. Click &ldquo;+ Add Event&rdquo; to create your
                  first event and form.
                </div>
              ) : (
                <div className="admin-table-wrap">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Event</th>
                        <th>Date / Venue</th>
                        <th>Status</th>
                        <th>Form Fields</th>
                        <th>Registrations</th>
                        {showCollection && <th>Collection</th>}
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {events.map((evt) => {
                        const evtRegs = registrations.filter(
                          (r) => r.eventId === evt.id,
                        );
                        const regStatus =
                          evt.registrationStatus ||
                          (evt.isOpen === false ? "closed" : "open");
                        return (
                          <tr key={evt.id}>
                            <td>
                              <strong>{evt.title}</strong>
                              <div className="cell-sub">
                                Fee: {evt.entryFee || "Free"} · Team:{" "}
                                {evt.teamSize || "Individual"}
                              </div>
                            </td>
                            <td>
                              <div>{evt.date || "TBA"}</div>
                              <div className="cell-sub">{evt.venue || "TBA"}</div>
                            </td>
                            <td>
                              {isSubAdmin ? (
                                <span
                                  className={`status-pill ${
                                    regStatus === "open"
                                      ? "verified"
                                      : regStatus === "upcoming"
                                        ? "upcoming"
                                        : "rejected"
                                  }`}
                                >
                                  {regStatus === "open"
                                    ? "Open"
                                    : regStatus === "upcoming"
                                      ? "Not Started"
                                      : "Closed"}
                                </span>
                              ) : (
                                <select
                                  className={`status-select ${
                                    regStatus === "open"
                                      ? "verified"
                                      : regStatus === "upcoming"
                                        ? "upcoming"
                                        : "rejected"
                                  }`}
                                  aria-label={`Status for ${evt.title}`}
                                  value={regStatus}
                                  onChange={(e) =>
                                    handleChangeEventStatus(
                                      evt.id,
                                      e.target.value,
                                    )
                                  }
                                >
                                  <option value="open">Open</option>
                                  <option value="upcoming">Not Started</option>
                                  <option value="closed">Closed</option>
                                </select>
                              )}
                            </td>
                            <td>{(evt.fields || []).length} fields</td>
                            <td>
                              <strong>
                                {evtRegs.length}
                                {evt.maxRegistrations > 0
                                  ? ` / ${evt.maxRegistrations}`
                                  : ""}
                              </strong>
                              <div className="cell-sub">
                                {evt.maxRegistrations > 0 &&
                                evtRegs.length >= evt.maxRegistrations
                                  ? "full"
                                  : "entries"}
                              </div>
                            </td>
                            {showCollection && (
                              <td>
                                {(() => {
                                  const rev = stats.eventRevenueMap.get(evt.id);
                                  const fee = rev?.fee || 0;
                                  const total = rev?.total || 0;
                                  return (
                                    <>
                                      <strong>{formatCurrencyINR(total)}</strong>
                                      <div className="cell-sub">
                                        {fee > 0
                                          ? `${evtRegs.length} × ${formatCurrencyINR(fee)}`
                                          : "Free"}
                                      </div>
                                    </>
                                  );
                                })()}
                              </td>
                            )}
                            <td>
                              <div className="row-actions">
                                {!isSubAdmin && (
                                  <button
                                    type="button"
                                    className="btn-sm btn-primary-sm"
                                    onClick={() => openStatusModal(evt)}
                                  >
                                    Edit Status Page
                                  </button>
                                )}
                                <button
                                  type="button"
                                  className="btn-sm"
                                  onClick={() => {
                                    setFilterEventId(evt.id);
                                    setActiveTab("registrations");
                                  }}
                                >
                                  View Data
                                </button>
                                <button
                                  type="button"
                                  className="btn-sm btn-excel"
                                  onClick={() => handleDownloadEventExcel(evt)}
                                >
                                  ↓ .xlsx
                                </button>
                                <button
                                  type="button"
                                  className="btn-sm"
                                  onClick={() => handleCopyFormLink(evt.id)}
                                >
                                  Copy Link
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="panel-card">
              <div className="panel-card-header">
                <div>
                  <h2>Recent Registrations</h2>
                  <p>
                    Latest submitted entries across all events ({registrations.length} total).
                  </p>
                </div>
                <button
                  type="button"
                  className="btn-outline"
                  onClick={() => {
                    setFilterEventId("all");
                    setActiveTab("registrations");
                  }}
                >
                  View All Entries →
                </button>
              </div>
              {registrations.length === 0 ? (
                <div className="admin-empty">
                  <p>
                    No registrations submitted in this browser yet. Open an
                    event form to test submitting data.
                  </p>
                  <button
                    type="button"
                    className="btn-outline"
                    onClick={() => onNavigate("/events")}
                  >
                    Open Events Page ↗
                  </button>
                </div>
              ) : (
                <div className="admin-table-wrap">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Reg ID</th>
                        <th>Event</th>
                        <th>Participant / Team</th>
                        <th>Submitted</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {registrations.slice(0, 10).map((reg) => {
                        const evt = eventMap.get(reg.eventId);
                        const labelMap = new Map(
                          (evt?.fields || []).map((f) => [f.id, f.label]),
                        );
                        const summaryPairs = Object.entries(reg.data || {}).slice(
                          0,
                          2,
                        );
                        return (
                          <tr key={reg.id}>
                            <td>
                              <code className="reg-id-code">{reg.id}</code>
                            </td>
                            <td>
                              <strong>
                                {evt?.title || reg.eventTitle || reg.eventId}
                              </strong>
                            </td>
                            <td>
                              {summaryPairs.map(([k, v]) => (
                                <div className="cell-sub" key={k}>
                                  <b>{labelMap.get(k) || k}:</b>{" "}
                                  {isImageValue(v) ? (
                                    <button
                                      type="button"
                                      className="btn-link-inline"
                                      onClick={() =>
                                        setLightboxImg({
                                          src: resolveMediaUrl(v),
                                          title: `${reg.id} — ${labelMap.get(k) || k}`,
                                        })
                                      }
                                    >
                                      View image
                                    </button>
                                  ) : (
                                    v || "—"
                                  )}
                                </div>
                              ))}
                            </td>
                            <td className="cell-nowrap">
                              {formatTimestamp(reg.submittedAt)}
                            </td>
                            <td>
                              <button
                                type="button"
                                className="btn-sm"
                                onClick={() => setViewingReg(reg)}
                              >
                                View
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* <div className="admin-storage-banner">
              <strong>Connected to MongoDB:</strong> All events, QR codes, and
              student registrations from any device are saved live in your
              MongoDB database via the Express API.
              {apiError && (
                <div className="field-error" style={{ marginTop: "6px" }}>
                  Connection warning: {apiError}
                </div>
              )}
             </div> */}
          </div>
        )}

        {/* ==================== REGISTRATIONS TAB ==================== */}
        {activeTab === "registrations" && (
          <div className="admin-panel-section">
            <div className="panel-card">
              <div className="panel-card-header">
                <div>
                  <h2>
                    {selectedEventObj
                      ? `${selectedEventObj.title} — Registrations`
                      : "All Event Registrations"}
                  </h2>
                  <p>
                    Showing {filteredRegistrations.length} of{" "}
                    {registrations.length} total entries
                    {showCollection && (
                      <>
                        {" "}
                        · Collection:{" "}
                        <strong>
                          {formatCurrencyINR(
                            selectedEventObj
                              ? stats.eventRevenueMap.get(selectedEventObj.id)
                                  ?.total || 0
                              : stats.totalRevenue,
                          )}
                        </strong>
                      </>
                    )}
                    .
                  </p>
                </div>
                <div className="header-btn-group">
                  {selectedEventObj ? (
                    <button
                      type="button"
                      className="button button-orange button-compact"
                      onClick={() => handleDownloadEventExcel(selectedEventObj)}
                    >
                      ↓ Export {selectedEventObj.title} (.xlsx)
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="button button-orange button-compact"
                      onClick={handleDownloadAllExcel}
                    >
                      ↓ Export All Events (.xlsx)
                    </button>
                  )}
                </div>
              </div>

              <div className="admin-filters">
                <select
                  aria-label="Filter by event"
                  value={filterEventId}
                  onChange={(e) => setFilterEventId(e.target.value)}
                >
                  <option value="all">All Events</option>
                  {events.map((evt) => (
                    <option value={evt.id} key={evt.id}>
                      {evt.title} (
                      {registrations.filter((r) => r.eventId === evt.id).length}
                      )
                    </option>
                  ))}
                </select>
                <input
                  type="search"
                  placeholder="Search name, team, phone, UTR, ID..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>

              {filteredRegistrations.length === 0 ? (
                <div className="admin-empty">
                  <p>No registrations match your filter.</p>
                  {selectedEventObj && (
                    <button
                      type="button"
                      className="btn-outline"
                      onClick={() =>
                        onNavigate(`/register/${selectedEventObj.id}`)
                      }
                    >
                      Open {selectedEventObj.title} Form ↗
                    </button>
                  )}
                </div>
              ) : (
                <div className="admin-table-wrap">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Reg ID</th>
                        {!selectedEventObj && <th>Event</th>}
                        {selectedEventObj ? (
                          dynamicColumns.map((col) => (
                            <th key={col.id}>{col.label}</th>
                          ))
                        ) : (
                          <th>Primary Details</th>
                        )}
                        <th>Submitted</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredRegistrations.map((reg) => {
                        const evt = eventMap.get(reg.eventId);
                        const summaryPairs = Object.entries(reg.data || {}).slice(
                          0,
                          2,
                        );
                        const labelMap = new Map(
                          (evt?.fields || []).map((f) => [f.id, f.label]),
                        );
                        return (
                          <tr key={reg.id}>
                            <td>
                              <code className="reg-id-code">{reg.id}</code>
                            </td>
                            {!selectedEventObj && (
                              <td>
                                <strong>
                                  {evt?.title || reg.eventTitle || reg.eventId}
                                </strong>
                              </td>
                            )}
                            {selectedEventObj ? (
                              dynamicColumns.map((col) => {
                                const val = reg.data?.[col.id] || "";
                                const showImg =
                                  col.type === "image" || isImageValue(val);
                                return (
                                  <td key={col.id}>
                                    {showImg && val ? (
                                      <button
                                        type="button"
                                        className="table-img-btn"
                                        onClick={() =>
                                          setLightboxImg({
                                            src: resolveMediaUrl(val),
                                            title: `${reg.id} — ${col.label}`,
                                          })
                                        }
                                      >
                                        <img
                                          src={resolveMediaUrl(val)}
                                          alt={col.label}
                                          className="table-img-thumb"
                                        />
                                      </button>
                                    ) : (
                                      val || "—"
                                    )}
                                  </td>
                                );
                              })
                            ) : (
                              <td>
                                {summaryPairs.map(([k, v]) => (
                                  <div className="cell-sub" key={k}>
                                    <b>{labelMap.get(k) || k}:</b>{" "}
                                    {isImageValue(v) ? (
                                      <button
                                        type="button"
                                        className="btn-link-inline"
                                        onClick={() =>
                                          setLightboxImg({
                                            src: resolveMediaUrl(v),
                                            title: `${reg.id} — ${labelMap.get(k) || k}`,
                                          })
                                        }
                                      >
                                        View image
                                      </button>
                                    ) : (
                                      v || "—"
                                    )}
                                  </div>
                                ))}
                              </td>
                            )}
                            <td className="cell-nowrap">
                              {formatTimestamp(reg.submittedAt)}
                            </td>
                            <td>
                              <div className="row-actions">
                                <button
                                  type="button"
                                  className="btn-sm"
                                  onClick={() => setViewingReg(reg)}
                                >
                                  View
                                </button>
                                {!isSubAdmin && (
                                  <button
                                    type="button"
                                    className="btn-sm btn-danger"
                                    onClick={async () => {
                                      if (
                                        window.confirm(
                                          `Delete registration ${reg.id}?`,
                                        )
                                      ) {
                                        try {
                                          await onDeleteRegistration(reg.id);
                                          notify(`Deleted ${reg.id}`);
                                        } catch (err) {
                                          notify(
                                            err.message ||
                                              "Failed to delete registration.",
                                          );
                                        }
                                      }
                                    }}
                                  >
                                    Delete
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ==================== EVENTS & FORMS TAB ==================== */}
        {activeTab === "events" && (
          <div className="admin-panel-section">
            <div className="panel-card">
              <div className="panel-card-header">
                <div>
                  <h2>
                    {isSubAdmin
                      ? "Events Overview"
                      : "Manage Events & Registration Forms"}
                  </h2>
                  <p>
                    {isSubAdmin
                      ? "Check event details, registration status, and download participant sheets."
                      : "Create events, edit details, customize form fields per event, and share direct registration links."}
                  </p>
                </div>
                {!isSubAdmin && (
                  <button
                    type="button"
                    className="button button-orange button-compact"
                    onClick={openCreateEvent}
                  >
                    + Add New Event
                  </button>
                )}
              </div>

              {events.length === 0 ? (
                <div className="admin-empty">
                  No events created yet. Click &ldquo;+ Add New Event&rdquo;.
                </div>
              ) : (
                <div className="events-manage-grid">
                  {events.map((evt) => {
                    const count = registrations.filter(
                      (r) => r.eventId === evt.id,
                    ).length;
                    const regStatus =
                      evt.registrationStatus ||
                      (evt.isOpen === false ? "closed" : "open");
                    return (
                      <div className="event-manage-card" key={evt.id}>
                        <div className="event-manage-top">
                          <div>
                            <span
                              className={`status-pill ${
                                regStatus === "open"
                                  ? "verified"
                                  : regStatus === "upcoming"
                                    ? "upcoming"
                                    : "rejected"
                              }`}
                            >
                              {regStatus === "open"
                                ? "Open"
                                : regStatus === "upcoming"
                                  ? "Not Started"
                                  : "Closed"}
                            </span>
                            <h3>{evt.title}</h3>
                            <p className="cell-sub">
                              {evt.date || "TBA"} · {evt.venue || "TBA"}
                            </p>
                          </div>
                          <div className="event-manage-count">
                            <strong>
                              {count}
                              {evt.maxRegistrations > 0
                                ? `/${evt.maxRegistrations}`
                                : ""}
                            </strong>
                            <span>
                              {evt.maxRegistrations > 0 &&
                              count >= evt.maxRegistrations
                                ? "Full"
                                : "Entries"}
                            </span>
                          </div>
                        </div>

                        <div className="event-manage-meta">
                          <span>Fee: {evt.entryFee || "Free"}</span>
                          {showCollection && (
                            <span>
                              Collection:{" "}
                              {formatCurrencyINR(
                                stats.eventRevenueMap.get(evt.id)?.total || 0,
                              )}
                            </span>
                          )}
                          <span>Team: {evt.teamSize || "Individual"}</span>
                          <span>{(evt.fields || []).length} form fields</span>
                          <span className={evt.qrImage ? "qr-set-tag" : ""}>
                            {evt.qrImage ? "✓ QR" : "No QR"}
                          </span>
                          <span className={evt.rulebookUrl ? "qr-set-tag" : ""}>
                            {evt.rulebookUrl ? "✓ Rulebook" : "No Rulebook"}
                          </span>
                          <span className={evt.whatsappLink ? "qr-set-tag" : ""}>
                            {evt.whatsappLink ? "✓ WhatsApp" : "No WhatsApp"}
                          </span>
                        </div>

                        <div className="event-manage-actions">
                          {isSubAdmin ? (
                            <>
                              <button
                                type="button"
                                className="btn-sm"
                                onClick={() => {
                                  setFilterEventId(evt.id);
                                  setActiveTab("registrations");
                                }}
                              >
                                View Registrations
                              </button>
                              <button
                                type="button"
                                className="btn-sm"
                                onClick={() =>
                                  onNavigate(`/register/${evt.id}`)
                                }
                              >
                                Preview Form ↗
                              </button>
                              <button
                                type="button"
                                className="btn-sm btn-excel"
                                onClick={() => handleDownloadEventExcel(evt)}
                              >
                                ↓ .xlsx
                              </button>
                              <button
                                type="button"
                                className="btn-sm"
                                onClick={() => handleCopyFormLink(evt.id)}
                              >
                                Copy Form Link
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                className="btn-sm"
                                onClick={() => openQrModal(evt)}
                              >
                                {evt.qrImage ? "Update QR" : "+ Add QR Image"}
                              </button>
                              <button
                                type="button"
                                className="btn-sm"
                                onClick={() => openFormBuilder(evt)}
                              >
                                Edit Form Fields
                              </button>
                              <button
                                type="button"
                                className="btn-sm"
                                onClick={() => openEditEvent(evt)}
                              >
                                Edit Details
                              </button>
                              <button
                                type="button"
                                className="btn-sm btn-excel"
                                onClick={() => handleDownloadEventExcel(evt)}
                              >
                                ↓ .xlsx
                              </button>
                              <button
                                type="button"
                                className="btn-sm"
                                onClick={() => handleCopyFormLink(evt.id)}
                              >
                                Copy Form Link
                              </button>
                              <button
                                type="button"
                                className="btn-sm"
                                onClick={() =>
                                  onNavigate(`/register/${evt.id}`)
                                }
                              >
                                Preview Form ↗
                              </button>
                              <button
                                type="button"
                                className="btn-sm btn-primary-sm"
                                onClick={() => openStatusModal(evt)}
                              >
                                Edit Status Page
                              </button>
                              <select
                                className={`status-select ${
                                  regStatus === "open"
                                    ? "verified"
                                    : regStatus === "upcoming"
                                      ? "upcoming"
                                      : "rejected"
                                }`}
                                aria-label={`Registration status for ${evt.title}`}
                                value={regStatus}
                                onChange={(e) =>
                                  handleChangeEventStatus(
                                    evt.id,
                                    e.target.value,
                                  )
                                }
                              >
                                <option value="open">Open</option>
                                <option value="upcoming">Not Started</option>
                                <option value="closed">Closed</option>
                              </select>
                              <button
                                type="button"
                                className="btn-sm btn-danger"
                                onClick={() => handleDeleteEvent(evt)}
                              >
                                Delete
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ==================== COORDINATORS TAB ==================== */}
        {!isSubAdmin && activeTab === "coordinators" && (
          <div className="admin-panel-section settings-grid">
            <div className="panel-card">
              <h2>
                {coordEditId ? "Edit Coordinator Account" : "Create Coordinator Account"}
              </h2>
              <p className="panel-sub">
                Assign a coordinator to one event. They can log in at{" "}
                <code>#/coordinator</code> to manage ONLY that event&apos;s
                status, winning teams, and registrations.
              </p>
              <form onSubmit={handleSaveCoordinator} className="settings-form">
                <div className="form-field">
                  <label>Coordinator Full Name</label>
                  <input
                    type="text"
                    value={coordDraft.name}
                    onChange={(e) =>
                      setCoordDraft({ ...coordDraft, name: e.target.value })
                    }
                    placeholder="e.g. Rohan Patil"
                    required
                  />
                </div>
                <div className="form-field">
                  <label>Username (stored in MongoDB)</label>
                  <input
                    type="text"
                    value={coordDraft.username}
                    onChange={(e) =>
                      setCoordDraft({ ...coordDraft, username: e.target.value })
                    }
                    placeholder="e.g. ff_coordinator"
                    required
                  />
                </div>
                <div className="form-field">
                  <label>
                    {coordEditId
                      ? "New Password (leave blank to keep current)"
                      : "Password"}
                  </label>
                  <input
                    type="password"
                    value={coordDraft.password}
                    onChange={(e) =>
                      setCoordDraft({ ...coordDraft, password: e.target.value })
                    }
                    placeholder="Minimum 4 characters"
                    required={!coordEditId}
                  />
                </div>
                <div className="form-field">
                  <label>Assigned Event *</label>
                  <select
                    value={coordDraft.eventId}
                    onChange={(e) =>
                      setCoordDraft({ ...coordDraft, eventId: e.target.value })
                    }
                    required
                  >
                    <option value="">Select event...</option>
                    {events.map((evt) => (
                      <option key={evt.id} value={evt.id}>
                        {evt.title}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="header-btn-group">
                  <button
                    type="submit"
                    className="button button-orange button-compact"
                    disabled={busySaving}
                  >
                    {busySaving
                      ? "Saving..."
                      : coordEditId
                        ? "Save Changes"
                        : "Create Coordinator"}
                  </button>
                  {coordEditId && (
                    <button
                      type="button"
                      className="btn-outline"
                      onClick={() => {
                        setCoordEditId(null);
                        setCoordDraft({
                          name: "",
                          username: "",
                          password: "",
                          eventId: "",
                        });
                      }}
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </form>
            </div>

            <div className="panel-card">
              <div className="panel-card-header">
                <div>
                  <h2>Existing Coordinators ({coordinators.length})</h2>
                  <p>Share the coordinator login link with each account holder.</p>
                </div>
                <button
                  type="button"
                  className="btn-outline"
                  onClick={handleCopyCoordinatorUrl}
                >
                  Copy Login Link
                </button>
              </div>
              {coordLoading ? (
                <div className="admin-empty">Loading coordinators...</div>
              ) : coordinators.length === 0 ? (
                <div className="admin-empty">
                  No coordinator accounts created yet.
                </div>
              ) : (
                <div className="admin-table-wrap">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Name / Username</th>
                        <th>Assigned Event</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {coordinators.map((coord) => {
                        const evt = eventMap.get(coord.eventId);
                        return (
                          <tr key={coord.id}>
                            <td>
                              <strong>{coord.name}</strong>
                              <div className="cell-sub">
                                <code>{coord.username}</code>
                              </div>
                            </td>
                            <td>{evt?.title || coord.eventId}</td>
                            <td>
                              <div className="row-actions">
                                <button
                                  type="button"
                                  className="btn-sm"
                                  onClick={() => {
                                    setCoordEditId(coord.id);
                                    setCoordDraft({
                                      name: coord.name || "",
                                      username: coord.username || "",
                                      password: "",
                                      eventId: coord.eventId || "",
                                    });
                                  }}
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  className="btn-sm btn-danger"
                                  onClick={() => handleDeleteCoordinator(coord)}
                                >
                                  Delete
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ==================== SCORE LIST TAB ==================== */}
        {!isSubAdmin && activeTab === "winners" && (
          <div className="admin-panel-section">
            <div className="panel-card">
              <div className="panel-card-header">
                <div>
                  <h2>Result &amp; Winners</h2>
                  <p className="panel-sub">
                    Select an event to manage its result table, or hide the
                    Result tab from the navigation bar.
                  </p>
                </div>
                <label className="checkbox-label">
                  <input
                    type="checkbox"
                    checked={siteSettings.showScoresNav !== false}
                    onChange={async (e) => {
                      const nextVal = e.target.checked;
                      if (onSiteSettingsUpdated) {
                        onSiteSettingsUpdated({ showScoresNav: nextVal });
                      }
                      const updated = await updateSiteSettingsApi({
                        showScoresNav: nextVal,
                      });
                      if (onSiteSettingsUpdated) onSiteSettingsUpdated(updated);
                      notify(
                        updated.showScoresNav
                          ? "Result tab is now visible in the navigation bar."
                          : "Result tab is now hidden from the navigation bar.",
                      );
                    }}
                  />
                  Show Result Tab in Navigation Bar
                </label>
              </div>

              {events.length === 0 ? (
                <div className="admin-empty">No events created yet.</div>
              ) : (
                <>
                  <div
                    className="winners-mode-tabs"
                    style={{ marginBottom: "18px" }}
                  >
                    {events.map((evt) => (
                      <button
                        type="button"
                        key={evt.id}
                        className={`winners-mode-btn ${winnersTabEventId === evt.id ? "is-active" : ""}`}
                        onClick={() => {
                          setWinnersTabEventId(evt.id);
                          loadWinnersDraftFromEvent(evt);
                        }}
                      >
                        {evt.title}
                      </button>
                    ))}
                  </div>

                  {eventMap.get(winnersTabEventId) && (
                    <form
                      onSubmit={handleSaveWinnersTab}
                      className="settings-form"
                    >
                      <label className="checkbox-label">
                        <input
                          type="checkbox"
                          checked={winnersDraft.showScoreList}
                          onChange={(e) =>
                            setWinnersDraft({
                              ...winnersDraft,
                              showScoreList: e.target.checked,
                              showWinners: false,
                            })
                          }
                        />
                        Show Result to Users
                      </label>
                      <div
                        className="row-actions"
                        style={{
                          justifyContent: "space-between",
                          alignItems: "center",
                          flexWrap: "wrap",
                        }}
                      >
                        {Array.isArray(
                          eventMap.get(winnersTabEventId)?.winners?.standings,
                        ) &&
                        eventMap
                          .get(winnersTabEventId)
                          .winners.standings.some((r) =>
                            r?.teamName?.trim(),
                          ) ? (
                          <span className="status-pill verified">
                            ✓ Result Saved in Database (
                            {
                              eventMap
                                .get(winnersTabEventId)
                                .winners.standings.filter((r) =>
                                  r?.teamName?.trim(),
                                ).length
                            }{" "}
                            Teams)
                          </span>
                        ) : (
                          <span className="status-pill upcoming">
                            Not Saved Yet
                          </span>
                        )}
                        <button
                          type="button"
                          className="btn-sm"
                          onClick={() =>
                            onNavigate(`/score/${winnersTabEventId}`)
                          }
                        >
                          Open Result Page ↗
                        </button>
                      </div>
                      <StandingsEditor
                        standings={winnersDraft.winners.standings}
                        columns={winnersDraft.winners.columns}
                        scoreGroups={
                          eventMap.get(winnersTabEventId)?.scoreGroups || []
                        }
                        registeredTeams={extractRegisteredTeamNames(
                          eventMap.get(winnersTabEventId),
                          registrations.filter(
                            (r) => r.eventId === winnersTabEventId,
                          ),
                        )}
                        onSaveGroups={async (nextStandings) => {
                          try {
                            await saveEventGroupsApi(
                              winnersTabEventId,
                              nextStandings,
                            );
                            if (onRefreshData) await onRefreshData();
                            notify("Groups created and saved to database!");
                          } catch (err) {
                            notify(err.message || "Failed to save groups.");
                          }
                        }}
                        onDeleteGroups={async () => {
                          try {
                            await deleteEventGroupsApi(winnersTabEventId);
                            if (onRefreshData) await onRefreshData();
                            notify("Groups deleted from database.");
                          } catch (err) {
                            notify(err.message || "Failed to delete groups.");
                          }
                        }}
                        onChange={(nextStandings) =>
                          setWinnersDraft((prev) => ({
                            ...prev,
                            winners: {
                              ...prev.winners,
                              standings: nextStandings,
                            },
                          }))
                        }
                        onColumnsChange={(nextColumns) =>
                          setWinnersDraft((prev) => ({
                            ...prev,
                            winners: {
                              ...prev.winners,
                              columns: nextColumns,
                            },
                          }))
                        }
                      />

                      <div>
                        <button
                          type="submit"
                          className="button button-orange button-compact"
                          disabled={busySaving}
                        >
                          {busySaving ? "Saving..." : "Save Result"}
                        </button>
                      </div>
                    </form>
                  )}
                </>
              )}
            </div>
          </div>
        )}

        {/* ==================== SETTINGS TAB ==================== */}
        {!isSubAdmin && activeTab === "settings" && (
          <div className="admin-panel-section settings-grid">
            <div className="panel-card">
              <h2>Registration Start Timer</h2>
              <p className="panel-sub">
                Configure the countdown timer shown above Event Highlights. When
                the timer stops, a registration button appears above it to
                redirect users to the Events page.
              </p>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setBusySaving(true);
                  try {
                    const isoTarget = timerDraft.registrationStartLocal
                      ? new Date(timerDraft.registrationStartLocal).toISOString()
                      : "";
                    const payload = {
                      showRegistrationTimer: timerDraft.showRegistrationTimer,
                      registrationStartAt: isoTarget,
                      registrationTimerTitle:
                        timerDraft.registrationTimerTitle.trim() ||
                        "Registration Starts In",
                      registrationTimerSubtitle:
                        timerDraft.registrationTimerSubtitle.trim(),
                      registrationOpenTitle:
                        timerDraft.registrationOpenTitle.trim() ||
                        "Registrations Are Now Open!",
                      registrationButtonText:
                        timerDraft.registrationButtonText.trim() ||
                        "Register Now",
                      showRegistrationButtonAfterTimer:
                        timerDraft.showRegistrationButtonAfterTimer,
                    };
                    const updated = await updateSiteSettingsApi(payload);
                    if (onSiteSettingsUpdated) onSiteSettingsUpdated(updated);
                    notify("Registration timer settings saved!");
                  } catch (err) {
                    notify(err.message || "Failed to save timer settings.");
                  } finally {
                    setBusySaving(false);
                  }
                }}
                className="settings-form"
              >
                <label className="checkbox-label">
                  <input
                    type="checkbox"
                    checked={timerDraft.showRegistrationTimer}
                    onChange={(e) =>
                      setTimerDraft((prev) => ({
                        ...prev,
                        showRegistrationTimer: e.target.checked,
                      }))
                    }
                  />
                  Show Registration Timer on Home Page
                </label>

                <div className="form-field">
                  <label htmlFor="timer-start-at">
                    Registration Start Date &amp; Time
                  </label>
                  <input
                    id="timer-start-at"
                    type="datetime-local"
                    value={timerDraft.registrationStartLocal}
                    onChange={(e) =>
                      setTimerDraft((prev) => ({
                        ...prev,
                        registrationStartLocal: e.target.value,
                      }))
                    }
                  />
                  <div className="row-actions" style={{ marginTop: "6px", flexWrap: "wrap" }}>
                    {[
                      { label: "+10 Min", ms: 10 * 60 * 1000 },
                      { label: "+1 Hour", ms: 60 * 60 * 1000 },
                      { label: "+1 Day", ms: 24 * 60 * 60 * 1000 },
                    ].map((preset) => (
                      <button
                        type="button"
                        key={preset.label}
                        className="btn-sm"
                        onClick={() =>
                          setTimerDraft((prev) => ({
                            ...prev,
                            showRegistrationTimer: true,
                            registrationStartLocal: toLocalInputVal(
                              new Date(Date.now() + preset.ms).toISOString(),
                            ),
                          }))
                        }
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="form-field">
                  <label htmlFor="timer-title">Countdown Title</label>
                  <input
                    id="timer-title"
                    type="text"
                    value={timerDraft.registrationTimerTitle}
                    onChange={(e) =>
                      setTimerDraft((prev) => ({
                        ...prev,
                        registrationTimerTitle: e.target.value,
                      }))
                    }
                    placeholder="Registration Starts In"
                  />
                </div>

                <div className="form-field">
                  <label htmlFor="timer-subtitle">Countdown Subtitle</label>
                  <input
                    id="timer-subtitle"
                    type="text"
                    value={timerDraft.registrationTimerSubtitle}
                    onChange={(e) =>
                      setTimerDraft((prev) => ({
                        ...prev,
                        registrationTimerSubtitle: e.target.value,
                      }))
                    }
                    placeholder="Get ready! Event registrations will open soon."
                  />
                </div>

                <div className="form-field">
                  <label htmlFor="timer-open-title">
                    Title After Timer Stops
                  </label>
                  <input
                    id="timer-open-title"
                    type="text"
                    value={timerDraft.registrationOpenTitle}
                    onChange={(e) =>
                      setTimerDraft((prev) => ({
                        ...prev,
                        registrationOpenTitle: e.target.value,
                      }))
                    }
                    placeholder="Registrations Are Now Open!"
                  />
                </div>

                <div className="form-field">
                  <label htmlFor="timer-btn-text">
                    Registration Button Text
                  </label>
                  <input
                    id="timer-btn-text"
                    type="text"
                    value={timerDraft.registrationButtonText}
                    onChange={(e) =>
                      setTimerDraft((prev) => ({
                        ...prev,
                        registrationButtonText: e.target.value,
                      }))
                    }
                    placeholder="Register Now"
                  />
                </div>

                <label className="checkbox-label">
                  <input
                    type="checkbox"
                    checked={timerDraft.showRegistrationButtonAfterTimer}
                    onChange={(e) =>
                      setTimerDraft((prev) => ({
                        ...prev,
                        showRegistrationButtonAfterTimer: e.target.checked,
                      }))
                    }
                  />
                  Show Registration Button Above Timer After Countdown Stops
                </label>

                <div className="row-actions" style={{ flexWrap: "wrap" }}>
                  <button
                    type="submit"
                    className="button button-orange button-compact"
                    disabled={busySaving}
                  >
                    {busySaving ? "Saving..." : "Save Timer Settings"}
                  </button>
                  <button
                    type="button"
                    className="btn-outline"
                    disabled={busySaving}
                    onClick={async () => {
                      setBusySaving(true);
                      try {
                        const updated = await updateSiteSettingsApi({
                          ...timerDraft,
                          registrationStartAt: "",
                        });
                        setTimerDraft((prev) => ({
                          ...prev,
                          registrationStartLocal: "",
                        }));
                        if (onSiteSettingsUpdated) {
                          onSiteSettingsUpdated(updated);
                        }
                        notify("Timer stopped — Registration button is now live!");
                      } catch (err) {
                        notify(err.message || "Failed to stop timer.");
                      } finally {
                        setBusySaving(false);
                      }
                    }}
                  >
                    Stop Timer Now
                  </button>
                </div>
              </form>
            </div>

            <div className="panel-card">
              <h2>Event Schedule (Day 1 &amp; Day 2)</h2>
              <p className="panel-sub">
                Edit the Day 1 and Day 2 event schedule table shown above the
                countdown timer on the home page.
              </p>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setBusySaving(true);
                  try {
                    const cleanRows = (rows) =>
                      rows
                        .map((r) => ({
                          time: String(r.time || "").trim(),
                          event: String(r.event || "").trim(),
                          venue: String(r.venue || "").trim(),
                        }))
                        .filter((r) => r.time || r.event || r.venue);
                    const updated = await updateSiteSettingsApi({
                      showEventSchedule: scheduleDraft.showEventSchedule,
                      eventSchedule: {
                        day1Label:
                          scheduleDraft.day1Label.trim() || "Day 1",
                        day1Rows: cleanRows(scheduleDraft.day1Rows),
                        day2Label:
                          scheduleDraft.day2Label.trim() || "Day 2",
                        day2Rows: cleanRows(scheduleDraft.day2Rows),
                      },
                    });
                    if (onSiteSettingsUpdated) onSiteSettingsUpdated(updated);
                    notify("Event schedule saved!");
                  } catch (err) {
                    notify(err.message || "Failed to save event schedule.");
                  } finally {
                    setBusySaving(false);
                  }
                }}
                className="settings-form"
              >
                <label className="checkbox-label">
                  <input
                    type="checkbox"
                    checked={scheduleDraft.showEventSchedule}
                    onChange={(e) =>
                      setScheduleDraft((prev) => ({
                        ...prev,
                        showEventSchedule: e.target.checked,
                      }))
                    }
                  />
                  Show Event Schedule Above Timer
                </label>

                <div className="winners-mode-tabs">
                  <button
                    type="button"
                    className={`winners-mode-btn ${scheduleEditDay === "day1" ? "is-active" : ""}`}
                    onClick={() => setScheduleEditDay("day1")}
                  >
                    {scheduleDraft.day1Label || "Day 1"} (
                    {scheduleDraft.day1Rows.length})
                  </button>
                  <button
                    type="button"
                    className={`winners-mode-btn ${scheduleEditDay === "day2" ? "is-active" : ""}`}
                    onClick={() => setScheduleEditDay("day2")}
                  >
                    {scheduleDraft.day2Label || "Day 2"} (
                    {scheduleDraft.day2Rows.length})
                  </button>
                </div>

                {(() => {
                  const isDay1 = scheduleEditDay === "day1";
                  const labelKey = isDay1 ? "day1Label" : "day2Label";
                  const rowsKey = isDay1 ? "day1Rows" : "day2Rows";
                  const dayRows = scheduleDraft[rowsKey] || [];
                  const updateDayRows = (next) =>
                    setScheduleDraft((prev) => ({ ...prev, [rowsKey]: next }));

                  return (
                    <div style={{ display: "grid", gap: "12px" }}>
                      <div className="form-field">
                        <label>
                          {isDay1 ? "Day 1" : "Day 2"} Tab Label
                        </label>
                        <input
                          type="text"
                          value={scheduleDraft[labelKey]}
                          onChange={(e) =>
                            setScheduleDraft((prev) => ({
                              ...prev,
                              [labelKey]: e.target.value,
                            }))
                          }
                          placeholder={isDay1 ? "e.g. Day 1 (12 Mar)" : "e.g. Day 2 (13 Mar)"}
                        />
                      </div>

                      <div className="row-actions" style={{ justifyContent: "space-between", alignItems: "center" }}>
                        <strong style={{ fontSize: "13px" }}>
                          Schedule Rows ({dayRows.length})
                        </strong>
                        <button
                          type="button"
                          className="btn-sm btn-primary-sm"
                          onClick={() =>
                            updateDayRows([
                              ...dayRows,
                              { time: "", event: "", venue: "" },
                            ])
                          }
                        >
                          + Add Row
                        </button>
                      </div>

                      {dayRows.length === 0 ? (
                        <div className="admin-empty" style={{ padding: "14px" }}>
                          No schedule rows for {scheduleDraft[labelKey] || (isDay1 ? "Day 1" : "Day 2")}. Click &ldquo;+ Add Row&rdquo; to add one.
                        </div>
                      ) : (
                        <div className="standings-editor-list">
                          {dayRows.map((row, idx) => (
                            <div className="standings-editor-row" key={idx}>
                              <div className="form-field standings-col-metric">
                                <label>Time</label>
                                <input
                                  type="text"
                                  value={row.time}
                                  onChange={(e) =>
                                    updateDayRows(
                                      dayRows.map((r, i) =>
                                        i === idx
                                          ? { ...r, time: e.target.value }
                                          : r,
                                      ),
                                    )
                                  }
                                  placeholder="e.g. 10:00 AM - 11:30 AM"
                                />
                              </div>
                              <div className="form-field standings-col-team">
                                <label>Event / Activity</label>
                                <input
                                  type="text"
                                  value={row.event}
                                  onChange={(e) =>
                                    updateDayRows(
                                      dayRows.map((r, i) =>
                                        i === idx
                                          ? { ...r, event: e.target.value }
                                          : r,
                                      ),
                                    )
                                  }
                                  placeholder="e.g. Inauguration / Bridge Making"
                                />
                              </div>
                              <div className="form-field standings-col-metric">
                                <label>Venue / Details</label>
                                <input
                                  type="text"
                                  value={row.venue}
                                  onChange={(e) =>
                                    updateDayRows(
                                      dayRows.map((r, i) =>
                                        i === idx
                                          ? { ...r, venue: e.target.value }
                                          : r,
                                      ),
                                    )
                                  }
                                  placeholder="e.g. Main Auditorium"
                                />
                              </div>
                              <div className="standings-col-actions">
                                <button
                                  type="button"
                                  className="btn-sm"
                                  disabled={idx === 0}
                                  onClick={() => {
                                    const copy = [...dayRows];
                                    [copy[idx], copy[idx - 1]] = [
                                      copy[idx - 1],
                                      copy[idx],
                                    ];
                                    updateDayRows(copy);
                                  }}
                                  title="Move up"
                                >
                                  ↑
                                </button>
                                <button
                                  type="button"
                                  className="btn-sm"
                                  disabled={idx === dayRows.length - 1}
                                  onClick={() => {
                                    const copy = [...dayRows];
                                    [copy[idx], copy[idx + 1]] = [
                                      copy[idx + 1],
                                      copy[idx],
                                    ];
                                    updateDayRows(copy);
                                  }}
                                  title="Move down"
                                >
                                  ↓
                                </button>
                                <button
                                  type="button"
                                  className="btn-sm btn-danger"
                                  onClick={() =>
                                    updateDayRows(
                                      dayRows.filter((_, i) => i !== idx),
                                    )
                                  }
                                  title="Remove row"
                                >
                                  ×
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })()}

                <div>
                  <button
                    type="submit"
                    className="button button-orange button-compact"
                    disabled={busySaving}
                  >
                    {busySaving ? "Saving..." : "Save Schedule"}
                  </button>
                </div>
              </form>
            </div>

            <div className="panel-card">
              <h2>Change Admin Credentials</h2>
              <p className="panel-sub">
                Update your admin username and password stored hashed in MongoDB.
              </p>
              <form
                onSubmit={handleUpdateCredentials}
                className="settings-form"
              >
                <div className="form-field">
                  <label htmlFor="cred-user">Admin Username</label>
                  <input
                    id="cred-user"
                    type="text"
                    value={credUser}
                    onChange={(e) => setCredUser(e.target.value)}
                    required
                  />
                </div>
                <div className="form-field">
                  <label htmlFor="cred-pass">New Password</label>
                  <input
                    id="cred-pass"
                    type="password"
                    value={credPass}
                    onChange={(e) => setCredPass(e.target.value)}
                    placeholder="Enter new password"
                    required
                  />
                </div>
                <div className="form-field">
                  <label htmlFor="cred-confirm">Confirm New Password</label>
                  <input
                    id="cred-confirm"
                    type="password"
                    value={credConfirm}
                    onChange={(e) => setCredConfirm(e.target.value)}
                    placeholder="Repeat new password"
                    required
                  />
                </div>
                <button type="submit" className="button button-orange button-compact">
                  Save Credentials
                </button>
              </form>
            </div>

            <div className="panel-card">
              <h2>Backup &amp; Data Management</h2>
              <p className="panel-sub">
                Export or restore all events and registrations as JSON, or
                download the full Excel report.
              </p>
              <div className="settings-actions">
                <button
                  type="button"
                  className="button button-orange button-compact"
                  onClick={handleDownloadAllExcel}
                >
                  ↓ Download Full Excel (.xlsx)
                </button>
                <button
                  type="button"
                  className="btn-outline"
                  onClick={handleExportJsonBackup}
                >
                  Export JSON Backup
                </button>
                <label className="btn-outline file-upload-btn">
                  Import JSON Backup
                  <input
                    type="file"
                    accept="application/json"
                    onChange={handleImportJsonBackup}
                  />
                </label>
                <button
                  type="button"
                  className="btn-outline"
                  onClick={async () => {
                    if (
                      window.confirm(
                        "Reset events list back to default FREE FIRE and BGMI events?",
                      )
                    ) {
                      try {
                        await onResetEvents();
                        notify("Default events restored.");
                      } catch (err) {
                        notify(err.message || "Failed to reset events.");
                      }
                    }
                  }}
                >
                  Reset Default Events
                </button>
                <button
                  type="button"
                  className="btn-sm btn-danger"
                  onClick={async () => {
                    if (
                      window.confirm(
                        "Permanently delete ALL saved registrations? Export Excel first if needed.",
                      )
                    ) {
                      try {
                        await onClearRegistrations();
                        notify("All registrations cleared.");
                      } catch (err) {
                        notify(
                          err.message || "Failed to clear registrations.",
                        );
                      }
                    }
                  }}
                >
                  Clear All Registrations
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ==================== SUB ADMINS TAB ==================== */}
        {!isSubAdmin && activeTab === "subadmins" && (
          <div className="admin-panel-section settings-grid">
            <div className="panel-card">
              <h2>
                {subAdminEditId
                  ? "Edit Sub Admin Account"
                  : "Create Sub Admin Account"}
              </h2>
              <p className="panel-sub">
                Sub admins sign in through the standard Admin login page and can
                only view events and registrations without editing.
              </p>
              <form onSubmit={handleSaveSubAdmin} className="settings-form">
                <div className="form-field">
                  <label>Full Name</label>
                  <input
                    type="text"
                    value={subAdminDraft.name}
                    onChange={(e) =>
                      setSubAdminDraft({
                        ...subAdminDraft,
                        name: e.target.value,
                      })
                    }
                    placeholder="e.g. Event Reviewer"
                    required
                  />
                </div>
                <div className="form-field">
                  <label>Username</label>
                  <input
                    type="text"
                    value={subAdminDraft.username}
                    onChange={(e) =>
                      setSubAdminDraft({
                        ...subAdminDraft,
                        username: e.target.value,
                      })
                    }
                    placeholder="e.g. subadmin1"
                    required
                  />
                </div>
                <div className="form-field">
                  <label>
                    {subAdminEditId
                      ? "New Password (leave blank to keep current)"
                      : "Password"}
                  </label>
                  <input
                    type="password"
                    value={subAdminDraft.password}
                    onChange={(e) =>
                      setSubAdminDraft({
                        ...subAdminDraft,
                        password: e.target.value,
                      })
                    }
                    placeholder="Minimum 4 characters"
                    required={!subAdminEditId}
                  />
                </div>
                {subAdminError && <p className="field-error">{subAdminError}</p>}
                <div className="header-btn-group">
                  <button
                    type="submit"
                    className="button button-orange button-compact"
                    disabled={busySaving}
                  >
                    {busySaving
                      ? "Saving..."
                      : subAdminEditId
                        ? "Save Changes"
                        : "Create Sub Admin"}
                  </button>
                  {subAdminEditId && (
                    <button
                      type="button"
                      className="btn-outline"
                      onClick={() => {
                        setSubAdminEditId(null);
                        setSubAdminDraft({
                          name: "",
                          username: "",
                          password: "",
                        });
                      }}
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </form>
            </div>

            <div className="panel-card">
              <div className="panel-card-header">
                <div>
                  <h2>Existing Sub Admins ({subAdmins.length})</h2>
                  <p className="panel-sub">
                    Manage sub-admin accounts with view-only access to the
                    dashboard.
                  </p>
                </div>
                <button
                  type="button"
                  className={
                    siteSettings.showSubAdminCollection !== false
                      ? "button button-orange button-compact"
                      : "btn-outline"
                  }
                  onClick={handleToggleSubAdminCollection}
                >
                  Collection &amp; Total Collection:{" "}
                  {siteSettings.showSubAdminCollection !== false ? "ON" : "OFF"}
                </button>
              </div>
              {subAdminLoading ? (
                <div className="admin-empty">Loading sub admins...</div>
              ) : subAdmins.length === 0 ? (
                <div className="admin-empty">
                  No sub-admin accounts created yet.
                </div>
              ) : (
                <div className="admin-table-wrap">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Name / Username</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {subAdmins.map((acc) => (
                        <tr key={acc.id}>
                          <td>
                            <strong>{acc.name}</strong>
                            <div className="cell-sub">
                              <code>{acc.username}</code>
                            </div>
                          </td>
                          <td>
                            <div className="row-actions">
                              <button
                                type="button"
                                className="btn-sm"
                                onClick={() => {
                                  setSubAdminEditId(acc.id);
                                  setSubAdminDraft({
                                    name: acc.name || "",
                                    username: acc.username || "",
                                    password: "",
                                  });
                                }}
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                className="btn-sm btn-danger"
                                onClick={() => handleDeleteSubAdmin(acc)}
                              >
                                Delete
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* ==================== REGISTRATION DETAIL MODAL ==================== */}
      {viewingReg && (
        <div
          className="modal-backdrop"
          onClick={(e) => e.target === e.currentTarget && setViewingReg(null)}
        >
          <div className="admin-modal" role="dialog" aria-modal="true">
            <button
              type="button"
              className="modal-close"
              onClick={() => setViewingReg(null)}
            >
              ×
            </button>
            <p className="eyebrow dark">
              <span className="eyebrow-line"></span> REGISTRATION DETAILS
            </p>
            <h2>{viewingReg.id}</h2>
            <p className="cell-sub">
              Event:{" "}
              <strong>
                {eventMap.get(viewingReg.eventId)?.title ||
                  viewingReg.eventTitle}
              </strong>{" "}
              · Submitted: {formatTimestamp(viewingReg.submittedAt)}
            </p>
            <div className="detail-kv-list">
              {Object.entries(viewingReg.data || {}).map(([key, value]) => {
                const evt = eventMap.get(viewingReg.eventId);
                const field = evt?.fields?.find((f) => f.id === key);
                const isImg = field?.type === "image" || isImageValue(value);
                return (
                  <div className="detail-kv-row" key={key}>
                    <span>{field?.label || key}</span>
                    {isImg && value ? (
                      <div className="detail-img-wrap">
                        <button
                          type="button"
                          className="table-img-btn"
                          onClick={() =>
                            setLightboxImg({
                              src: resolveMediaUrl(value),
                              title: `${viewingReg.id} — ${field?.label || key}`,
                            })
                          }
                        >
                          <img
                            src={resolveMediaUrl(value)}
                            alt={field?.label || key}
                            className="detail-img-preview"
                          />
                        </button>
                        <a
                          href={resolveMediaUrl(value)}
                          target="_blank"
                          rel="noreferrer"
                          className="btn-sm"
                        >
                          Open Full Size ↗
                        </a>
                      </div>
                    ) : (
                      <strong>{value || "—"}</strong>
                    )}
                  </div>
                );
              })}
            </div>
            <div className="admin-modal-footer">
              <button
                type="button"
                className="btn-outline"
                onClick={() => setViewingReg(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== CREATE / EDIT EVENT MODAL ==================== */}
      {editingEventId !== null && (
        <div
          className="modal-backdrop"
          onClick={(e) =>
            e.target === e.currentTarget && setEditingEventId(null)
          }
        >
          <div className="admin-modal admin-modal-wide" role="dialog" aria-modal="true">
            <button
              type="button"
              className="modal-close"
              onClick={() => setEditingEventId(null)}
            >
              ×
            </button>
            <p className="eyebrow dark">
              <span className="eyebrow-line"></span>{" "}
              {editingEventId === "__new__" ? "NEW EVENT" : "EDIT EVENT"}
            </p>
            <h2>
              {editingEventId === "__new__"
                ? "Create Event"
                : `Edit ${eventDraft.title}`}
            </h2>
            <form onSubmit={handleSaveEventDraft} className="event-draft-form">
              <div className="form-grid">
                <div className="form-field">
                  <label>Event Title *</label>
                  <input
                    type="text"
                    required
                    value={eventDraft.title}
                    onChange={(e) =>
                      setEventDraft({ ...eventDraft, title: e.target.value })
                    }
                    placeholder="e.g. Bridge Building Challenge"
                  />
                </div>
                <div className="form-field">
                  <label>Date</label>
                  <input
                    type="text"
                    value={eventDraft.date}
                    onChange={(e) =>
                      setEventDraft({ ...eventDraft, date: e.target.value })
                    }
                    placeholder="e.g. 28/09/2026"
                  />
                </div>
                <div className="form-field">
                  <label>Venue</label>
                  <input
                    type="text"
                    value={eventDraft.venue}
                    onChange={(e) =>
                      setEventDraft({ ...eventDraft, venue: e.target.value })
                    }
                    placeholder="e.g. Seminar Hall 304"
                  />
                </div>
                <div className="form-field">
                  <label>Team Size</label>
                  <input
                    type="text"
                    value={eventDraft.teamSize}
                    onChange={(e) =>
                      setEventDraft({ ...eventDraft, teamSize: e.target.value })
                    }
                    placeholder="e.g. 4 students / Individual"
                  />
                </div>
                <div className="form-field">
                  <label>Entry Fee</label>
                  <input
                    type="text"
                    value={eventDraft.entryFee}
                    onChange={(e) =>
                      setEventDraft({ ...eventDraft, entryFee: e.target.value })
                    }
                    placeholder="e.g. ₹200 or Free"
                  />
                </div>
                <div className="form-field">
                  <label>Max Registrations (0 or blank = Unlimited)</label>
                  <input
                    type="number"
                    min="0"
                    value={eventDraft.maxRegistrations}
                    onChange={(e) =>
                      setEventDraft({
                        ...eventDraft,
                        maxRegistrations: e.target.value,
                      })
                    }
                    placeholder="e.g. 50"
                  />
                </div>
                <div className="form-field">
                  <label>Card Image URL</label>
                  <input
                    type="url"
                    value={eventDraft.image}
                    onChange={(e) =>
                      setEventDraft({ ...eventDraft, image: e.target.value })
                    }
                    placeholder="https://..."
                  />
                </div>
                <div className="form-field">
                  <label>Coordinator Name</label>
                  <input
                    type="text"
                    value={eventDraft.EventCoordinatorName}
                    onChange={(e) =>
                      setEventDraft({
                        ...eventDraft,
                        EventCoordinatorName: e.target.value,
                      })
                    }
                    placeholder="e.g. Pranav Supekar"
                  />
                </div>
                <div className="form-field">
                  <label>Coordinator Phone</label>
                  <input
                    type="text"
                    value={eventDraft.EventCoordinatorNumber}
                    onChange={(e) =>
                      setEventDraft({
                        ...eventDraft,
                        EventCoordinatorNumber: e.target.value,
                      })
                    }
                    placeholder="e.g. 98XXXXXXXX"
                  />
                </div>
                <div className="form-field">
                  <label>1st Prize</label>
                  <input
                    type="text"
                    value={eventDraft.prizeFirst}
                    onChange={(e) =>
                      setEventDraft({
                        ...eventDraft,
                        prizeFirst: e.target.value,
                      })
                    }
                    placeholder="e.g. ₹3500"
                  />
                </div>
                <div className="form-field">
                  <label>2nd Prize</label>
                  <input
                    type="text"
                    value={eventDraft.prizeSecond}
                    onChange={(e) =>
                      setEventDraft({
                        ...eventDraft,
                        prizeSecond: e.target.value,
                      })
                    }
                    placeholder="e.g. ₹2200"
                  />
                </div>
                <div className="form-field">
                  <label>3rd Prize</label>
                  <input
                    type="text"
                    value={eventDraft.prizeThird}
                    onChange={(e) =>
                      setEventDraft({
                        ...eventDraft,
                        prizeThird: e.target.value,
                      })
                    }
                    placeholder="e.g. ₹1300"
                  />
                </div>
                <div className="form-field">
                  <label>Registration Status</label>
                  <select
                    value={eventDraft.registrationStatus}
                    onChange={(e) =>
                      setEventDraft({
                        ...eventDraft,
                        registrationStatus: e.target.value,
                        isOpen: e.target.value === "open",
                      })
                    }
                  >
                    <option value="upcoming">Registration Not Started (Coming Soon)</option>
                    <option value="open">Open (Accepting Entries)</option>
                    <option value="closed">Closed</option>
                  </select>
                </div>
                <div className="form-field is-wide">
                  <label>Event Description</label>
                  <textarea
                    rows="3"
                    value={eventDraft.description}
                    onChange={(e) =>
                      setEventDraft({
                        ...eventDraft,
                        description: e.target.value,
                      })
                    }
                    placeholder="Brief description shown on the event card and registration form."
                  />
                </div>
                <div className="form-field is-wide qr-admin-section">
                  <label>Payment QR Code Image (shown on registration form)</label>
                  <div className="qr-admin-controls">
                    <div className="qr-admin-inputs">
                      <label className="btn-outline file-upload-btn">
                        {qrUploading ? "Processing..." : "Upload QR Image (PNG/JPG)"}
                        <input
                          type="file"
                          accept="image/*"
                          disabled={qrUploading}
                          onChange={handleDraftQrUpload}
                        />
                      </label>
                      <input
                        type="text"
                        value={
                          eventDraft.qrImage?.startsWith("data:") ||
                          eventDraft.qrImage?.startsWith("/api/uploads/")
                            ? ""
                            : eventDraft.qrImage || ""
                        }
                        onChange={(e) =>
                          setEventDraft({
                            ...eventDraft,
                            qrImage: e.target.value,
                          })
                        }
                        placeholder={
                          eventDraft.qrImage?.startsWith("/api/uploads/") ||
                          eventDraft.qrImage?.startsWith("data:")
                            ? "QR image uploaded — paste a URL only to replace it"
                            : "Or paste QR image URL (https://...)"
                        }
                      />
                      <input
                        type="text"
                        value={eventDraft.upiId || ""}
                        onChange={(e) =>
                          setEventDraft({
                            ...eventDraft,
                            upiId: e.target.value,
                          })
                        }
                        placeholder="Optional UPI ID (e.g. cesa@upi)"
                      />
                      {eventDraft.qrImage && (
                        <button
                          type="button"
                          className="btn-sm btn-danger"
                          onClick={() =>
                            setEventDraft({ ...eventDraft, qrImage: "" })
                          }
                        >
                          Remove QR Image
                        </button>
                      )}
                    </div>
                    {eventDraft.qrImage && (
                      <div className="qr-admin-preview">
                        <img
                          src={resolveMediaUrl(eventDraft.qrImage)}
                          alt="QR preview"
                        />
                        <span>QR Preview</span>
                      </div>
                    )}
                  </div>
                </div>
                <div className="form-field is-wide qr-admin-section">
                  <label>Rulebook File (PDF / DOC / Image — downloadable by students)</label>
                  <div className="qr-admin-inputs">
                    <label className="btn-outline file-upload-btn">
                      {rulebookUploading
                        ? "Uploading Rulebook..."
                        : "Upload Rulebook (PDF / DOC / Image)"}
                      <input
                        type="file"
                        accept=".pdf,.doc,.docx,image/*"
                        disabled={rulebookUploading}
                        onChange={handleDraftRulebookUpload}
                      />
                    </label>
                    <input
                      type="text"
                      value={
                        eventDraft.rulebookUrl?.startsWith("/api/uploads/")
                          ? ""
                          : eventDraft.rulebookUrl || ""
                      }
                      onChange={(e) =>
                        setEventDraft({
                          ...eventDraft,
                          rulebookUrl: e.target.value,
                          rulebookName: "",
                        })
                      }
                      placeholder={
                        eventDraft.rulebookUrl?.startsWith("/api/uploads/")
                          ? `Uploaded: ${eventDraft.rulebookName || "rulebook"} — paste URL only to replace`
                          : "Or paste Rulebook URL (Google Drive / PDF link)"
                      }
                    />
                    {eventDraft.rulebookUrl && (
                      <div className="row-actions">
                        <a
                          href={resolveRulebookUrl(eventDraft.rulebookUrl)}
                          target="_blank"
                          rel="noreferrer"
                          className="btn-sm btn-primary-sm"
                        >
                          ↓ Preview / Download ({eventDraft.rulebookName || "Rulebook"})
                        </a>
                        <button
                          type="button"
                          className="btn-sm btn-danger"
                          onClick={() =>
                            setEventDraft({
                              ...eventDraft,
                              rulebookUrl: "",
                              rulebookName: "",
                            })
                          }
                        >
                          Remove Rulebook
                        </button>
                      </div>
                    )}
                  </div>
                </div>
                <div className="form-field is-wide">
                  <label>WhatsApp Group Invite Link (shown after registration)</label>
                  <input
                    type="text"
                    value={eventDraft.whatsappLink || ""}
                    onChange={(e) =>
                      setEventDraft({
                        ...eventDraft,
                        whatsappLink: e.target.value,
                      })
                    }
                    placeholder="https://chat.whatsapp.com/..."
                  />
                </div>
              </div>
              <div className="admin-modal-footer">
                <button
                  type="submit"
                  className="button button-orange button-compact"
                  disabled={busySaving || qrUploading || rulebookUploading}
                >
                  {busySaving
                    ? "Saving..."
                    : editingEventId === "__new__"
                      ? "Create Event"
                      : "Save Changes"}
                </button>
                <button
                  type="button"
                  className="btn-outline"
                  onClick={() => setEditingEventId(null)}
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== WINNING TEAMS MODAL ==================== */}
      {winnersModalEventId && (
        <div
          className="modal-backdrop"
          onClick={(e) =>
            e.target === e.currentTarget && setWinnersModalEventId(null)
          }
        >
          <div
            className="admin-modal admin-modal-wide"
            role="dialog"
            aria-modal="true"
          >
            <button
              type="button"
              className="modal-close"
              onClick={() => setWinnersModalEventId(null)}
            >
              ×
            </button>
            <p className="eyebrow dark">
              <span className="eyebrow-line"></span> WINNING TEAMS
            </p>
            <h2>
              {eventMap.get(winnersModalEventId)?.title || "Event"} — Winners
            </h2>
            <p className="cell-sub">
              Publish winning team details directly on this event&apos;s page.
            </p>
            <form onSubmit={handleSaveWinnersModal} className="qr-modal-form">
              <div className="winners-mode-tabs" style={{ width: "100%" }}>
                <button
                  type="button"
                  className={`winners-mode-btn ${winnersMode === "winner" ? "is-active" : ""}`}
                  onClick={() => setWinnersMode("winner")}
                >
                  🏆 Winner (1st / 2nd / 3rd)
                </button>
                <button
                  type="button"
                  className={`winners-mode-btn ${winnersMode === "score" ? "is-active" : ""}`}
                  onClick={() => setWinnersMode("score")}
                >
                  📊 Result
                </button>
              </div>
              {winnersMode === "winner" && (
                <>
                  <label className="checkbox-label">
                    <input
                      type="checkbox"
                      checked={winnersDraft.showWinners}
                      onChange={(e) =>
                        setWinnersDraft({
                          ...winnersDraft,
                          showWinners: e.target.checked,
                          ...(e.target.checked ? { showScoreList: false } : {}),
                        })
                      }
                    />
                    Show Winning Teams (Result) on Event Page
                  </label>
                  <div className="winners-editor-grid" style={{ width: "100%" }}>
                    {[
                      { key: "first", title: "1st Place (Winner)" },
                      { key: "second", title: "2nd Place (Runner-up)" },
                      { key: "third", title: "3rd Place" },
                    ].map((slot) => (
                      <div className="winner-editor-card" key={slot.key}>
                        <h4>{slot.title}</h4>
                        <div className="form-field">
                          <label>Team / Winner Name</label>
                          <input
                            type="text"
                            value={winnersDraft.winners[slot.key].teamName}
                            onChange={(e) =>
                              updateAdminWinnerSlot(
                                slot.key,
                                "teamName",
                                e.target.value,
                              )
                            }
                            placeholder="e.g. Team Alpha"
                          />
                        </div>
                        <div className="form-field">
                          <label>Members / Details</label>
                          <input
                            type="text"
                            value={winnersDraft.winners[slot.key].members}
                            onChange={(e) =>
                              updateAdminWinnerSlot(
                                slot.key,
                                "members",
                                e.target.value,
                              )
                            }
                            placeholder="e.g. Player 1, Player 2..."
                          />
                        </div>
                        <div className="form-field">
                          <label>Prize</label>
                          <input
                            type="text"
                            value={winnersDraft.winners[slot.key].prize}
                            onChange={(e) =>
                              updateAdminWinnerSlot(
                                slot.key,
                                "prize",
                                e.target.value,
                              )
                            }
                            placeholder="e.g. ₹3500"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="form-field" style={{ width: "100%" }}>
                    <label>Result Note (Optional)</label>
                    <textarea
                      rows="2"
                      value={winnersDraft.winners.note}
                      onChange={(e) =>
                        setWinnersDraft((prev) => ({
                          ...prev,
                          winners: { ...prev.winners, note: e.target.value },
                        }))
                      }
                      placeholder="e.g. Congratulations to all winners!"
                    />
                  </div>
                </>
              )}
              {winnersMode === "score" && (
                <div style={{ width: "100%", display: "grid", gap: "10px" }}>
                  <label className="checkbox-label">
                    <input
                      type="checkbox"
                      checked={winnersDraft.showScoreList}
                      onChange={(e) =>
                        setWinnersDraft({
                          ...winnersDraft,
                          showScoreList: e.target.checked,
                          ...(e.target.checked ? { showWinners: false } : {}),
                        })
                      }
                    />
                    Show Result to Users
                  </label>
                  <div className="row-actions" style={{ justifyContent: "space-between", alignItems: "center", flexWrap: "wrap" }}>
                    {Array.isArray(
                      eventMap.get(winnersModalEventId)?.winners?.standings,
                    ) &&
                    eventMap
                      .get(winnersModalEventId)
                      .winners.standings.some((r) => r?.teamName?.trim()) ? (
                      <span className="status-pill verified">
                        ✓ Result Saved in Database (
                        {
                          eventMap
                            .get(winnersModalEventId)
                            .winners.standings.filter((r) =>
                              r?.teamName?.trim(),
                            ).length
                        }{" "}
                        Teams)
                      </span>
                    ) : (
                      <span className="status-pill upcoming">
                        Not Saved Yet
                      </span>
                    )}
                    {Array.isArray(
                      eventMap.get(winnersModalEventId)?.winners?.standings,
                    ) &&
                      eventMap
                        .get(winnersModalEventId)
                        .winners.standings.some((r) => r?.teamName?.trim()) && (
                        <button
                          type="button"
                          className="btn-sm"
                          onClick={() => {
                            const id = winnersModalEventId;
                            setWinnersModalEventId(null);
                            onNavigate(`/score/${id}`);
                          }}
                        >
                          Open Result Page ↗
                        </button>
                      )}
                  </div>
                  <StandingsEditor
                    standings={winnersDraft.winners.standings}
                    columns={winnersDraft.winners.columns}
                    registeredTeams={extractRegisteredTeamNames(
                      eventMap.get(winnersModalEventId),
                      registrations.filter(
                        (r) => r.eventId === winnersModalEventId,
                      ),
                    )}
                    onChange={(nextStandings) =>
                      setWinnersDraft((prev) => ({
                        ...prev,
                        winners: { ...prev.winners, standings: nextStandings },
                      }))
                    }
                    onColumnsChange={(nextColumns) =>
                      setWinnersDraft((prev) => ({
                        ...prev,
                        winners: { ...prev.winners, columns: nextColumns },
                      }))
                    }
                  />
                </div>
              )}
              {winnersDraft.showWinners && (
                <div style={{ width: "100%" }}>
                  <WinnersShowcase
                    compact
                    event={{
                      ...(eventMap.get(winnersModalEventId) || {}),
                      showWinners: winnersDraft.showWinners,
                      winners: winnersDraft.winners,
                    }}
                  />
                </div>
              )}
              <div className="admin-modal-footer" style={{ width: "100%" }}>
                <button
                  type="submit"
                  className="button button-orange button-compact"
                  disabled={busySaving}
                >
                  {busySaving ? "Saving..." : "Save Winning Teams"}
                </button>
                <button
                  type="button"
                  className="btn-outline"
                  onClick={() => setWinnersModalEventId(null)}
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== EDIT STATUS PAGE MODAL ==================== */}
      {statusModalEventId && (
        <div
          className="modal-backdrop"
          onClick={(e) =>
            e.target === e.currentTarget && setStatusModalEventId(null)
          }
        >
          <div className="admin-modal" role="dialog" aria-modal="true">
            <button
              type="button"
              className="modal-close"
              onClick={() => setStatusModalEventId(null)}
            >
              ×
            </button>
            <p className="eyebrow dark">
              <span className="eyebrow-line"></span> EVENT STATUS PAGE
            </p>
            <h2>
              {eventMap.get(statusModalEventId)?.title || "Event"} — Status
            </h2>
            <p className="cell-sub">
              Choose the event status and customize the heading &amp; message
              shown to students when registrations are Not Started or Closed.
            </p>
            <form onSubmit={handleSaveStatusModal} className="qr-modal-form">
              <div className="form-field">
                <label>Event Registration Status</label>
                <select
                  value={statusDraft.registrationStatus}
                  onChange={(e) =>
                    setStatusDraft({
                      ...statusDraft,
                      registrationStatus: e.target.value,
                    })
                  }
                >
                  <option value="open">Open (Accepting Entries)</option>
                  <option value="upcoming">Not Started</option>
                  <option value="closed">Closed</option>
                </select>
              </div>
              <div className="form-field">
                <label>&ldquo;Not Started&rdquo; Page Heading</label>
                <input
                  type="text"
                  value={statusDraft.notStartedTitle}
                  onChange={(e) =>
                    setStatusDraft({
                      ...statusDraft,
                      notStartedTitle: e.target.value,
                    })
                  }
                  placeholder="Default: Registration Is Not Started Yet"
                />
              </div>
              <div className="form-field">
                <label>&ldquo;Not Started&rdquo; Page Message</label>
                <textarea
                  rows="3"
                  value={statusDraft.notStartedMessage}
                  onChange={(e) =>
                    setStatusDraft({
                      ...statusDraft,
                      notStartedMessage: e.target.value,
                    })
                  }
                  placeholder="e.g. Registrations open on 15 Sept at 10:00 AM. Download the rulebook below!"
                />
              </div>
              <div className="form-field">
                <label>&ldquo;Closed&rdquo; Page Heading</label>
                <input
                  type="text"
                  value={statusDraft.closedTitle}
                  onChange={(e) =>
                    setStatusDraft({
                      ...statusDraft,
                      closedTitle: e.target.value,
                    })
                  }
                  placeholder="Default: Registrations Closed"
                />
              </div>
              <div className="form-field">
                <label>&ldquo;Closed&rdquo; Page Message</label>
                <textarea
                  rows="3"
                  value={statusDraft.closedMessage}
                  onChange={(e) =>
                    setStatusDraft({
                      ...statusDraft,
                      closedMessage: e.target.value,
                    })
                  }
                  placeholder="e.g. All team slots are full. Contact coordinators for updates."
                />
              </div>
              <div className="admin-modal-footer" style={{ width: "100%" }}>
                <button
                  type="submit"
                  className="button button-orange button-compact"
                  disabled={busySaving}
                >
                  {busySaving ? "Saving..." : "Save Status Page"}
                </button>
                <button
                  type="button"
                  className="btn-outline"
                  onClick={() => setStatusModalEventId(null)}
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== QUICK QR CODE MODAL ==================== */}
      {qrModalEventId && (
        <div
          className="modal-backdrop"
          onClick={(e) => e.target === e.currentTarget && setQrModalEventId(null)}
        >
          <div className="admin-modal" role="dialog" aria-modal="true">
            <button
              type="button"
              className="modal-close"
              onClick={() => setQrModalEventId(null)}
            >
              ×
            </button>
            <p className="eyebrow dark">
              <span className="eyebrow-line"></span> PAYMENT QR CODE
            </p>
            <h2>
              {eventMap.get(qrModalEventId)?.title || "Event"} — QR Image
            </h2>
            <p className="cell-sub">
              Upload a payment QR code image or paste an image URL. Students
              will see it directly on this event&apos;s registration page.
            </p>
            <form onSubmit={handleSaveQrModal} className="qr-modal-form">
              <label className="btn-outline file-upload-btn">
                {qrUploading ? "Processing image..." : "Upload QR Image (PNG / JPG / WebP)"}
                <input
                  type="file"
                  accept="image/*"
                  disabled={qrUploading}
                  onChange={handleModalQrUpload}
                />
              </label>
              <div className="form-field">
                <label>Or Paste QR Image URL (Optional)</label>
                <input
                  type="text"
                  value={
                    qrModalImage.startsWith("data:") ||
                    qrModalImage.startsWith("/api/uploads/")
                      ? ""
                      : qrModalImage
                  }
                  onChange={(e) => setQrModalImage(e.target.value)}
                  placeholder={
                    qrModalImage.startsWith("/api/uploads/") ||
                    qrModalImage.startsWith("data:")
                      ? "QR image uploaded — paste a URL only to replace it"
                      : "https://example.com/payment-qr.png"
                  }
                />
              </div>
              <div className="form-field">
                <label>UPI ID (Optional)</label>
                <input
                  type="text"
                  value={qrModalUpi}
                  onChange={(e) => setQrModalUpi(e.target.value)}
                  placeholder="e.g. cesa2026@okaxis"
                />
              </div>
              {qrModalImage && (
                <div className="qr-modal-preview-box">
                  <img
                    src={resolveMediaUrl(qrModalImage)}
                    alt="Payment QR Preview"
                  />
                  <button
                    type="button"
                    className="btn-sm btn-danger"
                    onClick={() => setQrModalImage("")}
                  >
                    Remove QR
                  </button>
                </div>
              )}
              <div className="admin-modal-footer">
                <button
                  type="submit"
                  className="button button-orange button-compact"
                  disabled={qrUploading || busySaving}
                >
                  {busySaving ? "Saving..." : "Save QR Code"}
                </button>
                <button
                  type="button"
                  className="btn-outline"
                  onClick={() => setQrModalEventId(null)}
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== IMAGE LIGHTBOX MODAL ==================== */}
      {lightboxImg && (
        <div
          className="modal-backdrop"
          onClick={(e) => e.target === e.currentTarget && setLightboxImg(null)}
        >
          <div className="qr-zoom-modal" role="dialog" aria-modal="true">
            <button
              type="button"
              className="modal-close"
              aria-label="Close image preview"
              onClick={() => setLightboxImg(null)}
            >
              ×
            </button>
            <p className="eyebrow dark">
              <span className="eyebrow-line"></span> UPLOADED IMAGE
            </p>
            <h3>{lightboxImg.title}</h3>
            <img src={lightboxImg.src} alt={lightboxImg.title} />
            <a
              href={lightboxImg.src}
              target="_blank"
              rel="noreferrer"
              className="btn-outline"
            >
              Open Original ↗
            </a>
          </div>
        </div>
      )}

      {/* ==================== FORM BUILDER MODAL ==================== */}
      {builderEvent && (
        <div
          className="modal-backdrop"
          onClick={(e) =>
            e.target === e.currentTarget && setBuilderEventId(null)
          }
        >
          <div className="admin-modal admin-modal-wide" role="dialog" aria-modal="true">
            <button
              type="button"
              className="modal-close"
              onClick={() => setBuilderEventId(null)}
            >
              ×
            </button>
            <p className="eyebrow dark">
              <span className="eyebrow-line"></span> FORM BUILDER
            </p>
            <h2>{builderEvent.title} — Form Fields</h2>
            <p className="cell-sub">
              Every field configured here appears on the registration form and
              as a column in the Excel export.
            </p>

            <div className="builder-layout">
              <div className="builder-list">
                <h3>Current Fields ({(builderEvent.fields || []).length})</h3>
                {(builderEvent.fields || []).length === 0 ? (
                  <p className="cell-sub">No fields yet. Add one →</p>
                ) : (
                  (builderEvent.fields || []).map((field, index) => (
                    <div className="builder-field-item" key={field.id}>
                      <div>
                        <strong>
                          {field.label}{" "}
                          {field.required && <span className="req-star">*</span>}
                        </strong>
                        <div className="cell-sub">
                          Type: {field.type}
                          {field.options?.length
                            ? ` (${field.options.length} options)`
                            : ""}
                        </div>
                      </div>
                      <div className="row-actions">
                        <button
                          type="button"
                          className="btn-sm"
                          disabled={index === 0}
                          onClick={() => moveField(index, -1)}
                          title="Move up"
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          className="btn-sm"
                          disabled={
                            index === (builderEvent.fields || []).length - 1
                          }
                          onClick={() => moveField(index, 1)}
                          title="Move down"
                        >
                          ↓
                        </button>
                        <button
                          type="button"
                          className="btn-sm"
                          onClick={() => startEditField(field)}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="btn-sm btn-danger"
                          onClick={() => deleteField(field.id)}
                        >
                          ×
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <form className="builder-add-form" onSubmit={handleSaveField}>
                <h3>{editingFieldId ? "Edit Field" : "Add New Field"}</h3>
                <div className="form-field">
                  <label>Field Label *</label>
                  <input
                    type="text"
                    value={fieldDraft.label}
                    onChange={(e) =>
                      setFieldDraft({ ...fieldDraft, label: e.target.value })
                    }
                    placeholder="e.g. College Name"
                    required
                  />
                </div>
                <div className="form-field">
                  <label>Input Type</label>
                  <select
                    value={fieldDraft.type}
                    onChange={(e) =>
                      setFieldDraft({ ...fieldDraft, type: e.target.value })
                    }
                  >
                    {FIELD_TYPES.map((t) => (
                      <option value={t.value} key={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>
                {fieldDraft.type === "select" ? (
                  <div className="form-field">
                    <label>Dropdown Options (comma-separated) *</label>
                    <input
                      type="text"
                      value={fieldDraft.optionsText}
                      onChange={(e) =>
                        setFieldDraft({
                          ...fieldDraft,
                          optionsText: e.target.value,
                        })
                      }
                      placeholder="e.g. Solo, Duo, Squad"
                    />
                  </div>
                ) : (
                  <div className="form-field">
                    <label>Placeholder</label>
                    <input
                      type="text"
                      value={fieldDraft.placeholder}
                      onChange={(e) =>
                        setFieldDraft({
                          ...fieldDraft,
                          placeholder: e.target.value,
                        })
                      }
                      placeholder="Helpful hint text..."
                    />
                  </div>
                )}
                <label className="checkbox-label">
                  <input
                    type="checkbox"
                    checked={fieldDraft.required}
                    onChange={(e) =>
                      setFieldDraft({
                        ...fieldDraft,
                        required: e.target.checked,
                      })
                    }
                  />
                  Required field
                </label>
                <div className="header-btn-group">
                  <button
                    type="submit"
                    className="button button-orange button-compact"
                  >
                    {editingFieldId ? "Update Field" : "+ Add Field"}
                  </button>
                  {editingFieldId && (
                    <button
                      type="button"
                      className="btn-outline"
                      onClick={() => {
                        setEditingFieldId(null);
                        setFieldDraft(EMPTY_FIELD_DRAFT);
                      }}
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
