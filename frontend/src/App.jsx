import { useEffect, useRef, useState } from "react";
import "./App.css";
import Logo from "./imgs/logo.png";
import HeroVideo from "./imgs/gemini_generated_video_116afc18.mp4";
import Img1 from "./imgs/1.png";
import Img2 from "./imgs/2.png";
import Img3 from "./imgs/3.png";
import Img4 from "./imgs/4.png";
import Img5 from "./imgs/5.png";
import Img6 from "./imgs/6.png";
import Img7 from "./imgs/7.png";
import {
  clearRegistrationsApi,
  createEventApi,
  DEFAULT_SITE_SETTINGS,
  deleteEventApi,
  deleteRegistrationApi,
  fetchEventStats,
  fetchEvents,
  fetchRegistrationsApi,
  fetchSiteSettingsApi,
  getAdminToken,
  importBackupApi,
  resetEventsApi,
  submitRegistrationApi,
  updateEventApi,
  updateRegistrationStatusApi,
} from "./data/api";
import EventsPage from "./components/EventsPage";
import EventRegistrationForm from "./components/EventRegistrationForm";
import ScorePage from "./components/ScorePage";
import AdminDashboard from "./components/AdminDashboard";
import CoordinatorDashboard from "./components/CoordinatorDashboard";
import RegistrationTimer from "./components/RegistrationTimer";
import EventSchedule from "./components/EventSchedule";

const galleryImages = [
  [Img1, "Highlight 01"],
  [Img2, "Highlight 02"],
  [Img3, "Highlight 03"],
  [Img4, "Highlight 04"],
  [Img5, "Highlight 05"],
  [Img6, "Highlight 06"],
  [Img7, "Highlight 07"],
];

const committee = [
  {
    name: "Ayush M. Wanave",
    role: "President",
  },
  {
    name: "Sejal S. Nikam",
    role: "Vice President",
  },
  {
    name: "Namrata R. Bhosale",
    role: "Secretary",
  },
  {
    name: "Aditya U. Pawar",
    role: "J-Secretary",
  },
  {
    name: "Vinay D. Pandav",
    role: "Treasurer",
  },
  {
    name: "Pranav A. Supekar",
    role: "Technical Coordinator",
  },
  {
    name: "Sakshi S. Burungale",
    role: "Event Coordinator",
  },
  {
    name: "Suraj G. Kadam",
    role: "Event Coordinator",
  },
  {
    name: "Sanchal A. Bhosale",
    role: "Publicity & Social Media Coordinator",
  },
  {
    name: "Samiksha R. Kshirsagar",
    role: "Creativity Head",
  },
  {
    name: "Vaishnavi V. Kharade",
    role: "Creativity Head",
  },
  {
    name: "Parth S. Pawar",
    role: "Discipline Head",
  },
];

function parseHashRoute() {
  const raw = window.location.hash || "";
  if (raw.startsWith("#/")) {
    const path = raw.slice(1); // e.g. "/events", "/register/free-fire", "/admin"
    const parts = path.split("/").filter(Boolean);
    if (parts[0] === "events") return { page: "events" };
    if (parts[0] === "scores" || parts[0] === "result" || parts[0] === "results") {
      return { page: "score", eventId: "" };
    }
    if (parts[0] === "register" && parts[1]) {
      return { page: "register", eventId: decodeURIComponent(parts[1]) };
    }
    if ((parts[0] === "score" || parts[0] === "result") && parts[1]) {
      return { page: "score", eventId: decodeURIComponent(parts[1]) };
    }
    if (parts[0] === "admin") return { page: "admin" };
    if (parts[0] === "coordinator") return { page: "coordinator" };
  }
  return { page: "home" };
}

function App() {
  const [route, setRoute] = useState(parseHashRoute);
  const [menuOpen, setMenuOpen] = useState(false);
  const [events, setEvents] = useState([]);
  const [eventCounts, setEventCounts] = useState({});
  const [siteSettings, setSiteSettings] = useState({
    ...DEFAULT_SITE_SETTINGS,
  });
  const [registrations, setRegistrations] = useState([]);
  const [loadingEvents, setLoadingEvents] = useState(true);
  const [apiError, setApiError] = useState("");
  const heroVideoRef = useRef(null);

  useEffect(() => {
    if (route.page !== "home") return;
    const video = heroVideoRef.current;
    if (!video) return;

    let cancelled = false;

    const unlockOnInteract = () => {
      if (cancelled) return;
      const el = heroVideoRef.current;
      if (!el) return;
      el.play().catch(() => {});
      window.removeEventListener("pointerdown", unlockOnInteract);
      window.removeEventListener("keydown", unlockOnInteract);
    };

    video.muted = false;
    video.volume = 1;
    video.play().catch(() => {
      if (cancelled) return;
      video.muted = false;
      video.play().catch(() => {});
      window.addEventListener("pointerdown", unlockOnInteract, { once: true });
      window.addEventListener("keydown", unlockOnInteract, { once: true });
    });

    return () => {
      cancelled = true;
      window.removeEventListener("pointerdown", unlockOnInteract);
      window.removeEventListener("keydown", unlockOnInteract);
    };
  }, [route.page]);

  const refreshPublicEvents = async () => {
    setLoadingEvents(true);
    try {
      const [evts, stats, settings] = await Promise.all([
        fetchEvents(),
        fetchEventStats().catch(() => ({})),
        fetchSiteSettingsApi().catch(() => ({ showScoresNav: true })),
      ]);
      setEvents(evts);
      setEventCounts(stats || {});
      if (settings && typeof settings === "object") {
        setSiteSettings((prev) => ({ ...prev, ...settings }));
      }
      setApiError("");
    } catch (err) {
      setApiError(err.message || "Unable to load events from backend.");
    } finally {
      setLoadingEvents(false);
    }
  };

  const refreshAdminRegistrations = async () => {
    if (!getAdminToken()) {
      setRegistrations([]);
      return [];
    }
    const list = await fetchRegistrationsApi();
    setRegistrations(list);
    return list;
  };

  const refreshAllData = async () => {
    await refreshPublicEvents();
    if (getAdminToken()) {
      try {
        await refreshAdminRegistrations();
      } catch (err) {
        console.error("Failed to fetch registrations:", err);
      }
    }
  };

  useEffect(() => {
    refreshPublicEvents();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      const next = parseHashRoute();
      setRoute(next);
      if (
        next.page === "events" ||
        next.page === "register" ||
        next.page === "score" ||
        next.page === "admin"
      ) {
        refreshAllData();
      }
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const closeMenu = () => setMenuOpen(false);

  const navigate = (path) => {
    closeMenu();
    const targetHash = path.startsWith("/") ? `#${path}` : `#/${path}`;
    if (window.location.hash === targetHash) {
      setRoute(parseHashRoute());
    } else {
      window.location.hash = targetHash;
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const navigateToSection = (sectionId) => {
    closeMenu();
    if (route.page !== "home") {
      window.location.hash = "#/";
      setRoute({ page: "home" });
      setTimeout(() => {
        const el = document.getElementById(sectionId);
        if (el) el.scrollIntoView({ behavior: "smooth" });
      }, 60);
    } else {
      const el = document.getElementById(sectionId);
      if (el) el.scrollIntoView({ behavior: "smooth" });
    }
  };

  const handleCreateEvent = async (eventPayload) => {
    const created = await createEventApi(eventPayload);
    setEvents((prev) => [...prev, created]);
    return created;
  };

  const handleUpdateEvent = async (eventId, patch) => {
    const updated = await updateEventApi(eventId, patch);
    setEvents((prev) => prev.map((ev) => (ev.id === eventId ? updated : ev)));
    return updated;
  };

  const handleDeleteEvent = async (eventId) => {
    await deleteEventApi(eventId);
    setEvents((prev) => prev.filter((ev) => ev.id !== eventId));
  };

  const handleSubmitRegistration = async (eventId, formData) => {
    const created = await submitRegistrationApi(eventId, formData);
    const nextCount = (eventCounts[eventId] || 0) + 1;
    setEventCounts((prev) => ({
      ...prev,
      [eventId]: nextCount,
    }));
    setEvents((prev) =>
      prev.map((ev) => {
        if (
          ev.id === eventId &&
          ev.maxRegistrations > 0 &&
          nextCount >= ev.maxRegistrations
        ) {
          return { ...ev, registrationStatus: "closed", isOpen: false };
        }
        return ev;
      }),
    );
    if (getAdminToken()) {
      setRegistrations((prev) => [created, ...prev]);
    }
    return created;
  };

  const handleUpdateRegistrationStatus = async (id, status) => {
    const updated = await updateRegistrationStatusApi(id, status);
    setRegistrations((prev) => prev.map((r) => (r.id === id ? updated : r)));
    return updated;
  };

  const handleDeleteRegistration = async (id) => {
    await deleteRegistrationApi(id);
    setRegistrations((prev) => prev.filter((r) => r.id !== id));
    fetchEventStats()
      .then((stats) => setEventCounts(stats || {}))
      .catch(() => {});
  };

  const handleClearRegistrations = async () => {
    await clearRegistrationsApi();
    setRegistrations([]);
    setEventCounts({});
  };

  const handleImportBackup = async (importedEvents, importedRegistrations) => {
    const result = await importBackupApi(importedEvents, importedRegistrations);
    setEvents(result.events);
    setRegistrations(result.registrations);
    fetchEventStats()
      .then((stats) => setEventCounts(stats || {}))
      .catch(() => {});
    return result;
  };

  const handleResetEvents = async () => {
    const defaults = await resetEventsApi();
    setEvents(defaults);
    return defaults;
  };

  const currentRegisterEvent =
    route.page === "register" || route.page === "score"
      ? events.find((e) => e.id === route.eventId) || null
      : null;

  return (
    <div className="site-shell">
      <header className="navbar">
        <a
          className="brand"
          href="#/"
          onClick={(e) => {
            e.preventDefault();
            navigate("/");
          }}
        >
          <div className="logo">
            <img src={Logo} alt="CESA Logo" />
            <span>STHAPATYA</span>
          </div>
        </a>
        <button
          className="menu-toggle"
          type="button"
          aria-label="Toggle navigation"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen(!menuOpen)}
        >
          <span></span>
          <span></span>
          <span></span>
        </button>
        <nav className={menuOpen ? "nav-links is-open" : "nav-links"}>
          <a
            href="#/events"
            className={
              route.page === "events" || route.page === "register"
                ? "nav-active"
                : ""
            }
            onClick={(e) => {
              e.preventDefault();
              navigate("/events");
            }}
          >
            Events
          </a>
          {siteSettings.showScoresNav !== false && (
            <a
              href="#/scores"
              className={route.page === "score" ? "nav-active" : ""}
              onClick={(e) => {
                e.preventDefault();
                navigate("/scores");
              }}
            >
              Result
            </a>
          )}
          <a
            href="#gallery"
            onClick={(e) => {
              e.preventDefault();
              navigateToSection("gallery");
            }}
          >
            Gallery
          </a>
          <a
            href="#committee"
            onClick={(e) => {
              e.preventDefault();
              navigateToSection("committee");
            }}
          >
            CESA Committee
          </a>
          <a
            href="#about"
            onClick={(e) => {
              e.preventDefault();
              navigateToSection("about");
            }}
          >
            About
          </a>
          <a
            href="#/admin"
            className={`nav-cta ${route.page === "admin" ? "nav-cta-active" : ""}`}
            onClick={(e) => {
              e.preventDefault();
              navigate("/admin");
            }}
          >
            Admin
          </a>
        </nav>
      </header>

      <main id="top">
        {route.page === "events" && (
          <EventsPage
            events={events}
            eventCounts={eventCounts}
            loading={loadingEvents}
            apiError={apiError}
            onRetry={refreshPublicEvents}
            onNavigate={navigate}
          />
        )}

        {route.page === "register" && (
          <EventRegistrationForm
            key={route.eventId}
            event={currentRegisterEvent}
            loading={loadingEvents}
            apiError={apiError}
            onSubmitRegistration={handleSubmitRegistration}
            onNavigate={navigate}
          />
        )}

        {route.page === "score" && (
          <ScorePage
            events={events}
            initialEventId={route.eventId}
            loading={loadingEvents}
            apiError={apiError}
            onNavigate={navigate}
          />
        )}

        {route.page === "coordinator" && (
          <CoordinatorDashboard
            events={events}
            onEventUpdated={(updated) =>
              setEvents((prev) =>
                prev.map((ev) => (ev.id === updated.id ? updated : ev)),
              )
            }
            onNavigate={navigate}
          />
        )}

        {route.page === "admin" && (
          <AdminDashboard
            events={events}
            registrations={registrations}
            siteSettings={siteSettings}
            onSiteSettingsUpdated={setSiteSettings}
            apiError={apiError}
            onCreateEvent={handleCreateEvent}
            onUpdateEvent={handleUpdateEvent}
            onDeleteEvent={handleDeleteEvent}
            onDeleteRegistration={handleDeleteRegistration}
            onClearRegistrations={handleClearRegistrations}
            onImportBackup={handleImportBackup}
            onResetEvents={handleResetEvents}
            onRefreshData={refreshAllData}
            onRefreshRegistrations={refreshAdminRegistrations}
            onNavigate={navigate}
          />
        )}

        {route.page === "home" && (
          <>
            <section className="hero-section hero-section-video">
              <video
                ref={heroVideoRef}
                className="hero-video-bg"
                src={HeroVideo}
                autoPlay
                playsInline
                preload="auto"
                aria-hidden="true"
              />
              <div className="hero-video-overlay" aria-hidden="true"></div>
              <div className="hero-grid"></div>
              <div className="hero-blueprint">
                01
                <span>
                  STRUCTURE
                  <br />/ FUTURE
                </span>
              </div>
              <div className="hero-content">
                <p className="eyebrow">
                  <span className="eyebrow-line"></span> <b>2k26 · CESA</b>
                </p>
                <p className="hero-copy">
                  <b>
                    Vidya Pratishthan&apos;s Kamalnayan Bajaj Institute of
                    Engineering and Technology, Baramati
                  </b>
                </p>
                <p className="hero-copy">
                  <b>Civil Engineering Department</b>
                </p>
                <h1>
                  STHAP<em>ATYA</em>
                </h1>

                <div className="hero-actions">
                  {/* <a
                    className="button button-orange"
                    href="#/events"
                    onClick={(e) => {
                      e.preventDefault();
                      navigate("/events");
                    }}
                  >
                    Explore events <span>↗</span>
                  </a> */}
                </div>
              </div>
              <div className="hero-structure" aria-hidden="true">
                <div className="building building-back"></div>
                <div className="building building-front">
                  <i></i>
                  <i></i>
                  <i></i>
                  <i></i>
                  <i></i>
                  <i></i>
                </div>
                <div className="bridge-line"></div>
                <span className="measure measure-top">
                  ELEVATION 01 — 12.40 M
                </span>
                <span className="measure measure-side">SECTION A—A</span>
              </div>
            </section>

            <section className="intro-strip">
              <div className="container intro-inner">
                <span className="mono-label"></span>
                <p>
                  We build more than structures.
                  <br />
                  <strong>We build the people who shape them.</strong>
                </p>
                <span className="intro-arrow">↓</span>
              </div>
            </section>

            <EventSchedule settings={siteSettings} />

            <RegistrationTimer settings={siteSettings} onNavigate={navigate} />

            <section className="section gallery-section" id="gallery">
              <div className="container">
                <div className="section-heading gallery-heading">
                  <div>
                    <p className="eyebrow dark">
                      <span className="eyebrow-line"></span> 01 / EVENT PREVIEW
                    </p>
                    <h2 >EVENT <em>HIGHTLITES</em></h2>
                  </div>
                  <p className="section-note">
                    A look at the places, projects
                    <br />
                    and people that make CESA.
                  </p>
                </div>
              </div>
              <div className="gallery-window">
                <div className="gallery-track">
                  {[...galleryImages, ...galleryImages].map(
                    ([image, label], index) => (
                      <figure key={`${label}-${index}`}>
                        <img src={image} alt={label} />
                      </figure>
                    ),
                  )}
                </div>
              </div>
            </section>

            <section className="section about-section" id="about">
              <div className="container about-layout">
                <div className="about-marker">
                  <span>CESA</span>
                  <span>2026</span>
                </div>
                <div className="about-copy">
                  <p className="eyebrow dark">
                    <span className="eyebrow-line"></span> 02 / ABOUT CESA
                  </p>
                  <h2>
                    Engineering is
                    <br />
                    <em>a team sport.</em>
                  </h2>
                  <p className="large-copy">
                    CESA brings civil engineering students together through
                    technical competitions, workshops, site visits, seminars,
                    model making, design competitions and the kind of teamwork
                    that lasts beyond graduation.
                  </p>
                  <div className="feature-list">
                    <div>
                      <span>01</span>
                      <strong>Innovation</strong>
                      <p>New ideas deserve a place to take shape.</p>
                    </div>
                    <div>
                      <span>02</span>
                      <strong>Engineering</strong>
                      <p>Connect classroom knowledge with the world.</p>
                    </div>
                    <div>
                      <span>03</span>
                      <strong>Community</strong>
                      <p>Build collaboration and leadership together.</p>
                    </div>
                  </div>
                </div>
                <div className="about-sketch">
                  <div className="sketch-building">
                    <i></i>
                    <i></i>
                    <i></i>
                    <i></i>
                  </div>
                  <span>
                    BUILT FOR
                    <br />
                    WHAT&apos;S NEXT
                  </span>
                </div>
              </div>
            </section>

            <section
              className="section committee-section imgbg"
              id="committee"
            >
              <div className="container">
                <div className="section-heading">
                  <div>
                    <p className="eyebrow dark">
                      <span className="eyebrow-line"></span> 03 / THE COMMITTEE
                    </p>
                    <h2>CESA <em>Committee</em></h2>
                  </div>
                </div>
                <div className="committee-grid">
                  {committee.map((member) => (
                    <article className="member-card" key={member.name}>
                      <div>
                        <h3>{member.name}</h3>
                        <p>{member.role}</p>
                      </div>
                    </article>
                  ))}
                </div>
                <div className="guided-by">
                  <span>Guided By:</span>
                  <p>Dr. C. B. Nayak</p>
                  <p>Ms. J. C. Bhong</p>
                </div>
              </div>
            </section>

            <section className="cta-section">
              <div className="cta-grid"></div>
              <div className="container cta-inner">
                <p className="eyebrow">
                  <span className="eyebrow-line"></span> YOUR NEXT MOVE
                </p>
                <h2>
                  Ready to build
                  <br />
                  <em>something great?</em>
                </h2>
                <p>
                  Join CESA events and experience civil engineering beyond the
                  classroom.
                </p>
                <a
                  className="button button-orange"
                  href="#/events"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate("/events");
                  }}
                >
                  Register for Events <span>↗</span>
                </a>
              </div>
              <span className="cta-stamp">
                BUILD
                <br />
                DESIGN
                <br />
                INNOVATE
              </span>
            </section>
          </>
        )}
      </main>

      <footer className="footer">
        <div className="container footer-grid">
          <div>
            <a
              className="brand footer-brand"
              href="#/"
              onClick={(e) => {
                e.preventDefault();
                navigate("/");
              }}
            >
              <span>
                <div className="logo">
                  <img src={Logo} alt="CESA Logo" />
                  <span>CESA</span>
                </div>

                <small>
                  Civil Engineering
                  <br />
                  Student Association
                </small>
              </span>
            </a>
            <p className="footer-tagline">
              The student association for
              <br />
              builders of what comes next.
            </p>
          </div>
          <div>
            <p className="footer-label">Explore</p>
            <a
              href="#/events"
              onClick={(e) => {
                e.preventDefault();
                navigate("/events");
              }}
            >
              Events
            </a>
            <a
              href="#gallery"
              onClick={(e) => {
                e.preventDefault();
                navigateToSection("gallery");
              }}
            >
              Gallery
            </a>
            <a
              href="#committee"
              onClick={(e) => {
                e.preventDefault();
                navigateToSection("committee");
              }}
            >
              Committee
            </a>
            <a
              href="#about"
              onClick={(e) => {
                e.preventDefault();
                navigateToSection("about");
              }}
            >
              About CESA
            </a>
            <a
              href="#/admin"
              onClick={(e) => {
                e.preventDefault();
                navigate("/admin");
              }}
            >
              Admin Panel
            </a>
            <a
              href="#/coordinator"
              onClick={(e) => {
                e.preventDefault();
                navigate("/coordinator");
              }}
            >
              Coordinator Login
            </a>
          </div>
          <div>
            <p className="footer-label">Find us</p>
            <p>
              Vidya Pratishthan&apos;s Kamalnayan Bajaj Institute of Engineering
              and Technology, Baramati,
              <br />
              Civil Engineering Department
            </p>
          </div>
          <div>
            <p className="footer-label">Follow the build</p>
            <div className="socials">
              <a href="#/" aria-label="Instagram">
                ig
              </a>
              <a href="#/" aria-label="LinkedIn">
                in
              </a>
              <a href="#/" aria-label="Facebook">
                fb
              </a>
            </div>
          </div>
        </div>
        <div className="container footer-bottom">
          <span>© 2026 CESA — Civil Engineering Student Association</span>
          <span>BUILD · DESIGN · INNOVATE</span>
        </div>
      </footer>
    </div>
  );
}

export default App;
