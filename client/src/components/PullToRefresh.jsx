import { useEffect, useRef, useState } from "react";
import { BookOpen } from "lucide-react";
import { isInstalledApp } from "../lib/pwaNative";

const TRIGGER = 80;

function atTop(el) {
  for (let n = el; n && n !== document.body; n = n.parentElement) {
    if (n.scrollTop > 0) return false;
  }
  return window.scrollY <= 0;
}

/** Themed pull-to-refresh, shown only in the installed app. */
export function PullToRefresh() {
  const [pull, setPull] = useState(0);
  const [busy, setBusy] = useState(false);
  const start = useRef(null);
  const distance = useRef(0);

  useEffect(() => {
    if (!isInstalledApp()) return undefined;
    const reset = () => { start.current = null; distance.current = 0; setPull(0); };
    const onStart = (e) => {
      const t = e.target;
      const blocked = t.closest?.("textarea, .tutor-messages, [role='dialog']");
      start.current = e.touches.length === 1 && !blocked && atTop(t)
        ? { x: e.touches[0].clientX, y: e.touches[0].clientY }
        : null;
    };
    const onMove = (e) => {
      if (!start.current) return;
      const dy = e.touches[0].clientY - start.current.y;
      const dx = Math.abs(e.touches[0].clientX - start.current.x);
      if (e.touches.length > 1 || dy <= 0 || dx > dy) return reset();
      distance.current = Math.min(dy * 0.5, TRIGGER * 1.4);
      setPull(distance.current);
    };
    const onEnd = () => {
      if (distance.current >= TRIGGER && navigator.onLine) {
        start.current = null;
        setBusy(true);
        setTimeout(() => window.location.reload(), 350);
      } else reset();
    };
    window.addEventListener("touchstart", onStart, { passive: true });
    window.addEventListener("touchmove", onMove, { passive: true });
    window.addEventListener("touchend", onEnd);
    window.addEventListener("touchcancel", reset);
    return () => {
      window.removeEventListener("touchstart", onStart);
      window.removeEventListener("touchmove", onMove);
      window.removeEventListener("touchend", onEnd);
      window.removeEventListener("touchcancel", reset);
    };
  }, []);

  if (!pull && !busy) return null;
  const y = busy ? TRIGGER : pull;
  const ready = y >= TRIGGER;
  return (
    <div className="ptr" role="status" style={{ transform: `translate(-50%, ${y}px)` }}>
      <span className={`ptr-orb ${busy ? "spin" : ""} ${ready ? "ready" : ""}`}>
        <span className="ptr-ring" style={{ transform: busy ? undefined : `rotate(${y * 4}deg)` }} />
        <BookOpen size={16} />
      </span>
      <small>{busy ? "Refreshing…" : ready ? "Release to refresh" : "Pull to refresh"}</small>
    </div>
  );
}
