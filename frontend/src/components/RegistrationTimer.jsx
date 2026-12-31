import { useEffect, useState } from "react";

function pad2(n) {
  return String(Math.max(0, n)).padStart(2, "0");
}

function UnitIcon({ type }) {
  if (type === "days") {
    return (
      <svg viewBox="0 0 24 24" className="reg-timer-icon" aria-hidden="true">
        <rect
          x="3"
          y="5"
          width="18"
          height="16"
          rx="2.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
        />
        <path
          d="M3 10h18M8 3v4M16 3v4M8 14h2M12 14h2M16 14h0.5M8 17.5h2M12 17.5h2"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  if (type === "hours") {
    return (
      <svg viewBox="0 0 24 24" className="reg-timer-icon" aria-hidden="true">
        <circle
          cx="12"
          cy="12"
          r="9"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
        />
        <path
          d="M12 7v5l3.5 2"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (type === "min") {
    return (
      <svg viewBox="0 0 24 24" className="reg-timer-icon" aria-hidden="true">
        <circle
          cx="12"
          cy="13"
          r="8"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
        />
        <path
          d="M10 3h4M12 3v2M18 6l1.5-1.5M12 13l3-2.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className="reg-timer-icon" aria-hidden="true">
      <path
        d="M13 2L4.5 13.5H11.5L10.5 22L19.5 10.5H12.5L13 2Z"
        fill="currentColor"
      />
    </svg>
  );
}

function TimerCircle({ value, label, iconType, progress, isPulse = false }) {
  const radius = 50;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0.18, Math.min(1, progress));
  const offset = circumference * (1 - clamped);

  return (
    <div className={`reg-timer-circle ${isPulse ? "is-pulse" : ""}`}>
      <svg
        className="reg-timer-ring"
        viewBox="0 0 116 116"
        aria-hidden="true"
      >
        <circle className="reg-timer-ring-bg" cx="58" cy="58" r={radius} />
        <circle
          className="reg-timer-ring-fg"
          cx="58"
          cy="58"
          r={radius}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
        />
      </svg>
      <div className="reg-timer-circle-inner">
        <UnitIcon type={iconType} />
        <strong>{pad2(value)}</strong>
        <span>{label}</span>
      </div>
    </div>
  );
}

export default function RegistrationTimer({ settings, onNavigate }) {
  const [now, setNow] = useState(() => Date.now());

  const showTimer = settings?.showRegistrationTimer !== false;
  const targetMs = settings?.registrationStartAt
    ? new Date(settings.registrationStartAt).getTime()
    : 0;
  const validTarget = Number.isFinite(targetMs) && targetMs > 0 ? targetMs : 0;

  useEffect(() => {
    if (!showTimer || !validTarget) return undefined;
    setNow(Date.now());
    const id = setInterval(() => {
      setNow(Date.now());
    }, 1000);
    return () => clearInterval(id);
  }, [showTimer, validTarget]);

  if (!showTimer) return null;

  const remainingMs = validTarget ? Math.max(0, validTarget - now) : 0;
  const isTimerStopped = remainingMs <= 0;

  const totalSeconds = Math.floor(remainingMs / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const showButton =
    isTimerStopped && settings?.showRegistrationButtonAfterTimer !== false;

  const title = isTimerStopped
    ? settings?.registrationOpenTitle || "REGISTRATIONS ARE NOW OPEN!"
    : settings?.registrationTimerTitle || "EVENT STARTS IN";

  const buttonText = settings?.registrationButtonText || "Register Now";

  return (
    <section className="reg-timer-section" aria-label="Registration countdown">
      <div className="container reg-timer-outer">
        {showButton && (
          <div className="reg-timer-cta-wrap">
            <a
              href="#/events"
              className="button button-orange reg-timer-btn"
              onClick={(e) => {
                e.preventDefault();
                onNavigate("/events");
              }}
            >
              {buttonText} <span>↗</span>
            </a>
          </div>
        )}

        <div className="reg-timer-hud">
          <svg
            className="reg-timer-hud-svg"
            viewBox="0 0 800 240"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="hudGoldGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#ffdf6b" />
                <stop offset="45%" stopColor="#ffb703" />
                <stop offset="100%" stopColor="#ffd166" />
              </linearGradient>
            </defs>
            <path
              className="reg-timer-hud-path"
              d="M 78 28 L 195 28 L 214 10 L 586 10 L 605 28 L 722 28 Q 748 28 762 56 L 784 114 Q 792 136 778 164 L 748 206 Q 734 226 704 226 L 96 226 Q 66 226 52 206 L 22 164 Q 8 136 16 114 L 38 56 Q 52 28 78 28 Z"
              vectorEffect="non-scaling-stroke"
            />
          </svg>

          <div className="reg-timer-hud-content">
            <h2 className="reg-timer-hud-title">{title}</h2>

            <div
              className={`reg-timer-grid ${isTimerStopped ? "is-stopped" : ""}`}
              role="timer"
              aria-live="off"
            >
              <TimerCircle
                value={days}
                label="Days"
                iconType="days"
                progress={isTimerStopped ? 0.25 : Math.min(days, 30) / 30}
              />
              <TimerCircle
                value={hours}
                label="Hours"
                iconType="hours"
                progress={isTimerStopped ? 0.25 : hours / 24}
              />
              <TimerCircle
                value={minutes}
                label="Min"
                iconType="min"
                progress={isTimerStopped ? 0.25 : minutes / 60}
              />
              <TimerCircle
                value={seconds}
                label="Sec"
                iconType="sec"
                progress={isTimerStopped ? 0.25 : seconds / 60}
                isPulse={!isTimerStopped}
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
