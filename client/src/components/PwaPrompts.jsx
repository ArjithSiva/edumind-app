import { useRegisterSW } from "virtual:pwa-register/react";
import { WifiOff, RefreshCw } from "lucide-react";
import { useOnlineStatus } from "../hooks/useOnlineStatus";

export function PwaPrompts() {
  const online = useOnlineStatus();
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    // Installed apps stay open for days: look for a new version whenever the app comes back.
    onRegisteredSW(_url, reg) {
      if (!reg) return;
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible" && navigator.onLine) reg.update().catch(() => {});
      });
    },
  });

  return (
    <>
      {!online && (
        <div className="pwa-offline-bar" role="status" aria-live="polite">
          <WifiOff size={14} />
          <span>Offline — viewing saved data. AI features need internet.</span>
        </div>
      )}

      {needRefresh && (
        <div className="pwa-update-toast" role="alert">
          <span>New version available</span>
          <div className="row" style={{ gap: 8 }}>
            <button
              type="button"
              className="btn sm"
              onClick={() => updateServiceWorker(true)}
            >
              <RefreshCw size={12} /> Reload
            </button>
            <button
              type="button"
              className="btn outline sm"
              onClick={() => setNeedRefresh(false)}
            >
              Later
            </button>
          </div>
        </div>
      )}
    </>
  );
}
