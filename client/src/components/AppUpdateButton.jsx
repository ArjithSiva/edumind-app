import { useState } from "react";
import { RefreshCw } from "lucide-react";
import { updateInstalledApp } from "../lib/pwaNative";

export function AppUpdateButton({ className = "btn outline sm" }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <>
      <button
        type="button"
        className={className}
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError("");
          try {
            await updateInstalledApp();
          } catch (e) {
            setError(e.message);
            setBusy(false);
          }
        }}
      >
        <RefreshCw size={14} /> {busy ? "Updating…" : "Update app"}
      </button>
      {error && <small role="alert" style={{ color: "var(--red)" }}>{error}</small>}
    </>
  );
}
