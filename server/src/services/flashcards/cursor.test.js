import { describe, it, expect } from "vitest";
import mongoose from "mongoose";
import {
  encodeFlashcardCursor,
  decodeFlashcardCursor,
  buildFlashcardPageFilter,
} from "./cursor.js";

function matchesFilter(doc, filter) {
  if (String(doc.userId) !== String(filter.userId)) return false;
  if (!filter.$or) return true;
  return filter.$or.some((clause) => {
    if (clause.dueAt?.$gt) return doc.dueAt > clause.dueAt.$gt;
    if (clause.dueAt && clause._id?.$gt) {
      return (
        doc.dueAt.getTime() === clause.dueAt.getTime() &&
        String(doc._id) > String(clause._id.$gt)
      );
    }
    return false;
  });
}

describe("flashcards compound cursor pagination", () => {
  it("traverses tied dueAt timestamps across multiple pages with zero duplicates or skips", () => {
    const userId = new mongoose.Types.ObjectId();
    const tied = new Date("2026-12-20T09:00:00.000Z");
    const later = new Date("2026-12-21T09:00:00.000Z");

    const dataset = [
      { _id: new mongoose.Types.ObjectId("000000000000000000000001"), userId, dueAt: tied },
      { _id: new mongoose.Types.ObjectId("000000000000000000000002"), userId, dueAt: tied },
      { _id: new mongoose.Types.ObjectId("000000000000000000000003"), userId, dueAt: tied },
      { _id: new mongoose.Types.ObjectId("000000000000000000000004"), userId, dueAt: tied },
      { _id: new mongoose.Types.ObjectId("000000000000000000000005"), userId, dueAt: later },
    ];

    const pageSize = 2;
    const collected = [];
    let cursor = null;

    for (let page = 0; page < 5; page += 1) {
      const filter = buildFlashcardPageFilter(userId, cursor);
      const rows = dataset
        .filter((d) => matchesFilter(d, filter))
        .sort((a, b) => a.dueAt - b.dueAt || String(a._id).localeCompare(String(b._id)));
      const hasMore = rows.length > pageSize;
      const items = hasMore ? rows.slice(0, pageSize) : rows;
      collected.push(...items.map((i) => String(i._id)));
      if (!hasMore) break;
      const token = encodeFlashcardCursor(items[items.length - 1]);
      cursor = decodeFlashcardCursor(token);
      expect(cursor).not.toBeNull();
    }

    expect(collected).toEqual(dataset.map((d) => String(d._id)));
    expect(new Set(collected).size).toBe(dataset.length);
  });

  it("rejects malformed cursors gracefully", () => {
    expect(decodeFlashcardCursor("")).toBeNull();
    expect(decodeFlashcardCursor("not-valid-base64-json")).toBeNull();
  });
});
