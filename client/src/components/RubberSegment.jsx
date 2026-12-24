import { useEffect, useRef, useState, useCallback } from "react";
import { m, useReducedMotion } from "motion/react";

/**
 * Equal-width mobile segmented pill bar with 2-phase rubber stretch-and-squash thumb.
 * Uses `m.div` under LazyMotion (domAnimation) — NO `layoutId`.
 */
export function RubberSegment({ hubId, ariaLabel, tabs, activeIndex, onSelect }) {
  const prefersReduced = useReducedMotion();
  const trackRef = useRef(null);
  const tabRefs = useRef([]);
  const [thumb, setThumb] = useState({ left: 4, width: 0 });
  const prevIdxRef = useRef(activeIndex);
  const [stretching, setStretching] = useState(null);

  const measureSlot = useCallback((idx) => {
    const track = trackRef.current;
    const btn = tabRefs.current[idx];
    if (!track || !btn) return null;
    const tr = track.getBoundingClientRect();
    const br = btn.getBoundingClientRect();
    return {
      left: br.left - tr.left,
      width: br.width,
    };
  }, []);

  useEffect(() => {
    const update = () => {
      const mSlot = measureSlot(activeIndex);
      if (mSlot) setThumb(mSlot);
    };
    update();
    const ro = new ResizeObserver(update);
    if (trackRef.current) ro.observe(trackRef.current);
    return () => ro.disconnect();
  }, [activeIndex, measureSlot, tabs.length]);

  useEffect(() => {
    const oldIdx = prevIdxRef.current;
    prevIdxRef.current = activeIndex;
    if (oldIdx === activeIndex || prefersReduced) {
      const target = measureSlot(activeIndex);
      if (target) setThumb(target);
      setStretching(null);
      return undefined;
    }

    const from = measureSlot(oldIdx);
    const to = measureSlot(activeIndex);
    if (!from || !to) return undefined;

    // Phase 1: Stretch to span between old and target slot
    const minLeft = Math.min(from.left, to.left);
    const maxRight = Math.max(from.left + from.width, to.left + to.width);
    setStretching({ left: minLeft, width: maxRight - minLeft });

    // Phase 2: Squash & settle cleanly into target slot
    const t = setTimeout(() => {
      setStretching(null);
      setThumb(to);
    }, 110);
    return () => clearTimeout(t);
  }, [activeIndex, measureSlot, prefersReduced]);

  const onKeyDown = (e) => {
    const count = tabs.length;
    if (e.key === "ArrowRight") {
      e.preventDefault();
      const idx = (activeIndex + 1) % count;
      onSelect(tabs[idx].id, idx);
      tabRefs.current[idx]?.focus();
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      const idx = (activeIndex - 1 + count) % count;
      onSelect(tabs[idx].id, idx);
      tabRefs.current[idx]?.focus();
    } else if (e.key === "Home") {
      e.preventDefault();
      onSelect(tabs[0].id, 0);
      tabRefs.current[0]?.focus();
    } else if (e.key === "End") {
      e.preventDefault();
      onSelect(tabs[count - 1].id, count - 1);
      tabRefs.current[count - 1]?.focus();
    }
  };

  const activeRect = stretching || thumb;

  return (
    <div
      ref={trackRef}
      className="hub-tabs rubber-segment-track"
      role="tablist"
      aria-label={ariaLabel}
      onKeyDown={onKeyDown}
    >
      {activeRect.width > 0 && (
        <m.div
          aria-hidden="true"
          className="rubber-segment-thumb"
          animate={{ x: activeRect.left, width: activeRect.width }}
          transition={
            prefersReduced
              ? { duration: 0 }
              : stretching
                ? { duration: 0.11, ease: [0.4, 0, 0.2, 1] }
                : { type: "spring", stiffness: 520, damping: 32, mass: 0.7 }
          }
        />
      )}
      {tabs.map((tab, idx) => {
        const Icon = tab.icon;
        const selected = idx === activeIndex;
        return (
          <button
            key={tab.id}
            ref={(el) => { tabRefs.current[idx] = el; }}
            type="button"
            role="tab"
            id={`hub-tab-${hubId}-${tab.id}`}
            aria-selected={selected}
            aria-controls={`hub-panel-${hubId}-${tab.id}`}
            tabIndex={selected ? 0 : -1}
            className={`hub-tab rubber-segment-tab ${selected ? "active" : ""}`}
            onClick={() => onSelect(tab.id)}
          >
            <span className="hub-tab-inner">
              {Icon && <Icon size={14} />}
              <span>{tab.label}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
