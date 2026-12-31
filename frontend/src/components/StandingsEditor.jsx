import { useEffect, useState } from "react";
import { DEFAULT_SCORE_COLUMNS, getScoreCellValue } from "../data/store";

export default function StandingsEditor({
  standings = [],
  columns = [],
  registeredTeams = [],
  scoreGroups = [],
  onSaveGroups,
  onDeleteGroups,
  onChange,
  onColumnsChange,
}) {
  const rows = Array.isArray(standings) ? standings : [];
  const activeColumns =
    Array.isArray(columns) && columns.length > 0
      ? columns
      : DEFAULT_SCORE_COLUMNS;
  const [teamsPerGroup, setTeamsPerGroup] = useState("4");
  const [groupBusy, setGroupBusy] = useState(false);

  // Auto-populate all registered teams when the result list is empty
  useEffect(() => {
    if (rows.length === 0 && registeredTeams.length > 0) {
      onChange(
        registeredTeams.map((teamName) => ({
          teamName,
          points: "",
          kills: "",
          group: "",
          values: {},
        })),
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [registeredTeams.length]);

  const handleLoadRegisteredTeams = () => {
    const existing = new Set(
      rows.map((r) => String(r.teamName || "").trim().toLowerCase()),
    );
    const missing = registeredTeams.filter(
      (name) => name && !existing.has(name.toLowerCase()),
    );
    if (missing.length === 0) return;
    onChange([
      ...rows,
      ...missing.map((teamName) => ({
        teamName,
        points: "",
        kills: "",
        group: "",
        values: {},
      })),
    ]);
  };

  const handleAddColumn = () => {
    if (!onColumnsChange) return;
    const key = `col_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    onColumnsChange([
      ...activeColumns,
      { key, label: `Column ${activeColumns.length + 1}` },
    ]);
  };

  const handleUpdateColumnLabel = (colKey, label) => {
    if (!onColumnsChange) return;
    onColumnsChange(
      activeColumns.map((col) =>
        col.key === colKey ? { ...col, label } : col,
      ),
    );
  };

  const handleRemoveColumn = (colKey) => {
    if (!onColumnsChange || colKey === "teamName" || activeColumns.length <= 1) {
      return;
    }
    onColumnsChange(activeColumns.filter((col) => col.key !== colKey));
  };

  const handleAddRow = () => {
    onChange([
      ...rows,
      {
        teamName: "",
        points: "",
        kills: "",
        group: "",
        values: {},
      },
    ]);
  };

  const handleUpdateCell = (index, key, value) => {
    onChange(
      rows.map((row, idx) => {
        if (idx !== index) return row;
        if (key === "teamName" || key === "points" || key === "kills" || key === "group") {
          return { ...row, [key]: value };
        }
        return {
          ...row,
          values: { ...(row.values || {}), [key]: value },
        };
      }),
    );
  };

  const handleMoveRow = (index, direction) => {
    const target = index + direction;
    if (target < 0 || target >= rows.length) return;
    const copy = [...rows];
    [copy[index], copy[target]] = [copy[target], copy[index]];
    onChange(copy);
  };

  const handleRemoveRow = (index) => {
    onChange(rows.filter((_, idx) => idx !== index));
  };

  const handleAutoCreateGroups = async () => {
    const perGroup = Math.max(1, parseInt(teamsPerGroup, 10) || 1);
    const nextRows = rows.map((row, idx) => ({
      ...row,
      group: `Group ${Math.floor(idx / perGroup) + 1}`,
    }));
    onChange(nextRows);
    if (onSaveGroups) {
      setGroupBusy(true);
      try {
        await onSaveGroups(nextRows);
      } finally {
        setGroupBusy(false);
      }
    }
  };

  const handleClearGroups = async () => {
    const cleared = rows.map((row) => ({ ...row, group: "" }));
    onChange(cleared);
    if (onDeleteGroups) {
      setGroupBusy(true);
      try {
        await onDeleteGroups();
      } finally {
        setGroupBusy(false);
      }
    }
  };

  const hasGroups = rows.some((r) => String(r.group || "").trim());
  const dbGroups = Array.isArray(scoreGroups) ? scoreGroups : [];

  const sortCol =
    activeColumns.find((c) => c.key === "points") ||
    activeColumns.find((c) => c.key !== "teamName") ||
    null;

  const handleSortByPoints = () => {
    if (!sortCol) return;
    const scoreOf = (row) => {
      const p = parseFloat(getScoreCellValue(row, sortCol.key));
      return Number.isNaN(p) ? -Infinity : p;
    };
    if (!hasGroups) {
      const sorted = [...rows].sort((a, b) => scoreOf(b) - scoreOf(a));
      onChange(sorted);
      return;
    }
    const grouped = new Map();
    for (const row of rows) {
      const g = String(row.group || "").trim() || "Ungrouped";
      if (!grouped.has(g)) grouped.set(g, []);
      grouped.get(g).push(row);
    }
    const sorted = [];
    for (const list of grouped.values()) {
      list.sort((a, b) => scoreOf(b) - scoreOf(a));
      sorted.push(...list);
    }
    onChange(sorted);
  };

  const teamCol =
    activeColumns.find((c) => c.key === "teamName") || {
      key: "teamName",
      label: "Team Name",
    };
  const metricColumns = activeColumns.filter((c) => c.key !== "teamName");

  return (
    <div className="standings-editor-section">
      <div className="standings-editor-header">
        <div>
          <h4>Event Result List &amp; Editable Columns</h4>
          <p className="cell-sub">
            Customize column headers or add new columns for this event, then
            enter each team&apos;s values.
          </p>
        </div>
        <div className="row-actions">
          {registeredTeams.length > 0 && (
            <button
              type="button"
              className="btn-sm"
              onClick={handleLoadRegisteredTeams}
              title="Add any newly registered teams to the list"
            >
              Sync Registered Teams ({registeredTeams.length})
            </button>
          )}
          {rows.length > 1 && sortCol && (
            <button
              type="button"
              className="btn-sm"
              onClick={handleSortByPoints}
              title={`Sort teams by highest ${sortCol.label} first`}
            >
              Sort by {sortCol.label || "Score"} ↓
            </button>
          )}
          <button
            type="button"
            className="btn-sm btn-primary-sm"
            onClick={handleAddRow}
          >
            + Add Team
          </button>
        </div>
      </div>

      {onColumnsChange && (
        <div className="standings-columns-bar">
          <div className="standings-columns-bar-head">
            <span>Table Columns (Edit Headers or Add Columns)</span>
            <button
              type="button"
              className="btn-sm"
              onClick={handleAddColumn}
            >
              + Add Column
            </button>
          </div>
          <div className="standings-columns-list">
            {activeColumns.map((col, idx) => (
              <div className="standings-column-chip" key={col.key}>
                <span className="standings-column-index">#{idx + 1}</span>
                <input
                  type="text"
                  value={col.label}
                  onChange={(e) =>
                    handleUpdateColumnLabel(col.key, e.target.value)
                  }
                  placeholder="Column header"
                  aria-label={`Column ${idx + 1} header`}
                />
                {col.key !== "teamName" && activeColumns.length > 1 && (
                  <button
                    type="button"
                    className="btn-sm btn-danger"
                    onClick={() => handleRemoveColumn(col.key)}
                    title={`Remove ${col.label || "column"}`}
                  >
                    ×
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {registeredTeams.length > 0 && (
        <datalist id="registered-teams-datalist">
          {registeredTeams.map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
      )}

      {rows.length > 0 && (
        <div
          style={{
            marginBottom: "14px",
            display: "grid",
            gap: "10px",
          }}
        >
          <div
            className="admin-filters"
            style={{
              marginBottom: 0,
              alignItems: "center",
              flexWrap: "wrap",
            }}
          >
            <label
              htmlFor="teams-per-group"
              style={{ fontSize: "0.88rem", fontWeight: 600 }}
            >
              Teams per Group:
            </label>
            <input
              id="teams-per-group"
              type="number"
              min="1"
              value={teamsPerGroup}
              onChange={(e) => setTeamsPerGroup(e.target.value)}
              style={{ width: "90px" }}
              placeholder="e.g. 4"
            />
            <button
              type="button"
              className="btn-sm btn-primary-sm"
              disabled={groupBusy}
              onClick={handleAutoCreateGroups}
            >
              {groupBusy ? "Saving..." : "Create Groups"}
            </button>
            {(hasGroups || dbGroups.length > 0) && (
              <button
                type="button"
                className="btn-sm btn-danger"
                disabled={groupBusy}
                onClick={handleClearGroups}
              >
                Delete Groups
              </button>
            )}
          </div>

          {dbGroups.length > 0 ? (
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                gap: "8px",
                alignItems: "center",
              }}
            >
              <span className="status-pill verified">
                ✓ Groups Created in Database ({dbGroups.length})
              </span>
              {dbGroups.map((g) => (
                <span className="status-pill" key={g.name}>
                  {g.name}: {Array.isArray(g.teams) ? g.teams.length : 0} teams
                </span>
              ))}
            </div>
          ) : hasGroups ? (
            <div>
              <span className="status-pill upcoming">
                Groups assigned locally — click Save Result to store in
                database
              </span>
            </div>
          ) : null}
        </div>
      )}

      {rows.length === 0 ? (
        <div className="admin-empty" style={{ padding: "18px" }}>
          No teams added to the result yet. Click &ldquo;+ Add Team&rdquo; to
          add entries.
        </div>
      ) : (
        <div className="standings-editor-list">
          {rows.map((row, index) => (
            <div className="standings-editor-row" key={index}>
              <div className="form-field standings-col-team">
                <label>{teamCol.label || "Team Name"} *</label>
                <input
                  type="text"
                  list="registered-teams-datalist"
                  value={row.teamName}
                  onChange={(e) =>
                    handleUpdateCell(index, "teamName", e.target.value)
                  }
                  placeholder="e.g. Team Alpha"
                />
              </div>
              <div className="form-field standings-col-metric">
                <label>Group</label>
                <input
                  type="text"
                  value={row.group || ""}
                  onChange={(e) =>
                    handleUpdateCell(index, "group", e.target.value)
                  }
                  placeholder="e.g. Group 1"
                />
              </div>
              {metricColumns.map((col) => (
                <div className="form-field standings-col-metric" key={col.key}>
                  <label>{col.label || "Column"}</label>
                  <input
                    type="text"
                    value={getScoreCellValue(row, col.key)}
                    onChange={(e) =>
                      handleUpdateCell(index, col.key, e.target.value)
                    }
                    placeholder={`Enter ${col.label || "value"}`}
                  />
                </div>
              ))}
              <div className="standings-col-actions">
                <button
                  type="button"
                  className="btn-sm"
                  disabled={index === 0}
                  onClick={() => handleMoveRow(index, -1)}
                  title="Move up"
                >
                  ↑
                </button>
                <button
                  type="button"
                  className="btn-sm"
                  disabled={index === rows.length - 1}
                  onClick={() => handleMoveRow(index, 1)}
                  title="Move down"
                >
                  ↓
                </button>
                <button
                  type="button"
                  className="btn-sm btn-danger"
                  onClick={() => handleRemoveRow(index)}
                  title="Remove team"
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
}
