import { m, AnimatePresence } from "motion/react";
import { Sun, Moon } from "lucide-react";
import { useTheme } from "../context/ThemeContext";
import { springControl, tapScale } from "@ui-kit/motion.js";

/**
 * Animated Sun/Moon theme switcher button.
 * Triggers a circular View Transitions API reveal originating from the button
 * when supported, with instant fallback and reduced-motion respect.
 */
export function ThemeToggleButton({ className = "icon-btn", size = 16, ...rest }) {
  const { isDark, toggle } = useTheme();
  const label = isDark ? "Switch to light mode" : "Switch to dark mode";

  return (
    <m.button
      type="button"
      className={`${className} theme-toggle-btn`.trim()}
      onClick={toggle}
      aria-label={label}
      title={label}
      whileTap={tapScale}
      transition={springControl}
      {...rest}
    >
      <AnimatePresence mode="wait" initial={false}>
        {isDark ? (
          <m.span
            key="sun"
            className="theme-toggle-icon"
            initial={{ rotate: -90, scale: 0.5, opacity: 0 }}
            animate={{ rotate: 0, scale: 1, opacity: 1 }}
            exit={{ rotate: 90, scale: 0.5, opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          >
            <Sun size={size} />
          </m.span>
        ) : (
          <m.span
            key="moon"
            className="theme-toggle-icon"
            initial={{ rotate: 90, scale: 0.5, opacity: 0 }}
            animate={{ rotate: 0, scale: 1, opacity: 1 }}
            exit={{ rotate: -90, scale: 0.5, opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          >
            <Moon size={size} />
          </m.span>
        )}
      </AnimatePresence>
    </m.button>
  );
}
