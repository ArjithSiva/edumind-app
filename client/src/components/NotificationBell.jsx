import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAutoAnimate } from "@formkit/auto-animate/react";
import { Bell, BellRing, Check, Loader2, Trash2, X } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { api, errMsg } from "../api";
import { safeLocal } from "../lib/safeStorage";
import {
  isPushSupported,
  getCurrentPushSubscription,
  subscribeDevicePush,
} from "../lib/webPush";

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

const LEGACY_LINK_MAP = {
  "/doubts": "/tutor?tab=chat",
  "/classroom": "/me?tab=insights",
  "/career": "/me?tab=career",
  "/groups": "/me?tab=groups",
  "/friends": "/me?tab=friends",
  "/planner": "/?tab=planner",
  "/assignments": "/?tab=assignments",
};

function normalizeNotifLink(raw) {
  if (!raw || typeof raw !== "string") return "";
  const trimmed = raw.trim();
  if (!trimmed || /^https?:/i.test(trimmed) || trimmed.startsWith("//")) return "";
  const withSlash = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  const [pathOnly, search = ""] = withSlash.split("?");
  const normalizedPath = pathOnly.replace(/\/+$/, "") || "/";
  if (LEGACY_LINK_MAP[normalizedPath]) return LEGACY_LINK_MAP[normalizedPath];
  if (normalizedPath.startsWith("/groups/")) return "/me?tab=groups";
  if (normalizedPath.startsWith("/friends/")) return "/me?tab=friends";
  return search ? `${normalizedPath}?${search}` : normalizedPath;
}

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [pushPrompt, setPushPrompt] = useState(null); // { publicKey } | null
  const [pushBusy, setPushBusy] = useState(false);
  const wrapRef = useRef(null);
  const triggerRef = useRef(null);
  const { user } = useAuth();
  const isDemo = Boolean(user?.isDemo);
  const navigate = useNavigate();
  const [listRef, enableAnimations] = useAutoAnimate({ duration: 160 });

  useEffect(() => {
    enableAnimations(!user?.accessibility?.reducedMotion);
  }, [enableAnimations, user?.accessibility?.reducedMotion]);

  const load = async () => {
    setLoading(true);
    setError("");
    setActionError("");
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
    const id = setInterval(() => {
      if (document.visibilityState === "visible") load();
    }, 60000);
    const onFocus = () => load();
    const onVisibility = () => {
      if (document.visibilityState === "visible") load();
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      clearInterval(id);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  useEffect(() => {
    if (!open || isDemo) return;
    if (!isPushSupported()) return;
    if (window.Notification?.permission !== "default") return;
    if (safeLocal.get("edumind-push-prompt-dismissed") === "1") return;
    let cancelled = false;
    (async () => {
      try {
        const [{ data: cfg }, sub] = await Promise.all([
          api.get("/api/notifications/push/config"),
          getCurrentPushSubscription(),
        ]);
        if (!cancelled && cfg?.configured && cfg.publicKey && !sub) {
          setPushPrompt({ publicKey: cfg.publicKey });
        } else if (!cancelled) {
          setPushPrompt(null);
        }
      } catch {
        if (!cancelled) setPushPrompt(null);
      }
    })();
    return () => { cancelled = true; };
  }, [open, isDemo]);

  const handleEnablePush = async () => {
    if (!pushPrompt?.publicKey || pushBusy) return;
    setPushBusy(true);
    setActionError("");
    try {
      await subscribeDevicePush(pushPrompt.publicKey);
      setPushPrompt(null);
    } catch (err) {
      setActionError(errMsg(err, "Could not enable device notifications."));
      if (window.Notification?.permission === "denied") {
        setPushPrompt(null);
      }
    } finally {
      setPushBusy(false);
    }
  };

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
    setActionError("");
    try {
      await api.post("/api/notifications/read-all");
      setItems((prev) => prev.map((n) => ({ ...n, read: true })));
      setUnread(0);
    } catch { /* ignore transient */ }
  };

  const markOne = async (id) => {
    if (!id) return;
    try {
      await api.post(`/api/notifications/${id}/read`);
      setItems((prev) => prev.map((n) => ((n._id || n.id) === id ? { ...n, read: true } : n)));
      setUnread((u) => Math.max(0, u - 1));
    } catch { /* ignore transient */ }
  };

  const handleClearAll = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (isDemo) return;
    setActionError("");
    try {
      await api.delete("/api/notifications");
      setItems([]);
      setUnread(0);
    } catch (err) {
      setActionError(errMsg(err, "Could not clear notifications."));
    }
  };

  const handleDelete = async (e, notif) => {
    e.preventDefault();
    e.stopPropagation();
    if (isDemo) return;
    const id = notif._id || notif.id;
    if (!id) {
      setActionError("Could not delete notification: missing ID.");
      return;
    }
    setActionError("");
    try {
      await api.delete(`/api/notifications/${id}`);
      setItems((prev) => prev.filter((n) => (n._id || n.id) !== id));
      if (!notif.read) setUnread((u) => Math.max(0, u - 1));
    } catch (err) {
      setActionError(errMsg(err, "Could not delete notification."));
    }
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
            <div className="notif-head-actions">
              {unread > 0 && (
                <button type="button" className="btn ghost sm" onClick={markAllRead}>
                  <Check size={12} /> Mark all read
                </button>
              )}
              {items.length > 0 && (
                <button
                  type="button"
                  className="btn ghost sm notif-clear-btn"
                  onPointerDown={(e) => e.stopPropagation()}
                  onMouseDown={(e) => e.stopPropagation()}
                  onClick={handleClearAll}
                  disabled={isDemo}
                  title={isDemo ? "Create your own account to clear notifications" : "Clear all notifications"}
                >
                  <Trash2 size={12} /> Clear all
                </button>
              )}
            </div>
          </div>

          {actionError && (
            <div className="notif-action-error" role="alert">
              {actionError}
            </div>
          )}

          {pushPrompt && (
            <div className="notif-push-prompt">
              <button
                type="button"
                className="notif-push-enable"
                onClick={handleEnablePush}
                disabled={pushBusy}
              >
                <BellRing size={13} />
                <span>{pushBusy ? "Enabling…" : "Enable device notifications"}</span>
              </button>
              <button
                type="button"
                className="notif-push-dismiss"
                aria-label="Dismiss notification prompt"
                onClick={() => {
                  safeLocal.set("edumind-push-prompt-dismissed", "1");
                  setPushPrompt(null);
                }}
              >
                <X size={13} />
              </button>
            </div>
          )}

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
              {items.map((n) => {
                const id = n._id || n.id;
                const safeLink = normalizeNotifLink(n.link || n.href);
                return (
                  <div key={id} className={`notif-item-row ${n.read ? "" : "unread"}`}>
                    <button
                      type="button"
                      className="notif-item-main"
                      onClick={() => {
                        if (!n.read) markOne(id);
                        if (safeLink) {
                          setOpen(false);
                          navigate(safeLink);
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
                    <button
                      type="button"
                      className="notif-del-btn"
                      onPointerDown={(e) => e.stopPropagation()}
                      onMouseDown={(e) => e.stopPropagation()}
                      onClick={(e) => handleDelete(e, n)}
                      disabled={isDemo}
                      aria-label="Delete notification"
                      title={isDemo ? "Create your own account to delete notifications" : "Delete notification"}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
