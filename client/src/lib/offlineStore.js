/**
 * Lightweight dependency-free IndexedDB cache for Offline Study Mode.
 * Stores active flashcards, notes, tasks, and queued offline flashcard reviews.
 * Cleared cleanly on logout / account switch.
 */
const DB_NAME = "edumind-offline-v1";
const DB_VERSION = 1;
const STORE_SNAPSHOTS = "snapshots";
const STORE_REVIEWS = "reviewQueue";

function openDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      return resolve(null);
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_SNAPSHOTS)) {
        db.createObjectStore(STORE_SNAPSHOTS);
      }
      if (!db.objectStoreNames.contains(STORE_REVIEWS)) {
        db.createObjectStore(STORE_REVIEWS, { keyPath: "id", autoIncrement: true });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveOfflineSnapshot(key, value) {
  try {
    const db = await openDb();
    if (!db) return;
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_SNAPSHOTS, "readwrite");
      tx.objectStore(STORE_SNAPSHOTS).put({ value, updatedAt: Date.now() }, key);
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch { /* ignore private-browsing IDB errors */ }
}

export async function loadOfflineSnapshot(key) {
  try {
    const db = await openDb();
    if (!db) return null;
    const out = await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_SNAPSHOTS, "readonly");
      const req = tx.objectStore(STORE_SNAPSHOTS).get(key);
      req.onsuccess = () => resolve(req.result?.value ?? null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return out;
  } catch {
    return null;
  }
}

export async function queueOfflineReview({ cardId, quality }) {
  try {
    const db = await openDb();
    if (!db) return;
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_REVIEWS, "readwrite");
      tx.objectStore(STORE_REVIEWS).add({ cardId, quality, ts: Date.now() });
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch { /* ignore */ }
}

export async function syncOfflineReviews(api) {
  try {
    const db = await openDb();
    if (!db) return 0;
    const queued = await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_REVIEWS, "readonly");
      const req = tx.objectStore(STORE_REVIEWS).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
    let synced = 0;
    for (const item of queued) {
      try {
        await api.post(`/api/flashcards/${item.cardId}/review`, { quality: item.quality });
        await new Promise((resolve) => {
          const tx = db.transaction(STORE_REVIEWS, "readwrite");
          tx.objectStore(STORE_REVIEWS).delete(item.id);
          tx.oncomplete = resolve;
          tx.onerror = resolve;
        });
        synced += 1;
      } catch {
        break; // Stop on network error and retry later
      }
    }
    db.close();
    return synced;
  } catch {
    return 0;
  }
}

export async function clearOfflineStore() {
  try {
    const db = await openDb();
    if (!db) return;
    await new Promise((resolve) => {
      const tx = db.transaction([STORE_SNAPSHOTS, STORE_REVIEWS], "readwrite");
      tx.objectStore(STORE_SNAPSHOTS).clear();
      tx.objectStore(STORE_REVIEWS).clear();
      tx.oncomplete = resolve;
      tx.onerror = resolve;
    });
    db.close();
  } catch { /* ignore */ }
}
