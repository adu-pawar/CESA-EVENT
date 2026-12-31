import { useMemo, useState } from "react";
import {
  isImageValue,
  resolveMediaUrl,
  resolveRulebookUrl,
  uploadImageApi,
} from "../data/api";
import { compressImageToDataUrl } from "../data/store";

export default function EventRegistrationForm({
  event,
  loading = false,
  apiError = "",
  onSubmitRegistration,
  onNavigate,
}) {
  const fields = useMemo(() => event?.fields || [], [event]);

  const makeInitialValues = () => {
    const initial = {};
    for (const f of fields) initial[f.id] = "";
    return initial;
  };

  const [values, setValues] = useState(makeInitialValues);
  const [errors, setErrors] = useState({});
  const [uploadingFields, setUploadingFields] = useState({});
  const [submitError, setSubmitError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submittedRecord, setSubmittedRecord] = useState(null);
  const [copied, setCopied] = useState(false);
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [qrZoomOpen, setQrZoomOpen] = useState(false);

  if (loading) {
    return (
      <div className="subpage-shell">
        <section className="section">
          <div className="container">
            <div className="empty-state-box">
              <h2>Loading Event Form...</h2>
              <p>Connecting to MongoDB backend.</p>
            </div>
          </div>
        </section>
      </div>
    );
  }

  if (apiError && !event) {
    return (
      <div className="subpage-shell">
        <section className="section">
          <div className="container">
            <div className="empty-state-box">
              <h2>Backend Server Unavailable</h2>
              <p>{apiError}</p>
              <button
                type="button"
                className="button button-orange"
                onClick={() => onNavigate("/events")}
              >
                Back to Events
              </button>
            </div>
          </div>
        </section>
      </div>
    );
  }

  if (!event) {
    return (
      <div className="subpage-shell">
        <section className="section">
          <div className="container">
            <div className="empty-state-box">
              <h2>Event Not Found</h2>
              <p>The event registration link may be invalid or removed.</p>
              <button
                type="button"
                className="button button-orange"
                onClick={() => onNavigate("/events")}
              >
                Browse All Events <span>↗</span>
              </button>
            </div>
          </div>
        </section>
      </div>
    );
  }

  const regStatus =
    event.registrationStatus || (event.isOpen === false ? "closed" : "open");
  const isOpen = regStatus === "open";
  const isUpcoming = regStatus === "upcoming";

  const handleChange = (fieldId, value) => {
    setValues((prev) => ({ ...prev, [fieldId]: value }));
    if (errors[fieldId]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[fieldId];
        return next;
      });
    }
  };

  const handleImageUpload = async (fieldId, file) => {
    if (!file) return;
    setUploadingFields((prev) => ({ ...prev, [fieldId]: true }));
    setErrors((prev) => {
      const next = { ...prev };
      delete next[fieldId];
      return next;
    });
    try {
      const dataUrl = await compressImageToDataUrl(file, 1024, 0.85);
      const uploaded = await uploadImageApi(dataUrl, file.name, "form");
      handleChange(fieldId, uploaded.url);
    } catch (err) {
      setErrors((prev) => ({
        ...prev,
        [fieldId]: err.message || "Failed to upload image.",
      }));
    } finally {
      setUploadingFields((prev) => ({ ...prev, [fieldId]: false }));
    }
  };

  const validate = () => {
    const nextErrors = {};
    for (const field of fields) {
      const val = String(values[field.id] || "").trim();
      if (field.required && !val) {
        nextErrors[field.id] = `${field.label} is required.`;
        continue;
      }
      if (!val) continue;
      if (field.type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val)) {
        nextErrors[field.id] = "Please enter a valid email address.";
      }
      if (field.type === "tel" && val.replace(/\D/g, "").length < 10) {
        nextErrors[field.id] = "Please enter a valid phone number (at least 10 digits).";
      }
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!isOpen || submitting) return;
    if (Object.values(uploadingFields).some(Boolean)) {
      setSubmitError("Please wait for your image upload to finish.");
      return;
    }
    if (!validate()) return;

    const cleanedData = {};
    for (const field of fields) {
      cleanedData[field.id] = String(values[field.id] || "").trim();
    }

    setSubmitting(true);
    setSubmitError("");
    try {
      const savedRecord = await onSubmitRegistration(event.id, cleanedData);
      setSubmittedRecord(savedRecord);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setSubmitError(
        err.message || "Could not submit your registration. Please try again.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyUpi = async () => {
    if (!event?.upiId) return;
    try {
      await navigator.clipboard.writeText(event.upiId);
      setCopiedUpi(true);
      setTimeout(() => setCopiedUpi(false), 2000);
    } catch {
      setCopiedUpi(false);
    }
  };

  const handleCopyId = async () => {
    if (!submittedRecord) return;
    try {
      await navigator.clipboard.writeText(submittedRecord.id);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const handleRegisterAnother = () => {
    setValues(makeInitialValues());
    setErrors({});
    setSubmittedRecord(null);
    setCopied(false);
  };

  return (
    <div className="subpage-shell">
      <section className="subpage-hero register-hero">
        <div className="hero-grid"></div>
        <div className="container subpage-hero-inner">
          <div className="subpage-breadcrumb">
            <a
              href="#/events"
              onClick={(e) => {
                e.preventDefault();
                onNavigate("/events");
              }}
            >
              ← Back to Events
            </a>
          </div>
          <p className="eyebrow">
            <span className="eyebrow-line"></span> EVENT REGISTRATION FORM
          </p>
          <h1>
            {event.title}
          </h1>
          <div className="register-hero-meta">
            <span>
              <b>Date:</b> {event.date || "TBA"}
            </span>
            <span>
              <b>Venue:</b> {event.venue || "TBA"}
            </span>
            <span>
              <b>Team Size:</b> {event.teamSize || "Individual"}
            </span>
            <span>
              <b>Entry Fee:</b> {event.entryFee || "Free / TBA"}
            </span>
          </div>
        </div>
      </section>

      <section className="section register-section">
        <div className="container register-layout">
          <div className="register-card">
            {submittedRecord ? (
              <div className="registration-success">
                <div className="success-check">✓</div>
                <p className="eyebrow dark">
                  <span className="eyebrow-line"></span> REGISTRATION CONFIRMED
                </p>
                <h2>You&apos;re registered for {event.title}!</h2>
                <p className="success-copy">
                  Your form has been recorded and is now visible in the CESA
                  Admin Panel. Please save your Registration ID for verification
                  at the venue.
                </p>
                <div className="receipt-id-box">
                  <span>Registration ID</span>
                  <strong>{submittedRecord.id}</strong>
                  <button
                    type="button"
                    className="btn-outline"
                    onClick={handleCopyId}
                  >
                    {copied ? "Copied!" : "Copy ID"}
                  </button>
                </div>
                {event.whatsappLink && (
                  <div className="whatsapp-join-box">
                    <div className="whatsapp-join-copy">
                      <strong>Join Official WhatsApp Group</strong>
                      <p>
                        Get match timings, room ID / password, rules updates,
                        and important announcements for {event.title}.
                      </p>
                    </div>
                    <a
                      href={event.whatsappLink}
                      target="_blank"
                      rel="noreferrer"
                      className="btn-whatsapp"
                    >
                      Join WhatsApp Group ↗
                    </a>
                  </div>
                )}
                <div className="receipt-summary">
                  <h3>Submitted Details</h3>
                  <dl>
                    {fields.map((f) => {
                      const val = submittedRecord.data[f.id] || "";
                      const isImg = f.type === "image" || isImageValue(val);
                      return (
                        <div key={f.id}>
                          <dt>{f.label}</dt>
                          <dd>
                            {isImg && val ? (
                              <a
                                href={resolveMediaUrl(val)}
                                target="_blank"
                                rel="noreferrer"
                                className="receipt-img-link"
                              >
                                <img
                                  src={resolveMediaUrl(val)}
                                  alt={f.label}
                                  className="receipt-img-thumb"
                                />
                                <span>View uploaded image</span>
                              </a>
                            ) : (
                              val || "—"
                            )}
                          </dd>
                        </div>
                      );
                    })}
                  </dl>
                </div>
                <div className="success-actions">
                  <button
                    type="button"
                    className="button button-orange"
                    onClick={handleRegisterAnother}
                  >
                    Register Another Entry
                  </button>
                  <button
                    type="button"
                    className="btn-outline"
                    onClick={() => onNavigate("/events")}
                  >
                    Back to All Events
                  </button>
                </div>
              </div>
            ) : isUpcoming ? (
              <div className="empty-state-box">
                <span className="status-pill upcoming" style={{ marginBottom: "14px" }}>
                  Not Started
                </span>
                <h2>
                  {event.notStartedTitle || "Registration Is Not Started Yet"}
                </h2>
                <p>
                  {event.notStartedMessage || (
                    <>
                      Registrations for <strong>{event.title}</strong> have not
                      started yet. Please check back soon or view other events.
                    </>
                  )}
                </p>
                <button
                  type="button"
                  className="button button-orange"
                  onClick={() => onNavigate("/events")}
                >
                  View Other Events
                </button>
              </div>
            ) : !isOpen ? (
              <div className="empty-state-box">
                <span className="status-pill rejected" style={{ marginBottom: "14px" }}>
                  Closed
                </span>
                <h2>{event.closedTitle || "Registrations Closed"}</h2>
                <p>
                  {event.closedMessage || (
                    <>
                      Registrations for <strong>{event.title}</strong> are
                      currently closed. Please check other events or contact the
                      CESA committee.
                    </>
                  )}
                </p>
                <button
                  type="button"
                  className="button button-orange"
                  onClick={() => onNavigate("/events")}
                >
                  View Other Events
                </button>
              </div>
            ) : (
              <form className="event-reg-form" onSubmit={handleSubmit} noValidate>
                <div className="form-header">
                  <h2>Participant Details</h2>
                  <p>
                    Fields marked with <span className="req-star">*</span> are
                    required.
                  </p>
                </div>

                {fields.length === 0 ? (
                  <p className="registration-status">
                    This event has no form fields configured yet. Please contact
                    an administrator.
                  </p>
                ) : (
                  <div className="form-grid">
                    {fields.map((field) => {
                      const isWide =
                        field.type === "textarea" || field.type === "image";
                      const value = values[field.id] ?? "";
                      const error = errors[field.id];
                      const isUploading = Boolean(uploadingFields[field.id]);
                      return (
                        <div
                          className={`form-field ${isWide ? "is-wide" : ""} ${error ? "has-error" : ""}`}
                          key={field.id}
                        >
                          <label htmlFor={`field-${field.id}`}>
                            {field.label}
                            {field.required && (
                              <span className="req-star"> *</span>
                            )}
                          </label>
                          {field.type === "image" ? (
                            <div className="form-image-uploader">
                              {value ? (
                                <div className="uploaded-preview-row">
                                  <img
                                    src={resolveMediaUrl(value)}
                                    alt={field.label}
                                    className="uploaded-preview-img"
                                  />
                                  <div className="uploaded-preview-actions">
                                    <span className="uploaded-ok-tag">
                                      ✓ Uploaded to MongoDB
                                    </span>
                                    <div className="row-actions">
                                      <label className="btn-sm file-upload-btn">
                                        {isUploading
                                          ? "Uploading..."
                                          : "Change Image"}
                                        <input
                                          id={`field-${field.id}`}
                                          type="file"
                                          accept="image/*"
                                          disabled={isUploading}
                                          onChange={(e) => {
                                            handleImageUpload(
                                              field.id,
                                              e.target.files?.[0],
                                            );
                                            e.target.value = "";
                                          }}
                                        />
                                      </label>
                                      <button
                                        type="button"
                                        className="btn-sm btn-danger"
                                        onClick={() => handleChange(field.id, "")}
                                      >
                                        Remove
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              ) : (
                                <label className="upload-dropzone">
                                  <input
                                    id={`field-${field.id}`}
                                    type="file"
                                    accept="image/*"
                                    disabled={isUploading}
                                    onChange={(e) => {
                                      handleImageUpload(
                                        field.id,
                                        e.target.files?.[0],
                                      );
                                      e.target.value = "";
                                    }}
                                  />
                                  <strong>
                                    {isUploading
                                      ? "Uploading image to MongoDB..."
                                      : "Click to upload image"}
                                  </strong>
                                  <span>
                                    {field.placeholder ||
                                      "PNG, JPG, or WebP (max 5 MB)"}
                                  </span>
                                </label>
                              )}
                            </div>
                          ) : field.type === "textarea" ? (
                            <textarea
                              id={`field-${field.id}`}
                              rows="3"
                              value={value}
                              placeholder={field.placeholder || ""}
                              onChange={(e) =>
                                handleChange(field.id, e.target.value)
                              }
                            />
                          ) : field.type === "select" ? (
                            <select
                              id={`field-${field.id}`}
                              value={value}
                              onChange={(e) =>
                                handleChange(field.id, e.target.value)
                              }
                            >
                              <option value="">
                                Select {field.label}
                              </option>
                              {(field.options || []).map((opt) => (
                                <option value={opt} key={opt}>
                                  {opt}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <input
                              id={`field-${field.id}`}
                              type={field.type || "text"}
                              value={value}
                              placeholder={field.placeholder || ""}
                              onChange={(e) =>
                                handleChange(field.id, e.target.value)
                              }
                            />
                          )}
                          {error && <span className="field-error">{error}</span>}
                        </div>
                      );
                    })}
                  </div>
                )}

                {submitError && (
                  <div className="form-submit-error" role="alert">
                    {submitError}
                  </div>
                )}

                {(event.qrImage || event.upiId) && (
                  <div className="qr-payment-box">
                    <div className="qr-payment-info">
                      <p className="eyebrow dark">
                        <span className="eyebrow-line"></span> PAYMENT QR CODE
                      </p>
                      <h3>
                        Scan &amp; Pay{" "}
                        {event.entryFee ? (
                          <span className="qr-fee-badge">{event.entryFee}</span>
                        ) : null}
                      </h3>
                      <p className="qr-payment-note">
                        Complete the entry fee payment using any UPI app (GPay,
                        PhonePe, Paytm), then enter your Transaction ID / UTR in
                        the form below before submitting.
                      </p>
                      {event.upiId && (
                        <div className="qr-upi-row">
                          <div>
                            <small>UPI ID</small>
                            <code>{event.upiId}</code>
                          </div>
                          <button
                            type="button"
                            className="btn-sm"
                            onClick={handleCopyUpi}
                          >
                            {copiedUpi ? "Copied!" : "Copy UPI"}
                          </button>
                        </div>
                      )}
                      {event.qrImage && (
                        <div className="qr-btn-row">
                          <button
                            type="button"
                            className="btn-sm btn-primary-sm"
                            onClick={() => setQrZoomOpen(true)}
                          >
                            Zoom QR
                          </button>
                          <a
                            className="btn-sm"
                            href={resolveMediaUrl(event.qrImage)}
                            download={`${event.id}-payment-qr.png`}
                            target="_blank"
                            rel="noreferrer"
                          >
                            Save QR
                          </a>
                        </div>
                      )}
                    </div>
                    {event.qrImage && (
                      <button
                        type="button"
                        className="qr-image-frame"
                        onClick={() => setQrZoomOpen(true)}
                        title="Click to enlarge QR code"
                      >
                        <img
                          src={resolveMediaUrl(event.qrImage)}
                          alt={`${event.title} payment QR code`}
                        />
                        <span>Tap to zoom</span>
                      </button>
                    )}
                  </div>
                )}

                <div className="form-submit-row">
                  <button
                    type="submit"
                    className="button button-orange"
                    disabled={fields.length === 0 || submitting}
                  >
                    {submitting ? "Submitting..." : "Submit Registration"}{" "}
                    <span>→</span>
                  </button>
                  <button
                    type="button"
                    className="btn-outline"
                    onClick={() => onNavigate("/events")}
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}
          </div>

          <aside className="register-sidebar">
            {(event.image2 || event.image) && (
              <div className="sidebar-poster">
                <img
                  src={event.image2 || event.image}
                  alt={`${event.title} poster`}
                />
              </div>
            )}
            <div className="sidebar-info-card">
              <h3>Event Summary</h3>
              <p className="sidebar-desc">
                {event.description ||
                  "Join us for this exciting CESA 2k26 event."}
              </p>
              <ul className="sidebar-list">
                <li>
                  <span>Date</span>
                  <strong>{event.date || "TBA"}</strong>
                </li>
                <li>
                  <span>Venue</span>
                  <strong>{event.venue || "TBA"}</strong>
                </li>
                <li>
                  <span>Team Size</span>
                  <strong>{event.teamSize || "Individual"}</strong>
                </li>
                <li>
                  <span>Entry Fee</span>
                  <strong>{event.entryFee || "Free / TBA"}</strong>
                </li>
              </ul>
              {event.prize &&
                Object.values(event.prize).some((v) => Boolean(v)) && (
                  <div className="sidebar-prizes">
                    <h4>Prizes</h4>
                    {Object.entries(event.prize).map(([place, amount]) =>
                      amount ? (
                        <div className="prize-row" key={place}>
                          <span>{place}</span>
                          <strong>{amount}</strong>
                        </div>
                      ) : null,
                    )}
                  </div>
                )}
              {(event.EventCoordinatorName || event.EventCoordinatorNumber) && (
                <div className="sidebar-contact">
                  <h4>Coordinator</h4>
                  <p>{event.EventCoordinatorName || "TBA"}</p>
                  {event.EventCoordinatorNumber && (
                    <p>{event.EventCoordinatorNumber}</p>
                  )}
                </div>
              )}
              {event.rulebookUrl && (
                <a
                  href={resolveRulebookUrl(event.rulebookUrl)}
                  download={event.rulebookName || `${event.id}-rulebook`}
                  target="_blank"
                  rel="noreferrer"
                  className="btn-outline sidebar-rulebook-btn"
                >
                  ↓ Download Rulebook
                </a>
              )}
            </div>
          </aside>
        </div>
      </section>

      {qrZoomOpen && event.qrImage && (
        <div
          className="modal-backdrop"
          role="presentation"
          onClick={(e) => e.target === e.currentTarget && setQrZoomOpen(false)}
        >
          <div className="qr-zoom-modal" role="dialog" aria-modal="true">
            <button
              type="button"
              className="modal-close"
              aria-label="Close QR preview"
              onClick={() => setQrZoomOpen(false)}
            >
              ×
            </button>
            <p className="eyebrow dark">
              <span className="eyebrow-line"></span> SCAN TO PAY
            </p>
            <h3>{event.title}</h3>
            {event.entryFee && (
              <p className="qr-zoom-fee">Entry Fee: {event.entryFee}</p>
            )}
            <img
              src={resolveMediaUrl(event.qrImage)}
              alt={`${event.title} payment QR code enlarged`}
            />
            {event.upiId && <code className="qr-zoom-upi">{event.upiId}</code>}
          </div>
        </div>
      )}
    </div>
  );
}
