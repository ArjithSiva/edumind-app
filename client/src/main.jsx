import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { Analytics } from "@vercel/analytics/react";
import App from "./App";
import ErrorBoundary from "./components/ErrorBoundary";
import { AuthProvider } from "./context/AuthContext";
import { ModelsProvider } from "./context/ModelsContext";
import { ThemeProvider } from "./context/ThemeContext";
import { safeSession } from "./lib/safeStorage";
import "./styles.css";
import { setupInstalledApp } from "./lib/pwaNative";

setupInstalledApp();

// Single guarded reload on stale-chunk preload error after a new deploy
window.addEventListener("vite:preloadError", () => {
  const key = "edumind-preload-reloaded";
  if (!safeSession.get(key)) {
    safeSession.set(key, "1");
    window.location.reload();
  }
});
// Once the app has loaded fine, allow a future stale-chunk reload (e.g. after the next deploy).
window.addEventListener("load", () => setTimeout(() => safeSession.remove("edumind-preload-reloaded"), 5000));

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <ThemeProvider>
      <BrowserRouter>
        <AuthProvider>
          <ModelsProvider>
            <ErrorBoundary>
              <App />
            </ErrorBoundary>
            <Analytics />
          </ModelsProvider>
        </AuthProvider>
      </BrowserRouter>
    </ThemeProvider>
  </React.StrictMode>
);

if (typeof window.__dismissEduMindSplash === "function") {
  requestAnimationFrame(() => requestAnimationFrame(() => window.__dismissEduMindSplash()));
}
