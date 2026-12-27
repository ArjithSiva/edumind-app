import { m } from "motion/react";
import { switchSpring } from "@ui-kit/motion.js";

/**
 * Accessible spring-animated toggle switch (replaces raw checkbox toggles).
 */
export function ThemedSwitch({
  checked = false,
  onChange,
  disabled = false,
  id,
  ariaLabel,
  className = "",
}) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      className={`themed-switch ${checked ? "is-on" : ""} ${className}`.trim()}
      onClick={(e) => {
        if (disabled) return;
        e.stopPropagation();
        onChange?.(!checked);
      }}
    >
      <m.span
        className="themed-switch-thumb"
        layout
        transition={switchSpring}
        animate={{ x: checked ? 18 : 0 }}
      />
    </button>
  );
}
