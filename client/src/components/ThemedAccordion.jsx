import { useId, useState } from "react";
import { m, AnimatePresence } from "motion/react";
import { ChevronDown } from "lucide-react";
import { accordionMotion, EASE_OUT_EXPO } from "@ui-kit/motion.js";

/**
 * Accessible animated accordion replacing raw `<details>`/`<summary>`.
 * Animates opacity + transform only (GPU-friendly).
 */
export function ThemedAccordion({
  title,
  defaultOpen = false,
  className = "",
  triggerClassName = "",
  children,
}) {
  const [open, setOpen] = useState(defaultOpen);
  const panelId = useId();
  const triggerId = useId();

  return (
    <div className={`themed-accordion ${open ? "is-open" : ""} ${className}`.trim()}>
      <button
        id={triggerId}
        type="button"
        className={`themed-accordion-trigger ${triggerClassName}`.trim()}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
      >
        <span>{title}</span>
        <m.span
          className="themed-accordion-chevron"
          animate={{ rotate: open ? 180 : 0 }}
          transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
        >
          <ChevronDown size={14} />
        </m.span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <m.div
            id={panelId}
            role="region"
            aria-labelledby={triggerId}
            className="themed-accordion-panel"
            {...accordionMotion}
          >
            {children}
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
}
