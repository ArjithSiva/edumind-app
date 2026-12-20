import { useState, useEffect, useRef, useCallback } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { motion, AnimatePresence, MotionConfig } from "framer-motion";
import {
  Home, BookOpen, HelpCircle, CalendarDays, BarChart3, Compass,
  FileText, MessagesSquare, Settings, Sun, Moon, LogOut, Menu, X, Flame,
  MoreHorizontal, ArrowLeft, Brain, Users, ClipboardCheck, FileUp, MessagesSquare as GroupIcon,
  Layers, FileBarChart, GraduationCap, Activity, Search,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import { PwaPrompts } from "./PwaPrompts";
import ErrorBoundary from "./ErrorBoundary";
import { CommandPalette } from "./CommandPalette";
import { NotificationBell } from "./NotificationBell";

export const NAV = [
  { to: "/", label: "Home", icon: Home, title: "Home", sub: "Your learning at a glance", end: true },
  { to: "/tutor", label: "AI Tutor", icon: BookOpen, title: "AI Tutor", sub: "Concepts explained at your level" },
  { to: "/quiz", label: "Quiz Generator", icon: HelpCircle, title: "Quiz Generator", sub: "Practice questions, graded instantly" },
  { to: "/planner", label: "Study Planner", icon: CalendarDays, title: "Study Planner", sub: "A plan built from how you actually perform" },
  { to: "/progress", label: "Progress", icon: BarChart3, title: "Progress Dashboard", sub: "What's improving and what isn't" },
];

export const NAV_MORE = [
  { to: "/learning", label: "My Learning", icon: Brain, title: "My Learning", sub: "Behaviour analyzer & exam readiness score" },
  { to: "/flashcards", label: "Flashcards", icon: Layers, title: "Flashcards", sub: "Spaced-repetition review deck (SM-2)" },
  { to: "/report", label: "Weekly Report", icon: FileBarChart, title: "Weekly Report", sub: "7-day summary & printable study report" },
  { to: "/friends", label: "Friends & Rewards", icon: Users, title: "Friends & Rewards", sub: "Duo streaks, weekly leaderboard, badges & XP" },
  { to: "/mock", label: "Mock Arena", icon: ClipboardCheck, title: "Mock Interview & Exam", sub: "Timed aptitude, technical & HR mock sessions" },
  { to: "/notes", label: "Smart Notes", icon: FileUp, title: "Smart Notes Generator", sub: "PDFs, scans & pasted notes → summaries, flashcards & questions" },
  { to: "/groups", label: "Study Groups", icon: GroupIcon, title: "Study Groups & Matching", sub: "Invite-code groups, async board & partner matching" },
  { to: "/classroom", label: "Classroom", icon: GraduationCap, title: "Classroom", sub: "Teacher & student classrooms by invite code" },
  { to: "/career", label: "Career Guidance", icon: Compass, title: "Career Guidance", sub: "Roles matched to your measured strengths" },
  { to: "/assignments", label: "Assignments", icon: FileText, title: "Assignment Generator", sub: "Briefs, tasks and marking schemes" },
  { to: "/doubts", label: "Doubt Forum", icon: MessagesSquare, title: "Doubt Forum", sub: "Ask the community, get an AI answer instantly" },
  { to: "/settings", label: "Settings", icon: Settings, title: "Settings", sub: "Your learning profile and preferences" },
];

const NAV_GROUPS = [
  {
    label: "Core",
    items: NAV,
  },
  {
    label: "Practice & AI",
    items: NAV_MORE.filter((i) => ["/learning", "/flashcards", "/mock", "/notes", "/career", "/assignments", "/report"].includes(i.to)),
  },
  {
    label: "Social & Class",
    items: NAV_MORE.filter((i) => ["/friends", "/groups", "/classroom", "/doubts"].includes(i.to)),
  },
  {
    label: "Account",
    items: NAV_MORE.filter((i) => ["/settings"].includes(i.to)),
  },
];

const OPS_ITEM = { to: "/ops", label: "Owner Ops", icon: Activity, title: "Owner Ops", sub: "Provider health, latency & feature flags" };
const ALL = [...NAV, ...NAV_MORE, OPS_ITEM];

function NavItem({ item, onNavigate }) {
  const Icon = item.icon;
  return (
    <NavLink
      to={item.to}
      end={item.end}
      onClick={onNavigate}
      className={({ isActive }) => `nav-item ${isActive ? "active" : ""}`}
    >
      {({ isActive }) => (
        <>
          {isActive && (
            <motion.span
              layoutId="nav-pill"
              className="pill"
              transition={{ type: "spring", stiffness: 420, damping: 34 }}
            />
          )}
          <Icon size={16} />
          <span>{item.label}</span>
        </>
      )}
    </NavLink>
  );
}

function StreakCard({ streak }) {
  const tier =
    streak >= 30 ? "A month of consistency — outstanding." :
    streak >= 14 ? "Two weeks strong. This is becoming a habit." :
    streak >= 7 ? "A full week — keep the momentum going." :
    streak >= 3 ? "Building momentum — don't break it now." :
    streak >= 1 ? "Nice start. Come back tomorrow to grow it." :
    "Open a quiz or your tutor today to start one.";
  return (
    <div className="streak-card" title="Consecutive days you've been active in EduMind">
      <div className="streak-card-top">
        <span className="streak-flame"><Flame size={17} /></span>
        <div className="streak-num">
          <b>{streak}</b>
          <small>day streak</small>
        </div>
      </div>
      <p>{tier}</p>
    </div>
  );
}

export default function Layout() {
  const { user, logout } = useAuth();
  const { isDark, toggle } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const moreTriggerRef = useRef(null);
  const moreSheetRef = useRef(null);
  const moreCloseBtnRef = useRef(null);
  const pushedMoreHistoryRef = useRef(false);
  const navigatedFromMoreRef = useRef(false);
  const wasMoreOpenRef = useRef(false);
  const bgRefs = { sidebar: useRef(null), main: useRef(null), tabBar: useRef(null) };

  // Global Ctrl/Cmd + K shortcut for Command Palette (7.9)
  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Apply user accessibility modes to <html> (7.16)
  useEffect(() => {
    const root = document.documentElement;
    const a = user?.accessibility || {};
    root.dataset.dyslexia = a.dyslexiaFont ? "true" : "false";
    root.dataset.textSize = a.textSize || "md";
    root.dataset.highContrast = a.highContrast ? "true" : "false";
    root.dataset.reducedMotion = a.reducedMotion ? "true" : "false";
  }, [user?.accessibility]);

  // Close mobile drawer on Escape (8.2)
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  // Close the drawer and More sheet whenever the route changes.
  useEffect(() => {
    setOpen(false);
    if (moreOpen) {
      pushedMoreHistoryRef.current = false;
      navigatedFromMoreRef.current = true;
      setMoreOpen(false);
    }
  }, [location.pathname]);

  // Hide the bottom tab bar while the on-screen keyboard is open.
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const onResize = () => setKeyboardOpen(vv.height < window.innerHeight * 0.78);
    vv.addEventListener("resize", onResize);
    return () => vv.removeEventListener("resize", onResize);
  }, []);

  const closeMore = useCallback(() => {
    setMoreOpen(false);
    if (pushedMoreHistoryRef.current && window.history.state?.moreSheet) {
      pushedMoreHistoryRef.current = false;
      window.history.back();
    }
  }, []);

  const openMore = useCallback(() => {
    navigatedFromMoreRef.current = false;
    if (!pushedMoreHistoryRef.current) {
      window.history.pushState({ moreSheet: true }, "");
      pushedMoreHistoryRef.current = true;
    }
    setMoreOpen(true);
  }, []);

  // Close More sheet on Escape or browser/Android back gesture (8A.11),
  // trap focus inside the sheet, mark background inert, and restore focus.
  useEffect(() => {
    const bgEls = [bgRefs.sidebar.current, bgRefs.main.current, bgRefs.tabBar.current].filter(Boolean);
    if (!moreOpen) {
      for (const el of bgEls) el.inert = false;
      if (wasMoreOpenRef.current && !navigatedFromMoreRef.current) {
        moreTriggerRef.current?.focus();
      }
      wasMoreOpenRef.current = false;
      navigatedFromMoreRef.current = false;
      return;
    }

    wasMoreOpenRef.current = true;
    for (const el of bgEls) el.inert = true;
    const raf = requestAnimationFrame(() => moreCloseBtnRef.current?.focus());

    const onKey = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeMore();
        return;
      }
      if (e.key === "Tab" && moreSheetRef.current) {
        const focusables = moreSheetRef.current.querySelectorAll(
          'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (!focusables.length) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    const onPop = () => {
      pushedMoreHistoryRef.current = false;
      setMoreOpen(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("popstate", onPop);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("popstate", onPop);
      for (const el of bgEls) el.inert = false;
    };
  }, [moreOpen, closeMore]);

  const isStandalone =
    typeof window !== "undefined" &&
    (window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true);
  const isMoreActive = NAV_MORE.some((n) => location.pathname.startsWith(n.to));

  const page =
    ALL.find((n) => (n.end ? n.to === location.pathname : location.pathname.startsWith(n.to))) || NAV[0];

  const initials = (user?.name || "S")
    .split(" ")
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <MotionConfig reducedMotion={user?.accessibility?.reducedMotion ? "always" : "user"}>
    <div className="app">
      <AnimatePresence>
        {open && (
          <motion.div
            className="scrim"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setOpen(false)}
          />
        )}
      </AnimatePresence>

      <aside ref={bgRefs.sidebar} id="app-sidebar" className={`sidebar ${open ? "open" : ""}`}>
        <div className="sidebar-top">
          <div className="brand">
            <span className="mark">
              <BookOpen size={16} />
            </span>
            <span>
              EduMind <em>AI</em>
            </span>
          </div>
        </div>

        <nav className="sidebar-nav" aria-label="Main navigation">
          {NAV_GROUPS.map((group) => (
            <div key={group.label} className="nav-group">
              <div className="nav-label">{group.label}</div>
              {group.items.map((item) => (
                <NavItem key={item.to} item={item} />
              ))}
            </div>
          ))}
          {user?.isAdmin && (
            <div className="nav-group">
              <div className="nav-label">Admin</div>
              <NavItem item={OPS_ITEM} />
            </div>
          )}
        </nav>

        <div className="sidebar-account">
          <div className="sidebar-account-row">
            <span className="avatar" style={user?.avatarColor ? { background: user.avatarColor } : undefined}>
              {user?.avatarUrl ? <img src={user.avatarUrl} alt="" /> : initials}
            </span>
            <span className="sidebar-account-meta">
              <b>{user?.name || "Student"}</b>
              <small>{user?.username ? `@${user.username}` : (user?.email || user?.department || "Student")}</small>
            </span>
            <span className="sidebar-streak-pill" title="Current active streak">
              <Flame size={12} /> {user?.streak || 0}d
            </span>
          </div>
          <div className="sidebar-account-actions">
            <NavLink
              to="/settings"
              className="sidebar-icon-btn"
              title="Settings"
              aria-label="Settings"
            >
              <Settings size={14} />
            </NavLink>
            <button
              type="button"
              className="sidebar-icon-btn"
              onClick={toggle}
              title={isDark ? "Switch to light mode" : "Switch to dark mode"}
              aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
            >
              {isDark ? <Sun size={14} /> : <Moon size={14} />}
            </button>
            <div style={{ flex: 1 }} />
            <button
              type="button"
              className="sidebar-icon-btn"
              onClick={async () => {
                await logout();
                navigate("/login", { replace: true });
              }}
              title="Sign out"
              aria-label="Sign out"
            >
              <LogOut size={14} />
            </button>
          </div>
        </div>
      </aside>

      <div ref={bgRefs.main} className="main">
        <PwaPrompts />
        <header className="topbar">
          {isStandalone && location.pathname !== "/" ? (
            <button
              className="icon-btn"
              onClick={() => navigate(-1)}
              aria-label="Go back"
              title="Back"
            >
              <ArrowLeft size={16} />
            </button>
          ) : (
            <button
              className="icon-btn mobile-only"
              onClick={() => setOpen((o) => !o)}
              aria-expanded={open}
              aria-controls="app-sidebar"
              aria-label={open ? "Close menu" : "Open menu"}
            >
              {open ? <X size={16} /> : <Menu size={16} />}
            </button>
          )}

          <div style={{ minWidth: 0 }}>
            <h1>{page.title}</h1>
            <p>{page.sub}</p>
          </div>

          <div className="spacer" />

          <button
            type="button"
            className="icon-btn"
            onClick={() => setCmdOpen(true)}
            title="Command palette (Ctrl+K)"
            aria-label="Open command palette"
          >
            <Search size={16} />
          </button>

          <NotificationBell />

          <button
            className="icon-btn"
            onClick={toggle}
            title={isDark ? "Switch to light mode" : "Switch to dark mode"}
            aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={isDark ? "moon" : "sun"}
                initial={{ opacity: 0, rotate: -80, scale: 0.6 }}
                animate={{ opacity: 1, rotate: 0, scale: 1 }}
                exit={{ opacity: 0, rotate: 80, scale: 0.6 }}
                transition={{ duration: 0.22 }}
                style={{ display: "grid", placeItems: "center" }}
              >
                {isDark ? <Sun size={16} /> : <Moon size={16} />}
              </motion.span>
            </AnimatePresence>
          </button>
        </header>

        <AnimatePresence mode="wait">
          <ErrorBoundary key={location.pathname}>
            <Outlet />
          </ErrorBoundary>
        </AnimatePresence>
      </div>

      <CommandPalette open={cmdOpen} onClose={() => setCmdOpen(false)} />

      {!keyboardOpen && (
        <nav ref={bgRefs.tabBar} className="tab-bar" aria-label="Primary navigation">
          {NAV.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) => `tab-item ${isActive ? "active" : ""}`}
              >
                {({ isActive }) => (
                  <>
                    {isActive && (
                      <motion.span
                        layoutId="tab-pill"
                        className="tab-pill"
                        transition={{ type: "spring", stiffness: 420, damping: 34 }}
                      />
                    )}
                    <Icon size={18} />
                    <span>{item.label.replace("AI ", "").replace(" Generator", "").replace("Study ", "")}</span>
                  </>
                )}
              </NavLink>
            );
          })}
          <button
            ref={moreTriggerRef}
            type="button"
            className={`tab-item ${isMoreActive || moreOpen ? "active" : ""}`}
            onClick={moreOpen ? closeMore : openMore}
            aria-expanded={moreOpen}
            aria-controls="more-sheet-dialog"
          >
            {isMoreActive && !moreOpen && (
              <motion.span
                layoutId="tab-pill"
                className="tab-pill"
                transition={{ type: "spring", stiffness: 420, damping: 34 }}
              />
            )}
            <MoreHorizontal size={18} />
            <span>More</span>
          </button>
        </nav>
      )}

      <AnimatePresence>
        {moreOpen && (
          <>
            <motion.div
              className="scrim"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={closeMore}
            />
            <motion.div
              ref={moreSheetRef}
              id="more-sheet-dialog"
              className="more-sheet"
              role="dialog"
              aria-modal="true"
              aria-label="More navigation"
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", stiffness: 360, damping: 34 }}
            >
              <div className="more-sheet-head">
                <b>More</b>
                <button ref={moreCloseBtnRef} type="button" className="icon-btn" onClick={closeMore} aria-label="Close">
                  <X size={16} />
                </button>
              </div>
              <StreakCard streak={user?.streak || 0} />
              <div className="more-sheet-links">
                {NAV_MORE.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      onClick={() => {
                        pushedMoreHistoryRef.current = false;
                        navigatedFromMoreRef.current = true;
                        setMoreOpen(false);
                      }}
                      className={({ isActive }) => `more-link ${isActive ? "active" : ""}`}
                    >
                      <Icon size={17} />
                      <span>{item.label}</span>
                    </NavLink>
                  );
                })}
                <button
                  type="button"
                  className="more-link danger"
                  onClick={async () => {
                    setMoreOpen(false);
                    await logout();
                    navigate("/login", { replace: true });
                  }}
                >
                  <LogOut size={17} />
                  <span>Sign out</span>
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
    </MotionConfig>
  );
}
