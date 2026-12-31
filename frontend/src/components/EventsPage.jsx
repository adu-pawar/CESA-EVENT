import { useEffect, useState } from "react";
import { CiLocationOn } from "react-icons/ci";
import { resolveRulebookUrl } from "../data/api";

export default function EventsPage({
  events,
  eventCounts = {},
  loading = false,
  apiError = "",
  onRetry,
  onNavigate,
}) {
  const [selectedEvent, setSelectedEvent] = useState(null);

  useEffect(() => {
    document.body.style.overflow = selectedEvent ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [selectedEvent]);

  const countForEvent = (eventId) => eventCounts[eventId] || 0;

  return (
    <div className="subpage-shell">
      <section className="subpage-hero">
        <div className="hero-grid"></div>
        <div className="container subpage-hero-inner">
          <p className="eyebrow">
            <span className="eyebrow-line"></span> CESA 2K26 · REGISTRATIONS
          </p>
          <h1>
            All <em>Events</em>
          </h1>
          <p className="subpage-lead">
            Choose an event below to view full details and submit your
            registration form directly.
          </p>
          <div className="subpage-actions">
            <a
              href="#/"
              className="text-link"
              onClick={(e) => {
                e.preventDefault();
                onNavigate("/");
              }}
            >
              ← Back to Home
            </a>
          </div>
        </div>
      </section>

      <section className="section events-section">
        <div className="container">
          <div className="section-heading">
            <div>
              <p className="eyebrow dark">
                <span className="eyebrow-line"></span> {events.length} ACTIVE{" "}
                {events.length === 1 ? "EVENT" : "EVENTS"}
              </p>
              <h2>
                <em>EVENTS</em>
              </h2>
            </div>
            <p className="section-note">
              Click Register Now on any event
              <br />
              to open its registration form.
            </p>
          </div>

          {apiError ? (
            <div className="empty-state-box">
              <h3>Backend Server Unavailable</h3>
              <p>{apiError}</p>
              {onRetry && (
                <button
                  type="button"
                  className="button button-orange"
                  onClick={onRetry}
                >
                  Retry Connection
                </button>
              )}
            </div>
          ) : loading ? (
            <div className="empty-state-box">
              <h3>Loading events...</h3>
              <p>Fetching live event details from MongoDB.</p>
            </div>
          ) : events.length === 0 ? (
            <div className="empty-state-box">
              <h3>No events published yet</h3>
              <p>
                Events added from the Admin Panel will automatically appear
                here with their registration forms.
              </p>
            </div>
          ) : (
            <div className="events-grid">
              {events.map((event, index) => {
                const regStatus =
                  event.registrationStatus ||
                  (event.isOpen === false ? "closed" : "open");
                const isOpen = regStatus === "open";
                const isUpcoming = regStatus === "upcoming";
                const statusLabel = isOpen
                  ? "Open"
                  : isUpcoming
                    ? "Not Started"
                    : "Closed";
                const badgeClass = isOpen
                  ? "is-open"
                  : isUpcoming
                    ? "is-upcoming"
                    : "is-closed";
                const regCount = countForEvent(event.id);
                return (
                  <article className="event-card" key={event.id}>
                    <div
                      className="event-image"
                      onClick={() => setSelectedEvent(event)}
                    >
                      {event.image ? (
                        <img src={event.image} alt={event.title} />
                      ) : (
                        <div className="event-image-placeholder">
                          CESA / EVENT
                        </div>
                      )}
                      <span className="event-index">
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      <span className={`event-status-badge ${badgeClass}`}>
                        {statusLabel}
                      </span>
                     
                      <span className="event-arrow">↗</span>
                    </div>
                    <div className="event-info">
                      <p className="card-category">
                        Event · {regCount}
                        {event.maxRegistrations > 0
                          ? ` / ${event.maxRegistrations}`
                          : ""}{" "}
                        {regCount === 1 && !(event.maxRegistrations > 0)
                          ? "Registration"
                          : "Registrations"}
                      </p>
                      <h3>{event.title}</h3>
                      <p className="card-description">
                        {event.description ||
                          "Submit the registration form to reserve your slot."}
                      </p>
                      <div className="event-meta">
                        <span>Date: {event.date || "To be announced"}</span>
                        <span>
                          <CiLocationOn />{" "}
                          {event.venue || "To be announced"}
                        </span>
                        <span>
                          Entry Fee: {event.entryFee || "Free / TBA"} · Team:{" "}
                          {event.teamSize || "Individual"}
                        </span>
                      </div>
                      <div className="event-card-actions">
                        <button
                          type="button"
                          className="details-link"
                          onClick={() => setSelectedEvent(event)}
                        >
                          View details <span>→</span>
                        </button>
                        <button
                          type="button"
                          className="button button-orange button-compact"
                          onClick={() => onNavigate(`/register/${event.id}`)}
                          disabled={!isOpen}
                        >
                          {isOpen
                            ? "Register Now"
                            : isUpcoming
                              ? "Not Started"
                              : "Closed"}
                        </button>
                      </div>
                      {event.rulebookUrl && (
                        <a
                          href={resolveRulebookUrl(event.rulebookUrl)}
                          download={event.rulebookName || `${event.id}-rulebook`}
                          target="_blank"
                          rel="noreferrer"
                          className="rulebook-card-link"
                        >
                          ↓ Download Rulebook
                        </a>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {selectedEvent && (
        <div
          className="modal-backdrop"
          role="presentation"
          onClick={(e) =>
            e.target === e.currentTarget && setSelectedEvent(null)
          }
        >
          <div
            className="event-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-title"
          >
            <button
              className="modal-close"
              type="button"
              aria-label="Close event details"
              onClick={() => setSelectedEvent(null)}
            >
              ×
            </button>
            <div className="modal-image">
              {selectedEvent.image2 || selectedEvent.image ? (
                <img
                  src={selectedEvent.image2 || selectedEvent.image}
                  alt={`${selectedEvent.title} event`}
                />
              ) : (
                <div className="modal-image-placeholder">CESA / EVENT</div>
              )}
              <span>
                {(selectedEvent.registrationStatus ||
                  (selectedEvent.isOpen === false ? "closed" : "open")) ===
                "open"
                  ? "Registrations Open"
                  : (selectedEvent.registrationStatus ||
                        (selectedEvent.isOpen === false
                          ? "closed"
                          : "open")) === "upcoming"
                    ? "Registration Not Started"
                    : "Registrations Closed"}
              </span>
            </div>
            <div className="modal-content">
              <p className="eyebrow dark">
                <span className="eyebrow-line"></span> EVENT DETAILS
              </p>
              <h2 id="modal-title">{selectedEvent.title}</h2>
              <p className="modal-description">
                {selectedEvent.description ||
                  "Registration details and event information will be announced soon."}
              </p>
              <div className="modal-meta">
                <span>
                  <b>Date</b>
                  {selectedEvent.date || "TBA"}
                </span>
                <span>
                  <b>Venue</b>
                  {selectedEvent.venue || "TBA"}
                </span>
                <span>
                  <b>Team size</b>
                  {selectedEvent.teamSize || "TBA"}
                </span>
                <span>
                  <b>Entry fee</b>
                  {selectedEvent.entryFee || "To be announced"}
                </span>
              </div>
              <div className="modal-columns">
                <div>
                  <h4>Event coordinator</h4>
                  <p>
                    {selectedEvent.EventCoordinatorName || "To be announced"}
                  </p>
                  <p>
                    {selectedEvent.EventCoordinatorNumber ||
                      "Contact details will be announced soon."}
                  </p>
                </div>
                <div>
                  <h4>Prize</h4>
                  <div className="prize-list">
                    {Object.entries(selectedEvent.prize || {}).map(
                      ([place, amount]) =>
                        amount ? (
                          <p className="prize" key={place}>
                            <b>{place}</b> {amount}
                          </p>
                        ) : null,
                    )}
                  </div>
                </div>
              </div>
              {(selectedEvent.registrationStatus ||
                (selectedEvent.isOpen === false ? "closed" : "open")) ===
              "open" ? (
                <button
                  type="button"
                  className="button button-orange modal-register"
                  onClick={() => {
                    const id = selectedEvent.id;
                    setSelectedEvent(null);
                    onNavigate(`/register/${id}`);
                  }}
                >
                  Open Registration Form <span>↗</span>
                </button>
              ) : (selectedEvent.registrationStatus ||
                  (selectedEvent.isOpen === false ? "closed" : "open")) ===
                "upcoming" ? (
                <p className="registration-status registration-upcoming">
                  {selectedEvent.notStartedMessage ||
                    "Registration has not started yet. Please check back soon."}
                </p>
              ) : (
                <p className="registration-status">
                  {selectedEvent.closedMessage ||
                    "Registrations for this event are currently closed."}
                </p>
              )}
              {selectedEvent.rulebookUrl && (
                <a
                  href={resolveRulebookUrl(selectedEvent.rulebookUrl)}
                  download={
                    selectedEvent.rulebookName ||
                    `${selectedEvent.id}-rulebook`
                  }
                  target="_blank"
                  rel="noreferrer"
                  className="btn-outline rulebook-modal-btn"
                >
                  ↓ Download Rulebook
                </a>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
