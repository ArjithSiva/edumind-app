import mongoose from "mongoose";

/**
 * Deterministic compound cursor pagination helpers for flashcards.
 * Sort order is always `{ dueAt: 1, _id: 1 }` so tied `dueAt` timestamps
 * never skip or duplicate cards across pages.
 */
export function encodeFlashcardCursor(card) {
  if (!card?.dueAt || !card?._id) return null;
  const dueAt = card.dueAt instanceof Date ? card.dueAt.toISOString() : new Date(card.dueAt).toISOString();
  const payload = JSON.stringify({ dueAt, id: String(card._id) });
  return Buffer.from(payload, "utf8").toString("base64url");
}

export function decodeFlashcardCursor(raw) {
  if (!raw || typeof raw !== "string") return null;
  try {
    const parsed = JSON.parse(Buffer.from(raw, "base64url").toString("utf8"));
    const dueAt = new Date(parsed?.dueAt);
    const idStr = String(parsed?.id || "");
    if (Number.isNaN(dueAt.getTime()) || !mongoose.Types.ObjectId.isValid(idStr)) {
      return null;
    }
    return { dueAt, id: new mongoose.Types.ObjectId(idStr) };
  } catch {
    return null;
  }
}

export function buildFlashcardPageFilter(userId, cursor) {
  if (!cursor) return { userId };
  return {
    userId,
    $or: [
      { dueAt: { $gt: cursor.dueAt } },
      { dueAt: cursor.dueAt, _id: { $gt: cursor.id } },
    ],
  };
}
