import { useEffect, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { m, AnimatePresence } from "motion/react";
import {
  Home,
  BookOpen,
  Layers,
  ClipboardCheck,
  CalendarDays,
  User,
  Search,
  X,
  ArrowLeft,
  ArrowRight,
} from "lucide-react";
import { safeLocal } from "../lib/safeStorage";
import { api } from "../api";

const NEW_ACCOUNT_MS = 7 * 24 * 60 * 60 * 1000;

const TOUR_STEPS = [
  {
    id: "home",
    icon: Home,
    to: "/",
    title: "Today",
    body: "Your weak areas and what to study now. Score under 60% on a quiz and a revision task is added.",
    selector: 'a[href="/"]',
  },
  {
    id: "tutor",
    icon: BookOpen,
    to: "/tutor",
    title: "AI Tutor",
    body: "Ask anything, including doubts, by typing or voice. Pick the model you want.",
    selector: 'a[href="/tutor"]',
  },
  {
    id: "library",
    icon: Layers,
    to: "/library",
    title: "Library",
    body: "Upload PDFs or images as notes and review your flashcards.",
    selector: 'a[href="/library"]',
  },
  {
    id: "practice",
    icon: ClipboardCheck,
    to: "/practice",
    title: "Practice",
    body: "Run a timed mock or a quick quiz.",
    selector: 'a[href="/practice"]',
  },
  {
    id: "plan",
    icon: CalendarDays,
    to: "/?tab=planner",
    title: "Planner and assignments",
    body: "Both now live inside Today.",
    selector: 'a[href="/?tab=planner"], a[href="/"]',
  },
  {
    id: "me",
    icon: User,
    to: "/me",
    title: "Me",
    body: "Progress, weekly report, career, friends, groups and settings.",
    selector: 'a[href="/me"]',
  },
  {
    id: "command",
    icon: Search,
    to: null,
    title: "Command Palette (Ctrl/Cmd + K)",
    body: "Jump anywhere from the search icon or with Ctrl+K / Cmd+K.",
    selector: '[data-tour="command-palette"], button[aria-label="Open command palette"]',
  },
];

export function tourStorageKey(userId) {
  return `edumind-tour-done:${userId || "anon"}`;
}

export function FeatureTour({ user, forceOpen = false, onClose }) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  const [target, setTarget] = useState({ stepId: null, rect: null });
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth >= 761 : true
  );

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 761px)");
    const onChange = (e) => setIsDesktop(e.matches);
    setIsDesktop(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    if (forceOpen) {
      setStep(0);
      setOpen(true);
      return;
    }
    if (!user?._id) return;
    const key = tourStorageKey(user._id);
    // Only new accounts get the automatic tour; anyone can replay it from the menu.
    const isNew = user.isDemo || Date.now() - new Date(user.createdAt || 0).getTime() < NEW_ACCOUNT_MS;
    if (isNew && !user.tourDoneAt && !safeLocal.get(key)) {
      setStep(0);
      setOpen(true);
    }
  }, [user?._id, forceOpen]);

  const dismiss = useCallback(() => {
    if (user?._id) {
      safeLocal.set(tourStorageKey(user._id), "1");
      api.put("/api/auth/me", { tourDone: true }).catch(() => {});
    }
    navigate("/", { replace: true });
    setOpen(false);
    setTarget({ stepId: null, rect: null });
    onClose?.();
  }, [user?._id, onClose, navigate]);

  const current = TOUR_STEPS[step];
  // Never position the current step using a stale rect from a previous step
  const rect = target.stepId === current?.id ? target.rect : null;

  // Navigate to the showcased hub and measure target rect for the spotlight ring
  useEffect(() => {
    if (!open || !current) return undefined;
    if (current.to) {
      navigate(current.to, { replace: true });
    }

    const findVisible = () => {
      if (!current.selector) return null;
      return Array.from(document.querySelectorAll(current.selector)).find((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      }) || null;
    };

    const ensureSidebarGroupVisible = (el) => {
      const scrollBox = el.closest(".sidebar-nav");
      if (!scrollBox) return null;
      const groupEl = el.closest("[data-tour-group]") || el;
      const boxRect = scrollBox.getBoundingClientRect();
      const groupRect = groupEl.getBoundingClientRect();
      const pad = 10;

      if (groupRect.height >= boxRect.height - pad * 2) {
        const delta = groupRect.top - (boxRect.top + pad);
        if (Math.abs(delta) > 1) scrollBox.scrollTop += delta;
      } else if (groupRect.bottom > boxRect.bottom - pad) {
        scrollBox.scrollTop += groupRect.bottom - (boxRect.bottom - pad);
      } else if (groupRect.top < boxRect.top + pad) {
        scrollBox.scrollTop += groupRect.top - (boxRect.top + pad);
      }
      return scrollBox.getBoundingClientRect();
    };

    const measure = ({ scroll = false } = {}) => {
      const el = findVisible();
      if (!el) {
        setTarget({ stepId: current.id, rect: null });
        return;
      }
      let clipBox = null;
      if (current.id !== "command") {
        if (scroll) {
          clipBox = ensureSidebarGroupVisible(el);
        } else {
          const scrollBox = el.closest(".sidebar-nav");
          if (scrollBox) clipBox = scrollBox.getBoundingClientRect();
        }
      }
      const nextR = el.getBoundingClientRect();
      if (clipBox) {
        const clampedTop = Math.max(nextR.top, clipBox.top);
        const clampedBottom = Math.min(nextR.bottom, clipBox.bottom);
        const clampedH = clampedBottom - clampedTop;
        if (clampedH <= 4) {
          setTarget({ stepId: current.id, rect: null });
          return;
        }
        setTarget({
          stepId: current.id,
          rect: {
            top: clampedTop,
            left: nextR.left,
            right: nextR.right,
            bottom: clampedBottom,
            width: nextR.width,
            height: clampedH,
          },
        });
        return;
      }
      setTarget({
        stepId: current.id,
        rect: {
          top: nextR.top,
          left: nextR.left,
          right: nextR.right,
          bottom: nextR.bottom,
          width: nextR.width,
          height: nextR.height,
        },
      });
    };

    measure({ scroll: true });
    const raf = requestAnimationFrame(() => measure({ scroll: true }));
    const timer1 = setTimeout(() => measure({ scroll: true }), 140);
    // Re-measure after BranchedNavGroup expand animation (220ms) settles
    const timer2 = setTimeout(() => measure({ scroll: true }), 270);
    const onScrollOrResize = () => measure({ scroll: false });
    window.addEventListener("resize", onScrollOrResize);
    window.addEventListener("scroll", onScrollOrResize, true);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(timer1);
      clearTimeout(timer2);
      window.removeEventListener("resize", onScrollOrResize);
      window.removeEventListener("scroll", onScrollOrResize, true);
    };
  }, [open, current, navigate]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      const tag = e.target?.tagName;
      const inEditable = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || e.target?.isContentEditable;
      if (e.key === "Escape") dismiss();
      else if (!inEditable && e.key === "ArrowRight") setStep((s) => Math.min(TOUR_STEPS.length - 1, s + 1));
      else if (!inEditable && e.key === "ArrowLeft") setStep((s) => Math.max(0, s - 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, dismiss]);

  if (!open) return null;

  const Icon = current.icon;
  const isLast = step === TOUR_STEPS.length - 1;
  const popoverStyle = (() => {
    const isTopbar = current.id === "command";
    if (isDesktop && isTopbar) {
      const cardW = 360;
      if (rect) {
        const left = Math.min(Math.max(16, rect.right - cardW), window.innerWidth - cardW - 16);
        const top = Math.min(rect.bottom + 14, window.innerHeight - 240);
        return {
          position: "fixed",
          top,
          left,
          right: "auto",
          width: cardW,
          zIndex: 96,
          boxShadow: "var(--shadow-lg)",
          border: "1px solid var(--brand-border)",
        };
      }
      return {
        position: "fixed",
        top: 76,
        right: 16,
        left: "auto",
        width: cardW,
        zIndex: 96,
        boxShadow: "var(--shadow-lg)",
        border: "1px solid var(--brand-border)",
      };
    }
    if (isDesktop && rect) {
      const sidebarRect = document.querySelector(".sidebar")?.getBoundingClientRect();
      const cardW = 360;
      const cardH = 220;
      const minSidebarRight = (sidebarRect?.right ?? 256) + 18;
      const maxCardW = Math.max(260, Math.min(cardW, window.innerWidth - minSidebarRight - 16));
      return {
        position: "fixed",
        top: Math.max(16, Math.min(rect.top - 8, window.innerHeight - cardH - 16)),
        left: minSidebarRight,
        width: maxCardW,
        zIndex: 96,
        boxShadow: "var(--shadow-lg)",
        border: "1px solid var(--brand-border)",
      };
    }
    return {
      position: "fixed",
      right: 12,
      left: 12,
      bottom: "calc(var(--tab-bar-height) + 14px + env(safe-area-inset-bottom))",
      width: "auto",
      maxWidth: 400,
      margin: "0 auto",
      zIndex: 96,
      boxShadow: "var(--shadow-lg)",
      border: "1px solid var(--brand-border)",
    };
  })();

  return (
    <>
      {rect && (
        <m.div
          aria-hidden="true"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          style={{
            position: "fixed",
            top: rect.top - 4,
            left: rect.left - 4,
            width: rect.width + 8,
            height: rect.height + 8,
            borderRadius: 12,
            border: "2px solid var(--brand)",
            boxShadow: "0 0 0 9999px rgba(6, 10, 22, 0.55), 0 0 18px rgba(91, 131, 255, 0.45)",
            pointerEvents: "none",
            zIndex: 95,
          }}
        />
      )}

      <AnimatePresence mode="wait">
        <m.div
          key={current.id}
          role="dialog"
          aria-modal="true"
          aria-labelledby="feature-tour-title"
          initial={{ opacity: 0, y: 10, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 6, scale: 0.98 }}
          transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          className="card pad"
          style={popoverStyle}
        >
          <div className="row" style={{ justifyContent: "space-between", marginBottom: 12 }}>
            <span className="badge">Quick Tour · {step + 1} / {TOUR_STEPS.length}</span>
            <button
              type="button"
              className="icon-btn"
              style={{ width: 30, height: 30 }}
              onClick={dismiss}
              aria-label="Skip tour"
            >
              <X size={14} />
            </button>
          </div>

          <div className="row" style={{ gap: 12, alignItems: "flex-start", marginBottom: 14 }}>
            <span
              style={{
                width: 40,
                height: 40,
                borderRadius: 11,
                flex: "none",
                display: "grid",
                placeItems: "center",
                background: "var(--brand-soft)",
                color: "var(--brand)",
              }}
            >
              <Icon size={18} />
            </span>
            <div style={{ minWidth: 0 }}>
              <h2 id="feature-tour-title" style={{ fontSize: 16, margin: "0 0 4px" }}>{current.title}</h2>
              <p className="muted" style={{ fontSize: 13, lineHeight: 1.55, margin: 0 }}>{current.body}</p>
            </div>
          </div>

          <div className="row" style={{ justifyContent: "center", gap: 5, marginBottom: 14 }}>
            {TOUR_STEPS.map((_, idx) => (
              <button
                key={idx}
                type="button"
                aria-label={`Go to step ${idx + 1}`}
                onClick={() => setStep(idx)}
                style={{
                  width: idx === step ? 18 : 7,
                  height: 7,
                  borderRadius: 999,
                  padding: 0,
                  border: 0,
                  background: idx === step ? "var(--brand)" : "var(--line-strong)",
                  transition: "width 0.18s, background-color 0.18s",
                }}
              />
            ))}
          </div>

          <div className="row" style={{ justifyContent: "space-between", gap: 8 }}>
            <button type="button" className="btn ghost sm" onClick={dismiss}>
              Skip
            </button>
            <div className="row" style={{ gap: 8 }}>
              {step > 0 && (
                <button type="button" className="btn outline sm" onClick={() => setStep((s) => s - 1)}>
                  <ArrowLeft size={14} /> Back
                </button>
              )}
              <button
                type="button"
                className="btn sm"
                onClick={() => (isLast ? dismiss() : setStep((s) => s + 1))}
              >
                {isLast ? "Done" : <>Next <ArrowRight size={14} /></>}
              </button>
            </div>
          </div>
        </m.div>
      </AnimatePresence>
    </>
  );
}
