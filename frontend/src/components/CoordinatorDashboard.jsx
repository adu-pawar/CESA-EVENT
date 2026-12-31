import { useEffect, useMemo, useState } from "react";
import {
  deleteEventGroupsApi,
  fetchRegistrationsApi,
  getAuthToken,
  isImageValue,
  loginUser,
  logoutUser,
  resolveMediaUrl,
  resolveRulebookUrl,
  saveEventGroupsApi,
  updateEventApi,
  updateEventWinnersApi,
  uploadFileApi,
  uploadImageApi,
  verifySession,
} from "../data/api";
import {
  compressImageToDataUrl,
  createEmptyWinners,
  DEFAULT_SCORE_COLUMNS,
  extractRegisteredTeamNames,
  formatTimestamp,
  slugify,
} from "../data/store";
import { exportEventToExcel } from "../utils/exportExcel";
import StandingsEditor from "./StandingsEditor";
import WinnersShowcase from "./WinnersShowcase";

const EMPTY_EVENT_DRAFT = {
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

export default function CoordinatorDashboard({
  events,
  onEventUpdated,
  onNavigate,
}) {
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(Boolean(getAuthToken()));
  const [loginUserInput, setLoginUserInput] = useState("");
  const [loginPass, setLoginPass] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [loginError, setLoginError] = useState("");
  const [loggingIn, setLoggingIn] = useState(false);

  const [activeTab, setActiveTab] = useState("event");
  const [registrations, setRegistrations] = useState([]);
  const [loadingRegs, setLoadingRegs] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [viewingReg, setViewingReg] = useState(null);
  const [lightboxImg, setLightboxImg] = useState(null);
  const [busySaving, setBusySaving] = useState(false);
  const [toast, setToast] = useState("");

  // Event details editor state
  const [editingEventOpen, setEditingEventOpen] = useState(false);
  const [eventDraft, setEventDraft] = useState(EMPTY_EVENT_DRAFT);
  const [qrUploading, setQrUploading] = useState(false);
  const [rulebookUploading, setRulebookUploading] = useState(false);

  // Quick QR modal state
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [qrModalImage, setQrModalImage] = useState("");
  const [qrModalUpi, setQrModalUpi] = useState("");

  // Form builder state
  const [builderOpen, setBuilderOpen] = useState(false);
  const [fieldDraft, setFieldDraft] = useState(EMPTY_FIELD_DRAFT);
  const [editingFieldId, setEditingFieldId] = useState(null);

  const [winnersDraft, setWinnersDraft] = useState({
    showWinners: false,
    showScoreList: false,
    winners: createEmptyWinners(),
  });
  const [winnersMode, setWinnersMode] = useState("winner");

  const notify = (msg) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? "" : prev));
    }, 3000);
  };

  const assignedEvent = useMemo(() => {
    if (!user?.eventId) return null;
    return events.find((e) => e.id === user.eventId) || null;
  }, [events, user]);

  const registeredTeamNames = useMemo(
    () => extractRegisteredTeamNames(assignedEvent, registrations),
    [assignedEvent, registrations],
  );

  // Verify existing JWT session against MongoDB
  useEffect(() => {
    let active = true;
    const check = async () => {
      if (!getAuthToken()) {
        setChecking(false);
        return;
      }
      const verified = await verifySession();
      if (!active) return;
      if (verified?.role === "admin" || verified?.role === "subadmin") {
        onNavigate("/admin");
        return;
      }
      setUser(verified?.role === "coordinator" ? verified : null);
      setChecking(false);
    };
    check();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!assignedEvent) return;
    setWinnersDraft((prev) => {
      const serverStandings = Array.isArray(assignedEvent.winners?.standings)
        ? assignedEvent.winners.standings.map((r) => ({
            ...r,
            values: r.values ? { ...r.values } : {},
          }))
        : [];
      const serverColumns =
        Array.isArray(assignedEvent.winners?.columns) &&
        assignedEvent.winners.columns.length > 0
          ? assignedEvent.winners.columns.map((c) => ({ ...c }))
          : prev.winners.columns?.length > 0
            ? prev.winners.columns
            : DEFAULT_SCORE_COLUMNS.map((c) => ({ ...c }));
      return {
        showWinners: Boolean(assignedEvent.showWinners),
        showScoreList: Boolean(assignedEvent.showScoreList),
        winners: {
          first: {
            teamName: assignedEvent.winners?.first?.teamName || "",
            members: assignedEvent.winners?.first?.members || "",
            prize: assignedEvent.winners?.first?.prize || "",
          },
          second: {
            teamName: assignedEvent.winners?.second?.teamName || "",
            members: assignedEvent.winners?.second?.members || "",
            prize: assignedEvent.winners?.second?.prize || "",
          },
          third: {
            teamName: assignedEvent.winners?.third?.teamName || "",
            members: assignedEvent.winners?.third?.members || "",
            prize: assignedEvent.winners?.third?.prize || "",
          },
          note: assignedEvent.winners?.note || "",
          columns: serverColumns,
          standings:
            serverStandings.length > 0
              ? serverStandings
              : prev.winners.standings,
        },
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assignedEvent?.id]);

  const loadMyRegistrations = async () => {
    if (!getAuthToken()) return;
    setLoadingRegs(true);
    try {
      const list = await fetchRegistrationsApi();
      setRegistrations(Array.isArray(list) ? list : []);
    } catch (err) {
      notify(err.message || "Failed to load registrations.");
    } finally {
      setLoadingRegs(false);
    }
  };

  useEffect(() => {
    if (user?.role === "coordinator") {
      loadMyRegistrations();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const filteredRegistrations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return registrations;
    return registrations.filter((reg) => {
      const hay = [reg.id, ...Object.values(reg.data || {})]
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [registrations, searchQuery]);

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoggingIn(true);
    setLoginError("");
    try {
      const data = await loginUser(loginUserInput.trim(), loginPass);
      setLoginPass("");
      if (data.user?.role === "admin" || data.user?.role === "subadmin") {
        onNavigate("/admin");
        return;
      }
      setUser(data.user);
    } catch (err) {
      setLoginError(err.message || "Invalid username or password.");
    } finally {
      setLoggingIn(false);
    }
  };

  const handleLogout = () => {
    logoutUser();
    setUser(null);
    setRegistrations([]);
    setLoginUserInput("");
    setLoginPass("");
  };

  const handleCopyFormLink = async () => {
    if (!assignedEvent) return;
    const url = `${window.location.origin}${window.location.pathname}#/register/${assignedEvent.id}`;
    try {
      await navigator.clipboard.writeText(url);
      notify("Registration form link copied!");
    } catch {
      notify(`Link: #/register/${assignedEvent.id}`);
    }
  };

  const openEditEvent = () => {
    if (!assignedEvent) return;
    setEventDraft({
      title: assignedEvent.title || "",
      date: assignedEvent.date || "",
      venue: assignedEvent.venue || "",
      teamSize: assignedEvent.teamSize || "",
      entryFee: assignedEvent.entryFee || "",
      qrImage: assignedEvent.qrImage || "",
      upiId: assignedEvent.upiId || "",
      rulebookUrl: assignedEvent.rulebookUrl || "",
      rulebookName: assignedEvent.rulebookName || "",
      whatsappLink: assignedEvent.whatsappLink || "",
      image: assignedEvent.image || "",
      image2: assignedEvent.image2 || "",
      description: assignedEvent.description || "",
      EventCoordinatorName: assignedEvent.EventCoordinatorName || "",
      EventCoordinatorNumber: assignedEvent.EventCoordinatorNumber || "",
      prizeFirst: assignedEvent.prize?.first || "",
      prizeSecond:
        assignedEvent.prize?.Second || assignedEvent.prize?.second || "",
      prizeThird: assignedEvent.prize?.third || "",
    });
    setEditingEventOpen(true);
  };

  const handleDraftQrUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setQrUploading(true);
    try {
      const dataUrl = await compressImageToDataUrl(file, 800, 0.85);
      const uploaded = await uploadImageApi(dataUrl, file.name, "qr");
      setEventDraft((prev) => ({ ...prev, qrImage: uploaded.url }));
      notify("QR image uploaded! Click Save Changes to apply.");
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
      notify("Rulebook uploaded! Click Save Changes to apply.");
    } catch (err) {
      notify(err.message || "Could not upload rulebook.");
    } finally {
      setRulebookUploading(false);
      e.target.value = "";
    }
  };

  const handleSaveEventDraft = async (e) => {
    e.preventDefault();
    if (!assignedEvent) return;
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

    setBusySaving(true);
    try {
      const updated = await updateEventApi(assignedEvent.id, {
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
        prize,
      });
      if (onEventUpdated) onEventUpdated(updated);
      notify(`Updated event "${title}".`);
      setEditingEventOpen(false);
    } catch (err) {
      notify(err.message || "Failed to save event.");
    } finally {
      setBusySaving(false);
    }
  };

  const openQrModal = () => {
    if (!assignedEvent) return;
    setQrModalImage(assignedEvent.qrImage || "");
    setQrModalUpi(assignedEvent.upiId || "");
    setQrModalOpen(true);
  };

  const handleModalQrUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setQrUploading(true);
    try {
      const dataUrl = await compressImageToDataUrl(file, 800, 0.85);
      const uploaded = await uploadImageApi(dataUrl, file.name, "qr");
      setQrModalImage(uploaded.url);
      notify("QR image uploaded! Click Save QR Code to link it.");
    } catch (err) {
      notify(err.message || "Could not upload QR image.");
    } finally {
      setQrUploading(false);
      e.target.value = "";
    }
  };

  const handleSaveQrModal = async (e) => {
    e.preventDefault();
    if (!assignedEvent) return;
    setBusySaving(true);
    try {
      const updated = await updateEventApi(assignedEvent.id, {
        qrImage: qrModalImage.trim(),
        upiId: qrModalUpi.trim(),
      });
      if (onEventUpdated) onEventUpdated(updated);
      notify("Payment QR code saved!");
      setQrModalOpen(false);
    } catch (err) {
      notify(err.message || "Failed to save QR image.");
    } finally {
      setBusySaving(false);
    }
  };

  // ========== FORM BUILDER ==========
  const openFormBuilder = () => {
    if (!assignedEvent) return;
    setFieldDraft(EMPTY_FIELD_DRAFT);
    setEditingFieldId(null);
    setBuilderOpen(true);
  };

  const handleSaveField = async (e) => {
    e.preventDefault();
    if (!assignedEvent) return;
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

    const currentFields = assignedEvent.fields || [];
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
      const baseId = slugify(label).replace(/-/g, "_");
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
      const updated = await updateEventApi(assignedEvent.id, {
        fields: updatedFields,
      });
      if (onEventUpdated) onEventUpdated(updated);
      notify(
        editingFieldId ? `Updated field "${label}".` : `Added field "${label}".`,
      );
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
    if (!assignedEvent) return;
    const list = [...(assignedEvent.fields || [])];
    const target = index + direction;
    if (target < 0 || target >= list.length) return;
    [list[index], list[target]] = [list[target], list[index]];
    try {
      const updated = await updateEventApi(assignedEvent.id, { fields: list });
      if (onEventUpdated) onEventUpdated(updated);
    } catch (err) {
      notify(err.message || "Failed to reorder field.");
    }
  };

  const deleteField = async (fieldId) => {
    if (!assignedEvent) return;
    if (!window.confirm("Remove this field from the registration form?")) return;
    const list = (assignedEvent.fields || []).filter((f) => f.id !== fieldId);
    try {
      const updated = await updateEventApi(assignedEvent.id, { fields: list });
      if (onEventUpdated) onEventUpdated(updated);
      if (editingFieldId === fieldId) {
        setEditingFieldId(null);
        setFieldDraft(EMPTY_FIELD_DRAFT);
      }
      notify("Removed form field.");
    } catch (err) {
      notify(err.message || "Failed to remove field.");
    }
  };

  const handleSaveWinners = async (e) => {
    e.preventDefault();
    if (!assignedEvent) return;
    setBusySaving(true);
    try {
      const updated = await updateEventWinnersApi(
        assignedEvent.id,
        winnersDraft,
      );
      if (onEventUpdated) onEventUpdated(updated);
      notify(
        winnersDraft.showWinners
          ? "Winning team info published on event page!"
          : "Winning team info saved (hidden from event page).",
      );
    } catch (err) {
      notify(err.message || "Failed to save winning team info.");
    } finally {
      setBusySaving(false);
    }
  };

  const updateWinnerSlot = (slotKey, field, value) => {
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

  const handleDownloadExcel = () => {
    if (!assignedEvent) return;
    try {
      exportEventToExcel(assignedEvent, registrations);
      notify(`Downloaded Excel for ${assignedEvent.title}`);
    } catch {
      notify("Failed to generate Excel file.");
    }
  };

  if (checking) {
    return (
      <div className="admin-login-page">
        <div className="admin-login-card">
          <h2>Verifying Session...</h2>
          <p className="admin-login-copy">Connecting to server.</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="admin-login-page">
        <div className="admin-login-card">
          <p className="eyebrow dark">
            <span className="eyebrow-line"></span> CESA 2K26 · COORDINATOR
          </p>
          <h1>Event Coordinator Login</h1>
          <p className="admin-login-copy">
            Sign in with the coordinator account assigned to your event to
            manage event details, registration form fields, winning teams, and
            entries.
          </p>
          <form onSubmit={handleLogin} className="admin-login-form">
            <div className="form-field">
              <label htmlFor="coord-user">Username</label>
              <input
                id="coord-user"
                type="text"
                autoComplete="username"
                placeholder="Enter username"
                value={loginUserInput}
                onChange={(e) => setLoginUserInput(e.target.value)}
                required
              />
            </div>
            <div className="form-field">
              <label htmlFor="coord-pass">Password</label>
              <div className="password-input-wrap">
                <input
                  id="coord-pass"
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
              {loggingIn ? "Signing in..." : "Sign In"} <span>→</span>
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
        </div>
      </div>
    );
  }

  if (!assignedEvent) {
    return (
      <div className="admin-shell">
        <div className="container admin-body">
          <div className="empty-state-box">
            <h2>No Event Assigned</h2>
            <p>
              Your coordinator account (<strong>{user.username}</strong>) is not
              assigned to an active event. Please contact the Admin.
            </p>
            <button type="button" className="btn-outline" onClick={handleLogout}>
              Logout
            </button>
          </div>
        </div>
      </div>
    );
  }

  const regStatus =
    assignedEvent.registrationStatus ||
    (assignedEvent.isOpen === false ? "closed" : "open");
  const dynamicColumns = (assignedEvent.fields || []).slice(0, 4);

  return (
    <div className="admin-shell">
      {toast && <div className="admin-toast">{toast}</div>}

      <div className="admin-header">
        <div className="container admin-header-inner">
          <div>
            <p className="eyebrow">
              <span className="eyebrow-line"></span> COORDINATOR ·{" "}
              {user.name || user.username}
            </p>
            <h1>{assignedEvent.title}</h1>
          </div>
          <div className="admin-header-actions">
            <button
              type="button"
              className="btn-outline-light"
              onClick={loadMyRegistrations}
            >
              ↻ Refresh
            </button>
            <button
              type="button"
              className="button button-orange button-compact"
              onClick={handleDownloadExcel}
            >
              ↓ Export Excel (.xlsx)
            </button>
            <button
              type="button"
              className="btn-outline-light"
              onClick={() => onNavigate(`/register/${assignedEvent.id}`)}
            >
              View Event Page ↗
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
            className={activeTab === "event" ? "is-active" : ""}
            onClick={() => setActiveTab("event")}
          >
            Event &amp; Form
          </button>
          <button
            type="button"
            className={activeTab === "winners" ? "is-active" : ""}
            onClick={() => setActiveTab("winners")}
          >
            Result
          </button>
          <button
            type="button"
            className={activeTab === "registrations" ? "is-active" : ""}
            onClick={() => setActiveTab("registrations")}
          >
            Registrations ({registrations.length})
          </button>
        </div>
      </div>

      <div className="container admin-body">
        {/* ==================== EVENT & FORM TAB ==================== */}
        {activeTab === "event" && (
          <div className="admin-panel-section">
            <div className="kpi-grid">
              <div className="kpi-card">
                <span>Assigned Event</span>
                <strong style={{ fontSize: "24px" }}>
                  {assignedEvent.title}
                </strong>
                <small>{assignedEvent.date || "TBA"}</small>
              </div>
              <div className="kpi-card accent">
                <span>Registrations</span>
                <strong>{registrations.length}</strong>
                <small>For your event</small>
              </div>
              <div className="kpi-card">
                <span>Current Status</span>
                <strong style={{ fontSize: "26px" }}>
                  {regStatus === "open"
                    ? "Open"
                    : regStatus === "upcoming"
                      ? "Not Started"
                      : "Closed"}
                </strong>
                <small>Live on event page</small>
              </div>
              <div className="kpi-card">
                <span>Result</span>
                <strong style={{ fontSize: "26px" }}>
                  {assignedEvent.showScoreList ? "Shown" : "Hidden"}
                </strong>
                <small>Editable in Result tab</small>
              </div>
            </div>

            <div className="panel-card">
              <div className="panel-card-header">
                <div>
                  <h2>Assigned Event &amp; Registration Form</h2>
                  <p>
                    Edit details and customize registration form fields for{" "}
                    <strong>{assignedEvent.title}</strong>.
                  </p>
                </div>
              </div>

              <div className="events-manage-grid">
                <div className="event-manage-card">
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
                      <h3>{assignedEvent.title}</h3>
                      <p className="cell-sub">
                        {assignedEvent.date || "TBA"} ·{" "}
                        {assignedEvent.venue || "TBA"}
                      </p>
                    </div>
                    <div className="event-manage-count">
                      <strong>{registrations.length}</strong>
                      <span>Entries</span>
                    </div>
                  </div>

                  <div className="event-manage-meta">
                    <span>Fee: {assignedEvent.entryFee || "Free"}</span>
                    <span>
                      Team: {assignedEvent.teamSize || "Individual"}
                    </span>
                    <span>
                      {(assignedEvent.fields || []).length} form fields
                    </span>
                    <span className={assignedEvent.qrImage ? "qr-set-tag" : ""}>
                      {assignedEvent.qrImage ? "✓ QR" : "No QR"}
                    </span>
                    <span
                      className={assignedEvent.rulebookUrl ? "qr-set-tag" : ""}
                    >
                      {assignedEvent.rulebookUrl
                        ? "✓ Rulebook"
                        : "No Rulebook"}
                    </span>
                    <span
                      className={assignedEvent.whatsappLink ? "qr-set-tag" : ""}
                    >
                      {assignedEvent.whatsappLink
                        ? "✓ WhatsApp"
                        : "No WhatsApp"}
                    </span>
                    <span
                      className={assignedEvent.showWinners ? "qr-set-tag" : ""}
                    >
                      {assignedEvent.showWinners
                        ? "✓ Winners Shown"
                        : "Winners Hidden"}
                    </span>
                  </div>

                  <div className="event-manage-actions">
                    <button
                      type="button"
                      className="btn-sm btn-primary-sm"
                      onClick={openFormBuilder}
                    >
                      Edit Form Fields
                    </button>
                    <button
                      type="button"
                      className="btn-sm"
                      onClick={openEditEvent}
                    >
                      Edit Details
                    </button>
                    <button
                      type="button"
                      className="btn-sm"
                      onClick={openQrModal}
                    >
                      {assignedEvent.qrImage ? "Update QR" : "+ Add QR Image"}
                    </button>
                    <button
                      type="button"
                      className="btn-sm btn-excel"
                      onClick={handleDownloadExcel}
                    >
                      ↓ .xlsx
                    </button>
                    <button
                      type="button"
                      className="btn-sm"
                      onClick={handleCopyFormLink}
                    >
                      Copy Form Link
                    </button>
                    <button
                      type="button"
                      className="btn-sm"
                      onClick={() =>
                        onNavigate(`/register/${assignedEvent.id}`)
                      }
                    >
                      Preview Form ↗
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ==================== RESULT TAB ==================== */}
        {activeTab === "winners" && (
          <div className="admin-panel-section">
            <div className="panel-card">
              <h2>Result — {assignedEvent.title}</h2>
              <p className="panel-sub">
                Manage the result table for your event and choose whether to
                show your event&apos;s result on the Result page.
              </p>
              <form onSubmit={handleSaveWinners} className="settings-form">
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
                  Show Event Result / Winner on Result Page
                </label>

                <div className="row-actions" style={{ justifyContent: "space-between", alignItems: "center", flexWrap: "wrap" }}>
                  {Array.isArray(assignedEvent.winners?.standings) &&
                  assignedEvent.winners.standings.some((r) =>
                    r?.teamName?.trim(),
                  ) ? (
                    <span className="status-pill verified">
                      ✓ Result Saved in Database (
                      {
                        assignedEvent.winners.standings.filter((r) =>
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
                  {Array.isArray(assignedEvent.winners?.standings) &&
                    assignedEvent.winners.standings.some((r) =>
                      r?.teamName?.trim(),
                    ) && (
                      <button
                        type="button"
                        className="btn-sm"
                        onClick={() =>
                          onNavigate(`/score/${assignedEvent.id}`)
                        }
                      >
                        Open Result Page ↗
                      </button>
                    )}
                </div>

                <StandingsEditor
                  standings={winnersDraft.winners.standings}
                  columns={winnersDraft.winners.columns}
                  scoreGroups={assignedEvent?.scoreGroups || []}
                  registeredTeams={registeredTeamNames}
                  onSaveGroups={async (nextStandings) => {
                    if (!assignedEvent) return;
                    try {
                      const res = await saveEventGroupsApi(
                        assignedEvent.id,
                        nextStandings,
                      );
                      if (onEventUpdated) {
                        onEventUpdated({
                          ...assignedEvent,
                          scoreGroups: res.scoreGroups || [],
                          winners: {
                            ...assignedEvent.winners,
                            standings: nextStandings,
                          },
                        });
                      }
                      notify("Groups created and saved to database!");
                    } catch (err) {
                      notify(err.message || "Failed to save groups.");
                    }
                  }}
                  onDeleteGroups={async () => {
                    if (!assignedEvent) return;
                    try {
                      await deleteEventGroupsApi(assignedEvent.id);
                      if (onEventUpdated) {
                        onEventUpdated({
                          ...assignedEvent,
                          scoreGroups: [],
                          winners: {
                            ...assignedEvent.winners,
                            standings: (
                              assignedEvent.winners?.standings || []
                            ).map((r) => ({ ...r, group: "" })),
                          },
                        });
                      }
                      notify("Groups deleted from database.");
                    } catch (err) {
                      notify(err.message || "Failed to delete groups.");
                    }
                  }}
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
            </div>
          </div>
        )}

        {/* ==================== REGISTRATIONS TAB ==================== */}
        {activeTab === "registrations" && (
          <div className="admin-panel-section">
            <div className="panel-card">
              <div className="panel-card-header">
                <div>
                  <h2>{assignedEvent.title} — Registrations</h2>
                  <p>
                    Showing {filteredRegistrations.length} of{" "}
                    {registrations.length} entries for your assigned event.
                  </p>
                </div>
                <button
                  type="button"
                  className="button button-orange button-compact"
                  onClick={handleDownloadExcel}
                >
                  ↓ Export Excel (.xlsx)
                </button>
              </div>

              <div className="admin-filters" style={{ gridTemplateColumns: "1fr" }}>
                <input
                  type="search"
                  placeholder="Search team name, leader, phone, UTR, ID..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>

              {loadingRegs ? (
                <div className="admin-empty">Loading registrations...</div>
              ) : filteredRegistrations.length === 0 ? (
                <div className="admin-empty">
                  No registrations found for {assignedEvent.title}.
                </div>
              ) : (
                <div className="admin-table-wrap">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Reg ID</th>
                        {dynamicColumns.map((col) => (
                          <th key={col.id}>{col.label}</th>
                        ))}
                        <th>Submitted</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredRegistrations.map((reg) => (
                        <tr key={reg.id}>
                          <td>
                            <code className="reg-id-code">{reg.id}</code>
                          </td>
                          {dynamicColumns.map((col) => {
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
                          })}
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
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Registration Detail Modal */}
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
              Submitted: {formatTimestamp(viewingReg.submittedAt)}
            </p>
            <div className="detail-kv-list">
              {Object.entries(viewingReg.data || {}).map(([key, value]) => {
                const field = assignedEvent.fields?.find((f) => f.id === key);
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

      {/* Image Lightbox */}
      {lightboxImg && (
        <div
          className="modal-backdrop"
          onClick={(e) => e.target === e.currentTarget && setLightboxImg(null)}
        >
          <div className="qr-zoom-modal" role="dialog" aria-modal="true">
            <button
              type="button"
              className="modal-close"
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

      {/* ==================== EDIT EVENT MODAL ==================== */}
      {editingEventOpen && (
        <div
          className="modal-backdrop"
          onClick={(e) =>
            e.target === e.currentTarget && setEditingEventOpen(false)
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
              onClick={() => setEditingEventOpen(false)}
            >
              ×
            </button>
            <p className="eyebrow dark">
              <span className="eyebrow-line"></span> EDIT EVENT
            </p>
            <h2>Edit {eventDraft.title || assignedEvent.title}</h2>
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
                  <label>
                    Payment QR Code Image (shown on registration form)
                  </label>
                  <div className="qr-admin-controls">
                    <div className="qr-admin-inputs">
                      <label className="btn-outline file-upload-btn">
                        {qrUploading
                          ? "Processing..."
                          : "Upload QR Image (PNG/JPG)"}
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
                  <label>
                    Rulebook File (PDF / DOC / Image — downloadable by students)
                  </label>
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
                          ↓ Preview / Download (
                          {eventDraft.rulebookName || "Rulebook"})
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
                  <label>
                    WhatsApp Group Invite Link (shown after registration)
                  </label>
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
                  {busySaving ? "Saving..." : "Save Changes"}
                </button>
                <button
                  type="button"
                  className="btn-outline"
                  onClick={() => setEditingEventOpen(false)}
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== QUICK QR MODAL ==================== */}
      {qrModalOpen && (
        <div
          className="modal-backdrop"
          onClick={(e) =>
            e.target === e.currentTarget && setQrModalOpen(false)
          }
        >
          <div className="admin-modal" role="dialog" aria-modal="true">
            <button
              type="button"
              className="modal-close"
              onClick={() => setQrModalOpen(false)}
            >
              ×
            </button>
            <p className="eyebrow dark">
              <span className="eyebrow-line"></span> PAYMENT QR CODE
            </p>
            <h2>{assignedEvent.title} — QR Code</h2>
            <p className="cell-sub">
              Upload your UPI / payment QR image. Students will see this on the
              registration form.
            </p>
            <form onSubmit={handleSaveQrModal} className="qr-modal-form">
              <div className="qr-admin-inputs">
                <label className="btn-outline file-upload-btn">
                  {qrUploading
                    ? "Processing..."
                    : "Choose QR Image from Device"}
                  <input
                    type="file"
                    accept="image/*"
                    disabled={qrUploading}
                    onChange={handleModalQrUpload}
                  />
                </label>
                <input
                  type="text"
                  value={
                    qrModalImage?.startsWith("data:") ||
                    qrModalImage?.startsWith("/api/uploads/")
                      ? ""
                      : qrModalImage || ""
                  }
                  onChange={(e) => setQrModalImage(e.target.value)}
                  placeholder={
                    qrModalImage?.startsWith("/api/uploads/") ||
                    qrModalImage?.startsWith("data:")
                      ? "QR image uploaded — paste a URL only to replace it"
                      : "Or paste QR image URL (https://...)"
                  }
                />
                <input
                  type="text"
                  value={qrModalUpi}
                  onChange={(e) => setQrModalUpi(e.target.value)}
                  placeholder="Optional UPI ID (e.g. cesa@upi)"
                />
              </div>

              {qrModalImage ? (
                <div className="qr-modal-preview">
                  <img
                    src={resolveMediaUrl(qrModalImage)}
                    alt="QR Code Preview"
                  />
                  <button
                    type="button"
                    className="btn-sm btn-danger"
                    onClick={() => setQrModalImage("")}
                  >
                    Remove QR Image
                  </button>
                </div>
              ) : (
                <div className="admin-empty" style={{ padding: "24px" }}>
                  No QR image uploaded yet.
                </div>
              )}

              <div className="admin-modal-footer">
                <button
                  type="submit"
                  className="button button-orange button-compact"
                  disabled={busySaving || qrUploading}
                >
                  {busySaving ? "Saving..." : "Save QR Code"}
                </button>
                <button
                  type="button"
                  className="btn-outline"
                  onClick={() => setQrModalOpen(false)}
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== FORM BUILDER MODAL ==================== */}
      {builderOpen && (
        <div
          className="modal-backdrop"
          onClick={(e) =>
            e.target === e.currentTarget && setBuilderOpen(false)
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
              onClick={() => setBuilderOpen(false)}
            >
              ×
            </button>
            <p className="eyebrow dark">
              <span className="eyebrow-line"></span> FORM BUILDER
            </p>
            <h2>{assignedEvent.title} — Form Fields</h2>
            <p className="cell-sub">
              Every field configured here appears on the registration form and
              as a column in the Excel export.
            </p>

            <div className="builder-layout">
              <div className="builder-list">
                <h3>
                  Current Fields ({(assignedEvent.fields || []).length})
                </h3>
                {(assignedEvent.fields || []).length === 0 ? (
                  <p className="cell-sub">No fields yet. Add one →</p>
                ) : (
                  (assignedEvent.fields || []).map((field, index) => (
                    <div className="builder-field-item" key={field.id}>
                      <div>
                        <strong>
                          {field.label}{" "}
                          {field.required && (
                            <span className="req-star">*</span>
                          )}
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
                            index === (assignedEvent.fields || []).length - 1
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
