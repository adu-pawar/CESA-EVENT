import { useState } from "react";

export default function EventSchedule({ settings }) {
  const [activeDay, setActiveDay] = useState("day1");

  if (settings?.showEventSchedule === false) return null;

  const schedule = settings?.eventSchedule || {};
  const day1Label = schedule.day1Label || "Day 1";
  const day2Label = schedule.day2Label || "Day 2";
  const day1Rows = Array.isArray(schedule.day1Rows) ? schedule.day1Rows : [];
  const day2Rows = Array.isArray(schedule.day2Rows) ? schedule.day2Rows : [];

  const rows = activeDay === "day1" ? day1Rows : day2Rows;
  const activeLabel = activeDay === "day1" ? day1Label : day2Label;

  return (
    <section className="schedule-section" id="schedule" aria-label="Event schedule">
      <div className="container">
        <div className="schedule-header">
          <div>
            <p className="eyebrow dark">
              <span className="eyebrow-line"></span> EVENT SCHEDULE
            </p>
            <h2>
              Day-Wise <em>Schedule</em>
            </h2>
          </div>

          <div className="schedule-day-tabs" role="tablist" aria-label="Schedule days">
            <button
              type="button"
              role="tab"
              aria-selected={activeDay === "day1"}
              className={`schedule-day-btn ${activeDay === "day1" ? "is-active" : ""}`}
              onClick={() => setActiveDay("day1")}
            >
              {day1Label}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeDay === "day2"}
              className={`schedule-day-btn ${activeDay === "day2" ? "is-active" : ""}`}
              onClick={() => setActiveDay("day2")}
            >
              {day2Label}
            </button>
          </div>
        </div>

        <div className="schedule-table-card">
          {rows.length === 0 ? (
            <div className="schedule-empty">
              No schedule entries added for {activeLabel} yet.
            </div>
          ) : (
            <div className="schedule-table-wrap">
              <table className="schedule-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Time</th>
                    <th>Event / Activity</th>
                    <th>Venue / Details</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, idx) => (
                    <tr key={`${activeDay}-${idx}`}>
                      <td className="schedule-index-cell">
                        {String(idx + 1).padStart(2, "0")}
                      </td>
                      <td className="schedule-time-cell">
                        {row.time || "—"}
                      </td>
                      <td className="schedule-event-cell">
                        {row.event || "—"}
                      </td>
                      <td className="schedule-venue-cell">
                        {row.venue || "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
