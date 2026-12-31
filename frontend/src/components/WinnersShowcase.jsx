import { hasWinnersData } from "../data/store";

export default function WinnersShowcase({ event, compact = false }) {
  if (!hasWinnersData(event)) return null;

  const { first, second, third, note } = event.winners;
  const slots = [
    { key: "first", rank: "1st Place", badge: "🥇", data: first, cls: "rank-1" },
    {
      key: "second",
      rank: "2nd Place",
      badge: "🥈",
      data: second,
      cls: "rank-2",
    },
    { key: "third", rank: "3rd Place", badge: "🥉", data: third, cls: "rank-3" },
  ].filter((s) => s.data?.teamName?.trim());

  if (slots.length === 0) return null;

  return (
    <div className={`winners-showcase ${compact ? "is-compact" : ""}`}>
      <div className="winners-header">
        <p className="eyebrow dark">
          <span className="eyebrow-line"></span> WINNING TEAMS
        </p>
        <h3>{event.title} — Official Winners</h3>
        {note && <p className="winners-note">{note}</p>}
      </div>

      <div className="winners-grid">
        {slots.map((slot) => (
          <div className={`winner-card ${slot.cls}`} key={slot.key}>
            <div className="winner-rank">
              <span>{slot.badge}</span> {slot.rank}
            </div>
            <strong>{slot.data.teamName}</strong>
            {slot.data.members && (
              <p className="winner-members">{slot.data.members}</p>
            )}
            {slot.data.prize && (
              <span className="winner-prize">Prize: {slot.data.prize}</span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
