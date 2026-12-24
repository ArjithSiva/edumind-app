import { useState, useEffect, useRef } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { m, AnimatePresence } from "motion/react";
import {
  BookOpen, Sun, Moon, LogOut, Search, ChevronDown,
} from "lucide-react";
import { NAV_ITEMS, ALL_NAV_META, OPS_ITEM } from "../config/navConfig";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import { PwaPrompts } from "./PwaPrompts";
import { PullToRefresh } from "./PullToRefresh";
import { FeatureTour } from "./FeatureTour";
import ErrorBoundary from "./ErrorBoundary";
import { CommandPalette } from "./CommandPalette";
import { NotificationBell } from "./NotificationBell";
import { BranchedNavGroup } from "./BranchedNavGroup";

function NavItem({ item, onNavigate }) {
  const Icon = item.icon;
  const location = useLocation();
  const hasTabs = item.tabs?.length > 1;
  const isHubActive = hasTabs && (item.end ? location.pathname === item.to : location.pathname.startsWith(item.to));
  const [expanded, setExpanded] = useState(isHubActive);
  const currentTab = new URLSearchParams(location.search).get("tab") || item.defaultTab;

  useEffect(() => {
    if (isHubActive) setExpanded(true);
  }, [isHubActive]);

  if (!hasTabs) {
    return (
      <NavLink
        to={item.to}
        end={item.end}
        data-tour-group={item.id || item.to}
        onClick={onNavigate}
        className={({ isActive }) => `nav-item ${isActive ? "active" : ""}`}
      >
        {({ isActive }) => (
          <>
            {isActive && (
              <m.span
                className="pill"
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              />
            )}
            <Icon size={18} />
            <span>{item.label}</span>
          </>
        )}
      </NavLink>
    );
  }

  return (
    <div className="nav-hub-group" data-tour-group={item.id || item.to}>
      <div className="nav-hub-row">
        <NavLink
          to={item.to}
          end={item.end}
          onClick={onNavigate}
          className={({ isActive }) => `nav-item ${isActive ? "active" : ""}`}
          style={{ flex: 1 }}
        >
          {({ isActive }) => (
            <>
              {isActive && (
                <m.span
                  className="pill"
                  initial={{ opacity: 0, scale: 0.96 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                />
              )}
              <Icon size={18} />
              <span>{item.label}</span>
            </>
          )}
        </NavLink>
        <button
          type="button"
          className={`nav-chevron ${expanded ? "open" : ""}`}
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          aria-label={`${expanded ? "Collapse" : "Expand"} ${item.label} sub-pages`}
        >
          <ChevronDown size={14} />
        </button>
      </div>
      <AnimatePresence initial={false}>
        {expanded && (
          <m.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            style={{ overflow: "hidden" }}
          >
            <BranchedNavGroup
              item={item}
              isHubActive={isHubActive}
              currentTab={currentTab}
              onNavigate={onNavigate}
            />
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function Layout() {
  const { user, logout } = useAuth();
  const { isDark, toggle } = useTheme();
  const [tourReplay, setTourReplay] = useState(false);
  const [navScrolling, setNavScrolling] = useState(false);
  const navScrollTimerRef = useRef(null);
  const location = useLocation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [offline, setOffline] = useState(() => typeof navigator !== "undefined" && navigator.onLine === false);

  useEffect(() => {
    const onOff = () => setOffline(true);
    const onOn = () => setOffline(false);
    window.addEventListener("offline", onOff);
    window.addEventListener("online", onOn);
    return () => {
      window.removeEventListener("offline", onOff);
      window.removeEventListener("online", onOn);
    };
  }, []);
  // "Replay tour" lives on the Me page.
  useEffect(() => {
    const replay = () => setTourReplay(true);
    window.addEventListener("edumind:replay-tour", replay);
    return () => window.removeEventListener("edumind:replay-tour", replay);
  }, []);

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

  // Close the drawer whenever the route changes.
  useEffect(() => { setOpen(false); }, [location.pathname]);

  // Hide the bottom tab bar while the on-screen keyboard is open.
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const onResize = () => setKeyboardOpen(vv.height < window.innerHeight * 0.78);
    vv.addEventListener("resize", onResize);
    return () => vv.removeEventListener("resize", onResize);
  }, []);

  const onSidebarNavScroll = () => {
    setNavScrolling(true);
    clearTimeout(navScrollTimerRef.current);
    navScrollTimerRef.current = setTimeout(() => setNavScrolling(false), 900);
  };
  useEffect(() => () => clearTimeout(navScrollTimerRef.current), []);

  const page =
    ALL_NAV_META.find((n) => (n.end ? n.to === location.pathname : location.pathname.startsWith(n.to))) || NAV_ITEMS[0];

  const initials = (user?.name || "S")
    .split(" ")
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <div className="app">
      <AnimatePresence>
        {open && (
          <m.div
            className="scrim"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setOpen(false)}
          />
        )}
      </AnimatePresence>

      <aside id="app-sidebar" className={`sidebar ${open ? "open" : ""}`}>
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

        <nav
          className={`sidebar-nav ${navScrolling ? "is-scrolling" : ""}`}
          aria-label="Main navigation"
          onScroll={onSidebarNavScroll}
        >
          <div className="nav-group">
            {NAV_ITEMS.map((item) => (
              <NavItem key={item.to} item={item} />
            ))}
          </div>
          {user?.isAdmin && (
            <div className="nav-group">
              <div className="nav-label">Admin</div>
              <NavItem item={OPS_ITEM} />
            </div>
          )}
        </nav>

        <div className="sidebar-account">
          <div className="sidebar-account-row">
            <Link
              to="/settings"
              className="sidebar-profile-link"
              aria-label="Open Profile & Settings"
              title="Profile & Settings"
            >
              <span className="avatar sidebar-avatar" style={user?.avatarColor ? { background: user.avatarColor } : undefined}>
                {user?.avatarUrl ? <img src={user.avatarUrl} alt="" /> : initials}
              </span>
              <span className="sidebar-account-meta">
                <b>{user?.name || "Student"}</b>
                <small>
                  {user?.streak ? `${user.streak}d streak · Settings` : "View profile & settings"}
                </small>
              </span>
            </Link>
            <button
              type="button"
              className="sidebar-icon-btn sidebar-logout-btn"
              onClick={async () => {
                await logout();
                navigate("/login", { replace: true });
              }}
              title="Sign out"
              aria-label="Sign out"
            >
              <LogOut size={15} />
            </button>
          </div>
        </div>
      </aside>

      <div className="main">
        <PullToRefresh />
        <PwaPrompts />
        <header className="topbar">
          <div style={{ minWidth: 0 }}>
            <h1>{page.title}</h1>
            <p>{page.sub}</p>
          </div>

          <div className="spacer" />

          <button
            type="button"
            className="icon-btn"
            data-tour="command-palette"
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
              <m.span
                key={isDark ? "moon" : "sun"}
                initial={{ opacity: 0, rotate: -80, scale: 0.6 }}
                animate={{ opacity: 1, rotate: 0, scale: 1 }}
                exit={{ opacity: 0, rotate: 80, scale: 0.6 }}
                transition={{ duration: 0.22 }}
                style={{ display: "grid", placeItems: "center" }}
              >
                {isDark ? <Sun size={16} /> : <Moon size={16} />}
              </m.span>
            </AnimatePresence>
          </button>

        </header>

        {offline && (
          <div
            role="status"
            className="no-print"
            style={{
              margin: "0 auto 10px",
              width: "fit-content",
              padding: "5px 12px",
              borderRadius: 999,
              background: "var(--navy)",
              color: "#ffffff",
              fontSize: 12,
              fontWeight: 600,
              border: "1px solid var(--brand)",
            }}
          >
            Offline mode — viewing cached study data
          </div>
        )}
        <AnimatePresence mode="wait">
          <ErrorBoundary key={location.pathname}>
            <Outlet />
          </ErrorBoundary>
        </AnimatePresence>
      </div>

      <CommandPalette open={cmdOpen} onClose={() => setCmdOpen(false)} />
      <FeatureTour user={user} forceOpen={tourReplay} onClose={() => setTourReplay(false)} />

      {!keyboardOpen && (
        <nav className="tab-bar" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => {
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
                      <m.span
                        className="tab-pill"
                        initial={{ opacity: 0, scale: 0.94 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                      />
                    )}
                    <Icon size={18} />
                    <span>{item.label}</span>
                  </>
                )}
              </NavLink>
            );
          })}
        </nav>
      )}
    </div>
  );
}
