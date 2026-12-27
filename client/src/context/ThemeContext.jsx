import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { safeLocal } from "../lib/safeStorage";

const ThemeContext = createContext(null);
const KEY = "edumind-theme";

function prefersReducedMotion() {
  if (typeof window === "undefined") return false;
  return (
    document.documentElement.dataset.reducedMotion === "true" ||
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
  );
}

export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(
    () => document.documentElement.getAttribute("data-theme") || "light"
  );

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    safeLocal.set(KEY, theme);
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", theme === "dark" ? "#0a0e1c" : "#152253");
  }, [theme]);

  /**
   * Toggle theme with a circular View Transitions API reveal originating from
   * the pointer/button event when supported and motion is allowed.
   */
  const toggle = useCallback((event) => {
    const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";

    const canTransition =
      typeof document.startViewTransition === "function" && !prefersReducedMotion();

    if (!canTransition) {
      setTheme(next);
      return;
    }

    const x =
      event?.clientX ??
      (event?.currentTarget
        ? (() => {
            const r = event.currentTarget.getBoundingClientRect();
            return r.left + r.width / 2;
          })()
        : window.innerWidth / 2);
    const y =
      event?.clientY ??
      (event?.currentTarget
        ? (() => {
            const r = event.currentTarget.getBoundingClientRect();
            return r.top + r.height / 2;
          })()
        : window.innerHeight / 2);

    const endRadius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y)
    );

    const root = document.documentElement;
    root.style.setProperty("--vt-x", `${x}px`);
    root.style.setProperty("--vt-y", `${y}px`);
    root.style.setProperty("--vt-r", `${endRadius}px`);
    root.classList.add("is-theme-transitioning");

    const vt = document.startViewTransition(() => {
      root.setAttribute("data-theme", next);
      setTheme(next);
    });

    vt.finished.finally(() => {
      root.classList.remove("is-theme-transitioning");
    });
  }, []);

  return (
    <ThemeContext.Provider value={{ theme, setTheme, toggle, isDark: theme === "dark" }}>
      {children}
    </ThemeContext.Provider>
  );
}

export const useTheme = () => useContext(ThemeContext);
