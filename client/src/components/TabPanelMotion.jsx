import { m, AnimatePresence, useReducedMotion } from "motion/react";
import { useAuth } from "../context/AuthContext";

/**
 * Shared animated tabpanel wrapper matching HubLayout's fade + 6px lift.
 * Uses `m.div` under LazyMotion (domAnimation) — no `layoutId`.
 * Respects both OS prefers-reduced-motion and in-app Accessibility toggle.
 */
export function TabPanelMotion({ activeKey, id, labelledBy, className = "", children }) {
  const { user } = useAuth();
  const osReduced = useReducedMotion();
  const reduced = Boolean(osReduced || user?.accessibility?.reducedMotion);

  return (
    <AnimatePresence mode="wait">
      <m.div
        key={activeKey}
        id={id}
        role="tabpanel"
        aria-labelledby={labelledBy}
        className={className}
        initial={reduced ? false : { opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        exit={reduced ? undefined : { opacity: 0, y: -4 }}
        transition={reduced ? { duration: 0 } : { duration: 0.16, ease: "easeOut" }}
      >
        {children}
      </m.div>
    </AnimatePresence>
  );
}
