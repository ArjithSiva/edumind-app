import { useEffect, useState, useCallback } from "react";

const SNOOZE_KEY = "edumind-install-snooze-until";
const FOURTEEN_DAYS_MS = 14 * 864e5;

export function usePwaInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [justInstalled, setJustInstalled] = useState(false);
  const [snoozedUntil, setSnoozedUntil] = useState(() => {
    try {
      return Number(localStorage.getItem(SNOOZE_KEY)) || 0;
    } catch {
      return 0;
    }
  });

  const isStandalone =
    typeof window !== "undefined" &&
    (window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true);

  const isIosSafari =
    typeof navigator !== "undefined" &&
    /iPad|iPhone|iPod/.test(navigator.userAgent) &&
    !isStandalone;

  useEffect(() => {
    const onBeforeInstall = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    const onInstalled = () => {
      setDeferredPrompt(null);
      setJustInstalled(true);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const promptInstall = useCallback(async () => {
    if (!deferredPrompt) return false;
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    setDeferredPrompt(null);
    return outcome === "accepted";
  }, [deferredPrompt]);

  const dismissBanner = useCallback(() => {
    const until = Date.now() + FOURTEEN_DAYS_MS;
    setSnoozedUntil(until);
    try {
      localStorage.setItem(SNOOZE_KEY, String(until));
    } catch { /* ignore */ }
  }, []);

  const canInstallPrompt = Boolean(deferredPrompt) && !isStandalone;
  const notSnoozed = Date.now() > snoozedUntil;
  const showBanner = !isStandalone && !justInstalled && notSnoozed;

  return {
    canInstallPrompt,
    isIosSafari,
    isStandalone,
    justInstalled,
    showBanner,
    promptInstall,
    dismissBanner,
  };
}
