import { useEffect, useState } from "react";
import { Bell, Check } from "lucide-react";
import { api } from "../api";

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [unread, setUnread] = useState(0);

  const load = async () => {
    try {
      const { data } = await api.get("/api/notifications?limit=12");
      setItems(data.items || []);
      setUnread(data.unreadCount || 0);
    } catch {
      /* ignore transient */
    }
  };

  useEffect(() => {
    load();
  }, []);

  const markAllRead = async () => {
    try {
      await api.post("/api/notifications/read-all");
      setItems((prev) => prev.map((n) => ({ ...n, read: true })));
      setUnread(0);
    } catch { /* ignore */ }
  };

  const markOne = async (id) => {
    try {
      await api.post(`/api/notifications/${id}/read`);
      setItems((prev) => prev.map((n) => (n._id === id ? { ...n, read: true } : n)));
      setUnread((u) => Math.max(0, u - 1));
    } catch { /* ignore */ }
  };

  return (
    <div style={{ position: "relative" }}>
      <button
        type="button"
        className="icon-btn"
        aria-label={`Notifications (${unread} unread)`}
        aria-expanded={open}
        onClick={() => {
          setOpen((o) => !o);
          if (!open) load();
        }}
        title="Notifications"
      >
        <Bell size={16} />
        {unread > 0 && <span className="notif-dot">{unread > 9 ? "9+" : unread}</span>}
      </button>

      {open && (
        <div className="notif-panel card" role="region" aria-label="Notification centre">
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
            <strong style={{ fontSize: 13 }}>Notifications</strong>
            {unread > 0 && (
              <button type="button" className="btn ghost sm" onClick={markAllRead}>
                <Check size={12} /> Mark all read
              </button>
            )}
          </div>
          {items.length === 0 ? (
            <p className="muted" style={{ fontSize: 12, margin: "8px 0" }}>You're all caught up.</p>
          ) : (
            <div style={{ display: "grid", gap: 6, maxHeight: 280, overflowY: "auto" }}>
              {items.map((n) => (
                <button
                  key={n._id}
                  type="button"
                  onClick={() => !n.read && markOne(n._id)}
                  style={{
                    textAlign: "left",
                    padding: "8px 10px",
                    borderRadius: 8,
                    border: "1px solid var(--border)",
                    background: n.read ? "transparent" : "var(--bg-subtle)",
                    cursor: "pointer",
                  }}
                >
                  <div style={{ fontSize: 12, fontWeight: n.read ? 500 : 700 }}>{n.title}</div>
                  {n.body && <div className="muted" style={{ fontSize: 11 }}>{n.body}</div>}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
