import { DEFAULT_SCORE_COLUMNS, getScoreCellValue } from "../data/store";

export default function ScoreListModal({ event, onClose }) {
  if (!event) return null;
  const columns =
    Array.isArray(event.winners?.columns) && event.winners.columns.length > 0
      ? event.winners.columns
      : DEFAULT_SCORE_COLUMNS;
  const rows = Array.isArray(event.winners?.standings)
    ? event.winners.standings.filter((r) =>
        columns.some((col) => String(getScoreCellValue(r, col.key)).trim()),
      )
    : [];

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        className="admin-modal admin-modal-wide"
        role="dialog"
        aria-modal="true"
      >
        <button
          type="button"
          className="modal-close"
          aria-label="Close result"
          onClick={onClose}
        >
          ×
        </button>
        <p className="eyebrow dark">
          <span className="eyebrow-line"></span> RESULT
        </p>
        <h2>{event.title} — Result</h2>
        {rows.length === 0 ? (
          <div className="admin-empty" style={{ padding: "24px" }}>
            No result entries added yet.
          </div>
        ) : (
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
                {rows.map((row, idx) => (
                  <tr key={`${row.teamName}-${idx}`}>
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
                            {val ? (
                              <span className="points-pill">{val}</span>
                            ) : (
                              "—"
                            )}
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
        )}
        <div className="admin-modal-footer">
          <button type="button" className="btn-outline" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
