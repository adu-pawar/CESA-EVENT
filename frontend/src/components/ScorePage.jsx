import { useEffect, useMemo, useState } from "react";
import WinnersShowcase from "./WinnersShowcase";
import { DEFAULT_SCORE_COLUMNS, getScoreCellValue } from "../data/store";

export default function ScorePage({
  events = [],
  initialEventId = "",
  loading = false,
  apiError = "",
  onNavigate,
}) {
  const defaultEventId = useMemo(() => {
    if (initialEventId && events.some((e) => e.id === initialEventId)) {
      return initialEventId;
    }
    const withResults = events.find(
      (e) =>
        e.showScoreList &&
        Array.isArray(e.winners?.standings) &&
        e.winners.standings.some((r) => r?.teamName?.trim()),
    );
    return withResults?.id || events[0]?.id || "";
  }, [events, initialEventId]);

  const [selectedId, setSelectedId] = useState(defaultEventId);
  const [selectedGroup, setSelectedGroup] = useState("");

  useEffect(() => {
    if (initialEventId && events.some((e) => e.id === initialEventId)) {
      setSelectedId(initialEventId);
    } else if (!selectedId && defaultEventId) {
      setSelectedId(defaultEventId);
    }
  }, [initialEventId, defaultEventId, events, selectedId]);

  const selectedEvent = useMemo(
    () => events.find((e) => e.id === selectedId) || null,
    [events, selectedId],
  );

  const columns = useMemo(
    () =>
      Array.isArray(selectedEvent?.winners?.columns) &&
      selectedEvent.winners.columns.length > 0
        ? selectedEvent.winners.columns
        : DEFAULT_SCORE_COLUMNS,
    [selectedEvent],
  );

  const rows = useMemo(
    () =>
      Array.isArray(selectedEvent?.winners?.standings)
        ? selectedEvent.winners.standings.filter((r) =>
            columns.some((col) =>
              String(getScoreCellValue(r, col.key)).trim(),
            ),
          )
        : [],
    [selectedEvent, columns],
  );

  const groupedStandings = useMemo(() => {
    const hasGroups = rows.some((r) => String(r.group || "").trim());
    if (!hasGroups) return null;
    const map = new Map();
    for (const row of rows) {
      const g = String(row.group || "").trim() || "Ungrouped";
      if (!map.has(g)) map.set(g, []);
      map.get(g).push(row);
    }
    return Array.from(map.entries());
  }, [rows]);

  const activeGroup = groupedStandings
    ? selectedGroup === "all" ||
      groupedStandings.some(([g]) => g === selectedGroup)
      ? selectedGroup || groupedStandings[0][0]
      : groupedStandings[0][0]
    : "";

  if (loading) {
    return (
      <div className="subpage-shell">
        <section className="section">
          <div className="container">
            <div className="empty-state-box">
              <h2>Loading Results...</h2>
              <p>Fetching event results from database.</p>
            </div>
          </div>
        </section>
      </div>
    );
  }

  if (apiError && events.length === 0) {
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

  const isResultVisible =
    Boolean(selectedEvent?.showScoreList) && rows.length > 0;

  const renderTable = (tableRows, keyPrefix) => (
    <div className="standings-table-wrap">
      <table className="standings-table">
        <thead>
          <tr>
            <th>#</th>
            {columns.map((col) => (
              <th key={col.key}>{col.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {tableRows.map((row, idx) => (
            <tr key={`${keyPrefix}-${row.teamName}-${idx}`}>
              <td className="standings-rank-cell">
                {idx === 0
                  ? "🥇 1"
                  : idx === 1
                    ? "🥈 2"
                    : idx === 2
                      ? "🥉 3"
                      : `#${idx + 1}`}
              </td>
              {columns.map((col, colIdx) => {
                const val = getScoreCellValue(row, col.key);
                if (col.key === "teamName") {
                  return (
                    <td className="standings-team-cell" key={col.key}>
                      {val || "—"}
                    </td>
                  );
                }
                if (col.key === "points" || colIdx === 1) {
                  return (
                    <td className="standings-points-cell" key={col.key}>
                      {val ? <span className="points-pill">{val}</span> : "—"}
                    </td>
                  );
                }
                return (
                  <td className="standings-kills-cell" key={col.key}>
                    {val || "—"}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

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
            <span className="eyebrow-line"></span> EVENT-WISE RESULTS
          </p>
          <h1>Event Result</h1>
          <p className="subpage-copy">
            Select an event below to check the published result.
          </p>
        </div>
      </section>

      <section className="section">
        <div className="container" style={{ display: "grid", gap: "24px" }}>
          <div className="panel-card">
            <h3 style={{ marginBottom: "12px" }}>Select Event</h3>
            {events.length === 0 ? (
              <div className="admin-empty">No events found.</div>
            ) : (
              <div className="winners-mode-tabs">
                {events.map((evt) => {
                  const count =
                    evt.showScoreList && Array.isArray(evt.winners?.standings)
                      ? evt.winners.standings.filter((r) => r?.teamName?.trim())
                          .length
                      : 0;
                  return (
                    <button
                      type="button"
                      key={evt.id}
                      className={`winners-mode-btn ${selectedId === evt.id ? "is-active" : ""}`}
                      onClick={() => {
                        setSelectedId(evt.id);
                        setSelectedGroup("");
                      }}
                    >
                      {evt.title}
                      {count > 0 ? ` (${count})` : ""}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {selectedEvent && (
            <>
              {selectedEvent.showScoreList ? (
                <div className="panel-card">
                  <div className="panel-card-header">
                    <div>
                      <h2>{selectedEvent.title} — Result</h2>
                      <p>
                        {isResultVisible
                          ? `Showing ${rows.length} ${rows.length === 1 ? "entry" : "entries"}.`
                          : "No entries in the result yet."}
                      </p>
                    </div>
                  </div>

                  {!isResultVisible ? (
                    <div className="admin-empty" style={{ padding: "28px" }}>
                      No published result for {selectedEvent.title} yet.
                    </div>
                  ) : groupedStandings ? (
                    <div style={{ display: "grid", gap: "20px" }}>
                      <div className="winners-mode-tabs">
                        {groupedStandings.map(([groupName, groupRows]) => (
                          <button
                            type="button"
                            key={groupName}
                            className={`winners-mode-btn ${activeGroup === groupName ? "is-active" : ""}`}
                            onClick={() => setSelectedGroup(groupName)}
                          >
                            {groupName} ({groupRows.length})
                          </button>
                        ))}
                        {groupedStandings.length > 1 && (
                          <button
                            type="button"
                            className={`winners-mode-btn ${activeGroup === "all" ? "is-active" : ""}`}
                            onClick={() => setSelectedGroup("all")}
                          >
                            All Groups ({groupedStandings.length})
                          </button>
                        )}
                      </div>

                      {groupedStandings
                        .filter(
                          ([groupName]) =>
                            activeGroup === "all" ||
                            activeGroup === groupName,
                        )
                        .map(([groupName, groupRows]) => (
                          <div key={groupName}>
                            <h3 style={{ marginBottom: "10px" }}>
                              {groupName} ({groupRows.length}{" "}
                              {groupRows.length === 1 ? "Team" : "Teams"})
                            </h3>
                            {renderTable(groupRows, groupName)}
                          </div>
                        ))}
                    </div>
                  ) : (
                    renderTable(rows, "all")
                  )}
                </div>
              ) : selectedEvent.showWinners ? (
                <WinnersShowcase event={selectedEvent} />
              ) : (
                <div className="panel-card">
                  <div className="admin-empty" style={{ padding: "28px" }}>
                    Results for {selectedEvent.title} are not published yet.
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </section>
    </div>
  );
}
