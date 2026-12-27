import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { m, AnimatePresence } from "motion/react";
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, X } from "lucide-react";
import { popoverMotion, tapScale, springControl } from "@ui-kit/motion.js";

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function toIsoDate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function parseIsoDate(str) {
  if (!str || !/^\d{4}-\d{2}-\d{2}$/.test(str)) return null;
  const [y, m, d] = str.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return Number.isNaN(dt.getTime()) ? null : dt;
}

function formatDisplay(str) {
  const dt = parseIsoDate(str);
  if (!dt) return "";
  return dt.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

/**
 * Custom themed Date Picker popover (replaces raw `<input type="date">`).
 * Portaled so it never clips inside cards, modals, or 320px mobile viewports.
 */
export function ThemedDatePicker({
  id,
  value = "",
  defaultValue = "",
  onChange,
  ariaLabel = "Pick a date",
  placeholder = "Select date",
  min,
  max,
  disabled = false,
  className = "",
  style,
  autoFocus = false,
}) {
  const isControlled = value !== undefined && onChange !== undefined;
  const [internal, setInternal] = useState(defaultValue || "");
  const current = isControlled ? value : internal;

  const [open, setOpen] = useState(false);
  const triggerRef = useRef(null);
  const panelRef = useRef(null);
  const [coords, setCoords] = useState({ top: 0, left: 0, width: 276 });

  const initialView = useMemo(() => parseIsoDate(current) || new Date(), [current]);
  const [viewYear, setViewYear] = useState(initialView.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialView.getMonth());

  useEffect(() => {
    if (open) {
      const dt = parseIsoDate(current) || new Date();
      setViewYear(dt.getFullYear());
      setViewMonth(dt.getMonth());
    }
  }, [open, current]);

  useEffect(() => {
    if (autoFocus && !disabled) {
      setOpen(true);
    }
  }, [autoFocus, disabled]);

  useEffect(() => {
    if (!open) return;
    const updatePos = () => {
      const el = triggerRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const panelW = Math.min(284, window.innerWidth - 20);
      const left = Math.max(10, Math.min(r.left, window.innerWidth - panelW - 10));
      const spaceBelow = window.innerHeight - r.bottom;
      const top = spaceBelow >= 310 || spaceBelow >= r.top ? r.bottom + 6 : Math.max(10, r.top - 306);
      setCoords({ top, left, width: panelW });
    };
    updatePos();
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onClickOutside = (e) => {
      if (triggerRef.current?.contains(e.target) || panelRef.current?.contains(e.target)) return;
      setOpen(false);
    };
    window.addEventListener("resize", updatePos);
    window.addEventListener("scroll", updatePos, true);
    window.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClickOutside);
    return () => {
      window.removeEventListener("resize", updatePos);
      window.removeEventListener("scroll", updatePos, true);
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onClickOutside);
    };
  }, [open]);

  const cells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const result = [];
    for (let i = 0; i < firstDay; i++) result.push(null);
    for (let d = 1; d <= daysInMonth; d++) result.push(new Date(viewYear, viewMonth, d));
    return result;
  }, [viewYear, viewMonth]);

  const todayIso = toIsoDate(new Date());

  const selectDate = (iso) => {
    if (!isControlled) setInternal(iso);
    onChange?.(iso);
    setOpen(false);
  };

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const isDisabledDay = (iso) => {
    if (min && iso < min) return true;
    if (max && iso > max) return true;
    return false;
  };

  return (
    <>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="dialog"
        aria-expanded={open}
        className={`themed-date-trigger ${current ? "has-value" : ""} ${open ? "is-open" : ""} ${className}`.trim()}
        style={style}
        onClick={() => !disabled && setOpen((v) => !v)}
      >
        <CalendarIcon size={14} className="themed-date-icon" />
        <span className="themed-date-label">{current ? formatDisplay(current) : placeholder}</span>
        {current && !disabled && (
          <span
            role="button"
            tabIndex={0}
            aria-label="Clear date"
            className="themed-date-clear"
            onClick={(e) => {
              e.stopPropagation();
              selectDate("");
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                e.stopPropagation();
                selectDate("");
              }
            }}
          >
            <X size={12} />
          </span>
        )}
      </button>

      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {open && (
              <m.div
                ref={panelRef}
                role="dialog"
                aria-label={ariaLabel}
                className="themed-date-popover"
                style={{ top: coords.top, left: coords.left, width: coords.width }}
                {...popoverMotion}
              >
                <div className="themed-date-head">
                  <m.button
                    type="button"
                    className="icon-btn themed-date-nav"
                    aria-label="Previous month"
                    whileTap={tapScale}
                    transition={springControl}
                    onClick={prevMonth}
                  >
                    <ChevronLeft size={14} />
                  </m.button>
                  <strong className="themed-date-title">
                    {MONTHS[viewMonth]} {viewYear}
                  </strong>
                  <m.button
                    type="button"
                    className="icon-btn themed-date-nav"
                    aria-label="Next month"
                    whileTap={tapScale}
                    transition={springControl}
                    onClick={nextMonth}
                  >
                    <ChevronRight size={14} />
                  </m.button>
                </div>

                <div className="themed-date-weekdays" aria-hidden="true">
                  {WEEKDAYS.map((w) => (
                    <span key={w}>{w}</span>
                  ))}
                </div>

                <div className="themed-date-grid">
                  {cells.map((dt, i) => {
                    if (!dt) return <span key={`empty-${i}`} />;
                    const iso = toIsoDate(dt);
                    const selected = iso === current;
                    const isToday = iso === todayIso;
                    const dayDisabled = isDisabledDay(iso);
                    return (
                      <m.button
                        key={iso}
                        type="button"
                        disabled={dayDisabled}
                        whileTap={dayDisabled ? undefined : { scale: 0.9 }}
                        className={`themed-date-cell ${selected ? "is-selected" : ""} ${isToday ? "is-today" : ""}`.trim()}
                        aria-label={dt.toDateString()}
                        aria-pressed={selected}
                        onClick={() => selectDate(iso)}
                      >
                        {dt.getDate()}
                      </m.button>
                    );
                  })}
                </div>

                <div className="themed-date-foot">
                  <button
                    type="button"
                    className="btn ghost sm"
                    onClick={() => selectDate(todayIso)}
                  >
                    Today
                  </button>
                  <button
                    type="button"
                    className="btn ghost sm"
                    onClick={() => setOpen(false)}
                  >
                    Done
                  </button>
                </div>
              </m.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </>
  );
}
