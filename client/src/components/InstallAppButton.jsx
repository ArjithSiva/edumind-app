import { useState } from "react";
import { Download, Share, X } from "lucide-react";
import { usePwaInstall } from "../hooks/usePwaInstall";

export function IosInstallDialog({ open, onClose }) {
  if (!open) return null;
  return (
    <div
      className="install-modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div
        className="install-modal card pad"
        role="dialog"
        aria-modal="true"
        aria-labelledby="install-app-title"
      >
        <div className="row" style={{ justifyContent: "space-between", marginBottom: 10 }}>
          <h2 id="install-app-title" style={{ fontSize: 17, margin: 0 }}>Install EduMind AI</h2>
          <button type="button" className="icon-btn" style={{ width: 32, height: 32 }} onClick={onClose} aria-label="Close">
            <X size={15} />
          </button>
        </div>
        <p className="muted" style={{ fontSize: 13.5, lineHeight: 1.6, margin: "0 0 12px" }}>
          Add EduMind AI to your home screen for a full-screen app experience and offline read-only access:
        </p>
        <ol style={{ margin: "0 0 16px", paddingLeft: 18, display: "grid", gap: 6, fontSize: 13 }}>
          <li>Open your browser menu (or tap <Share size={13} style={{ verticalAlign: "-2px" }} /> <strong>Share</strong> in Safari).</li>
          <li>Choose <strong>Add to Home Screen</strong> or <strong>Install app</strong>.</li>
          <li>Launch <strong>EduMind AI</strong> from your home screen.</li>
        </ol>
        <button type="button" className="btn full" onClick={onClose}>Got it</button>
      </div>
    </div>
  );
}

/**
 * Reusable Install App button — automatically hides once installed
 * (`display-mode: standalone` or `navigator.standalone`).
 */
export function InstallAppButton({ variant = "outline", full = true, label = "Install App", className = "" }) {
  const pwa = usePwaInstall();
  const [iosOpen, setIosOpen] = useState(false);

  if (pwa.isStandalone || pwa.justInstalled) return null;

  const handleClick = async () => {
    if (pwa.canInstallPrompt) {
      await pwa.promptInstall();
    } else {
      setIosOpen(true);
    }
  };

  return (
    <>
      <button
        type="button"
        className={`btn ${variant} ${full ? "full" : ""} ${className}`.trim()}
        onClick={handleClick}
      >
        <Download size={15} /> {label}
      </button>
      <IosInstallDialog open={iosOpen} onClose={() => setIosOpen(false)} />
    </>
  );
}
