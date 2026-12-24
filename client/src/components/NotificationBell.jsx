import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAutoAnimate } from "@formkit/auto-animate/react";
import { Bell, Check, Loader2 } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { api, errMsg } from "../api";

function formatRelative(iso) {
  if (!iso) return "";
  const ms = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(ms) || ms < 0) return "";
  const mins = Math.floor(ms / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const wrapRef = useRef(null);
  const triggerRef = useRef(null);
  const { user } = useAuth();
  const navigate = useNavigate();
  const [listRef, enableAnimations] = useAutoAnimate({ duration: 160 });

  useEffect(() => {
    enableAnimations(!user?.accessibility?.reducedMotion);
  }, [enableAnimations, user?.accessibility?.reducedMotion]);

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const { data } = await api.get("/api/notifications?limit=12");
      setItems(data.items || []);
      setUnread(data.unreadCount || 0);
    } catch (e) {
      setError(errMsg(e, "Could not load notifications."));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const onKey = (e) => {
      if (e.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const markAllRead = async () => {
    try {
      await api.post("/api/notifications/read-all");
      setItems((prev) => prev.map((n) => ({ ...n, read: true })));
      setUnread(0);
    } catch { /* ignore transient */ }
  };

  const markOne = async (id) => {
    try {
      await api.post(`/api/notifications/${id}/read`);
      setItems((prev) => prev.map((n) => (n._id === id ? { ...n, read: true } : n)));
      setUnread((u) => Math.max(0, u - 1));
    } catch { /* ignore transient */ }
  };

  return (
    <div ref={wrapRef} style={{ position: "relative" }}>
      <button
        ref={triggerRef}
        type="button"
        className="icon-btn"
        style={{ position: "relative" }}
        aria-label={`Notifications (${unread} unread)`}
        aria-expanded={open}
        aria-controls="notif-popover"
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) load();
        }}
        title="Notifications"
      >
        <Bell size={16} />
        {unread > 0 && <span className="notif-dot">{unread > 9 ? "9+" : unread}</span>}
      </button>

      {open && (
        <div id="notif-popover" className="notif-panel" role="region" aria-label="Notification centre">
          <div className="notif-head">
            <strong style={{ fontSize: 13.5 }}>Notifications</strong>
            {unread > 0 && (
              <button type="button" className="btn ghost sm" onClick={markAllRead}>
                <Check size={12} /> Mark all read
              </button>
            )}
          </div>

          {loading && items.length === 0 ? (
            <div className="notif-empty" style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}>
              <Loader2 size={14} className="spin" /> Loading…
            </div>
          ) : error ? (
            <div className="notif-empty" style={{ color: "var(--red)" }}>{error}</div>
          ) : items.length === 0 ? (
            <div className="notif-empty">You&apos;re all caught up.</div>
          ) : (
            <div ref={listRef} className="notif-list">
              {items.map((n) => (
                <button
                  key={n._id}
                  type="button"
                  className={`notif-item ${n.read ? "" : "unread"}`}
                  onClick={() => {
                    if (!n.read) markOne(n._id);
                    if (n.link) {
                      setOpen(false);
                      navigate(n.link);
                    }
                  }}
                >
                  {!n.read && <span className="notif-unread-dot" aria-hidden="true" />}
                  <div style={{ minWidth: 0, flex: 1, display: "grid", gap: 2 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
                      <span style={{ fontSize: 12.5, fontWeight: n.read ? 500 : 700, overflowWrap: "anywhere" }}>{n.title}</span>
                      {n.createdAt && (
                        <small className="muted" style={{ fontSize: 10.5, flex: "none" }}>{formatRelative(n.createdAt)}</small>
                      )}
                    </div>
                    {n.body && <div className="muted" style={{ fontSize: 11.5, lineHeight: 1.45, overflowWrap: "anywhere" }}>{n.body}</div>}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
