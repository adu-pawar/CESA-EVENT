import { memo, useEffect, useRef, useState } from "react";

const TIME_UNITS = [
  ["days", "DAYS"],
  ["hours", "HOURS"],
  ["minutes", "MINUTES"],
  ["seconds", "SECONDS"],
];

function pad2(value) {
  return String(Math.max(0, value)).padStart(2, "0");
}

function getTimeParts(targetMs, now) {
  const totalSeconds = Math.max(0, Math.floor((targetMs - now) / 1000));

  return {
    days: Math.floor(totalSeconds / 86400),
    hours: Math.floor((totalSeconds % 86400) / 3600),
    minutes: Math.floor((totalSeconds % 3600) / 60),
    seconds: totalSeconds % 60,
  };
}

function SlidingDigit({ value }) {
  const [shown, setShown] = useState(value);
  const [previous, setPrevious] = useState(value);
  const [phase, setPhase] = useState("idle");
  const displayedRef = useRef(value);

  useEffect(() => {
    if (value === displayedRef.current) return undefined;

    setPrevious(displayedRef.current);
    displayedRef.current = value;
    setShown(value);
    setPhase("moving");

    const timeoutId = window.setTimeout(() => setPhase("idle"), 460);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [value]);

  return (
    <span className="reg-timer-digit-window" aria-hidden="true">
      <span className={`reg-timer-digit-track is-${phase}`}>
        {phase !== "idle" && <span>{previous}</span>}
        <span>{shown}</span>
      </span>
    </span>
  );
}

const CountdownUnit = memo(function CountdownUnit({
  value,
  label,
  progress,
  tone,
}) {
  const digits = pad2(value);

  return (
    <div className={`reg-timer-unit reg-timer-unit-${tone}`}>
      <div className="reg-timer-number" aria-label={`${value} ${label.toLowerCase()}`}>
        {digits.split("").map((digit, index) => (
          <SlidingDigit key={`${index}-${digits.length}`} value={digit} />
        ))}
      </div>
      <span className="reg-timer-unit-label">{label}</span>
      <span className="reg-timer-progress" aria-hidden="true">
        <span style={{ width: `${Math.max(0, Math.min(1, progress)) * 100}%` }} />
      </span>
    </div>
  );
});

function formatTargetDate(targetMs) {
  if (!targetMs) return "DATE TO BE ANNOUNCED";
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(targetMs);
}

export default function RegistrationTimer({ settings, onNavigate }) {
  const [now, setNow] = useState(() => Date.now());
  const showTimer = settings?.showRegistrationTimer !== false;
  const targetMs = settings?.registrationStartAt
    ? new Date(settings.registrationStartAt).getTime()
    : 0;
  const validTarget = Number.isFinite(targetMs) && targetMs > 0 ? targetMs : 0;

  useEffect(() => {
    if (!showTimer || !validTarget || validTarget <= Date.now()) {
      return undefined;
    }

    const id = window.setInterval(() => {
      const currentTime = Date.now();
      setNow(currentTime);
      if (currentTime >= validTarget) window.clearInterval(id);
    }, 1000);

    return () => window.clearInterval(id);
  }, [showTimer, validTarget]);

  if (!showTimer) return null;

  const time = getTimeParts(validTarget, now);
  const isTimerStopped = !validTarget || validTarget <= now;
  const showButton =
    isTimerStopped && settings?.showRegistrationButtonAfterTimer !== false;
  const title = isTimerStopped
    ? settings?.registrationOpenTitle || "REGISTRATIONS ARE NOW OPEN!"
    : settings?.registrationTimerTitle || "EVENT STARTS IN";
  const subtitle =
    settings?.registrationTimerSubtitle ||
    "Get ready! Event registrations will open soon.";
  const buttonText = settings?.registrationButtonText || "Register Now";

  return (
    <section className="reg-timer-section" aria-label="Registration countdown">
      <div className="reg-timer-ambient" aria-hidden="true">
        <span className="reg-timer-orb reg-timer-orb-one" />
        <span className="reg-timer-orb reg-timer-orb-two" />
        <div className="reg-timer-particles">
          {Array.from({ length: 10 }, (_, index) => (
            <span key={index} />
          ))}
        </div>
      </div>

      <div className="container reg-timer-outer">
        <header className="reg-timer-intro">
          <p className="reg-timer-eyebrow">
            <span />
            CESA FEST <i>·</i> VPKBIET BARAMATI
          </p>
          <h2 className="reg-timer-event-title">
            <span>COUNTING DOWN</span>
            <strong>TO WHAT&apos;S NEXT.</strong>
          </h2>
          <p className="reg-timer-subtitle">{subtitle}</p>
        </header>

        {showButton && (
          <a
            href="#/events"
            className="button button-orange reg-timer-btn"
            onClick={(event) => {
              event.preventDefault();
              onNavigate("/events");
            }}
          >
            {buttonText} <span>↗</span>
          </a>
        )}

        <div className="reg-timer-hud">
          <div className="reg-timer-hud-content">
            <div className="reg-timer-status">
              <span className="reg-timer-status-dot" />
              <h3 className="reg-timer-hud-title">{title}</h3>
            </div>

            <div
              className={`reg-timer-grid${isTimerStopped ? " is-stopped" : ""}`}
              role="timer"
              aria-live="off"
              aria-label="Event countdown"
            >
              {TIME_UNITS.map(([unit, label]) => {
                const progress =
                  unit === "days"
                    ? Math.min(time.days, 30) / 30
                    : time[unit] / (unit === "hours" ? 24 : 60);
                return (
                  <CountdownUnit
                    key={unit}
                    tone={unit}
                    value={time[unit]}
                    label={label}
                    progress={isTimerStopped ? 0 : progress}
                  />
                );
              })}
            </div>

            <div className="reg-timer-date">
              <span className="reg-timer-date-line" />
              <span className="reg-timer-date-label">EVENT DATE</span>
              <time
                dateTime={
                  validTarget ? new Date(validTarget).toISOString() : undefined
                }
              >
                {formatTargetDate(validTarget)}
              </time>
              <span className="reg-timer-date-line" />
            </div>
          </div>
        </div>
        <p className="reg-timer-footnote">
          <span>✦</span> SOMETHING EXTRAORDINARY IS ON THE HORIZON <span>✦</span>
        </p>
      </div>
    </section>
  );
}
