/**
 * App-like behaviour for the installed PWA only. The browser website is left alone:
 * pinch zoom, long-press menus and the browser's own pull-to-refresh all keep working there.
 */
export function isInstalledApp() {
  return (
    window.matchMedia?.("(display-mode: standalone)").matches ||
    window.navigator.standalone === true
  );
}

// Places where long-press (copy, paste, select) must keep working.
const SELECTABLE = "input, textarea, [contenteditable='true'], pre, code, p, li, td, .tutor-messages";

export function setupInstalledApp() {
  if (!isInstalledApp()) return;
  document.documentElement.classList.add("pwa");

  const viewport = document.querySelector('meta[name="viewport"]');
  if (viewport) viewport.content += ", maximum-scale=1, user-scalable=no";

  const stop = (e) => e.preventDefault();
  // iOS ignores user-scalable=no, so pinch is also cancelled here.
  document.addEventListener("gesturestart", stop, { passive: false });
  document.addEventListener(
    "touchmove",
    (e) => { if (e.touches.length > 1) e.preventDefault(); },
    { passive: false }
  );
  document.addEventListener("contextmenu", (e) => {
    if (!e.target.closest?.(SELECTABLE)) e.preventDefault();
  });
  document.addEventListener("dragstart", stop);
}

/** Drops the service worker and cached files, then loads the latest deployment. Login is kept. */
export async function updateInstalledApp() {
  if (!navigator.onLine) throw new Error("You're offline. Connect to the internet to update.");
  const regs = (await navigator.serviceWorker?.getRegistrations?.()) || [];
  await Promise.all(regs.map((r) => r.unregister()));
  if (window.caches) {
    const keys = await window.caches.keys();
    await Promise.all(keys.map((k) => window.caches.delete(k)));
  }
  window.location.reload();
}
