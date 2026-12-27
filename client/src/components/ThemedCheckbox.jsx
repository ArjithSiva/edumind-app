import { m, AnimatePresence } from "motion/react";
import { Check } from "lucide-react";
import { springControl } from "@ui-kit/motion.js";

/**
 * Accessible spring-animated checkbox using Lucide Check icon.
 * Emits a boolean value to `onChange(nextChecked)`.
 */
export function ThemedCheckbox({
  checked = false,
  onChange,
  disabled = false,
  id,
  ariaLabel,
  className = "",
}) {
  return (
    <m.button
      id={id}
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      whileTap={disabled ? undefined : { scale: 0.9 }}
      transition={springControl}
      className={`themed-checkbox ${checked ? "is-checked" : ""} ${className}`.trim()}
      onClick={(e) => {
        if (disabled) return;
        e.stopPropagation();
        onChange?.(!checked);
      }}
    >
      <AnimatePresence initial={false}>
        {checked && (
          <m.span
            key="check"
            className="themed-checkbox-icon"
            initial={{ scale: 0.4, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.4, opacity: 0 }}
            transition={springControl}
          >
            <Check size={12} strokeWidth={3} />
          </m.span>
        )}
      </AnimatePresence>
    </m.button>
  );
}
