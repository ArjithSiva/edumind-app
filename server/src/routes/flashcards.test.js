import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import request from "supertest";
import mongoose from "mongoose";

const USER_ID = new mongoose.Types.ObjectId();
let currentUser = { _id: USER_ID, isDemo: false, subjects: ["DBMS"] };

const completeStructuredMock = vi.fn();
const attemptAggregateMock = vi.fn();
const flashcardAggregateMock = vi.fn();
const flashcardCreateMock = vi.fn();
const flashcardInsertManyMock = vi.fn();
const noteSourceFindMock = vi.fn();
const chatMessageFindMock = vi.fn();

vi.mock("../middleware/auth.js", async () => {
  const actual = await vi.importActual("../middleware/auth.js");
  return {
    ...actual,
    protect: (req, _res, next) => {
      req.user = currentUser;
      next();
    },
  };
});

vi.mock("../middleware/aiGuard.js", () => ({
  aiRateLimiter: (_req, _res, next) => next(),
  aiDailyQuota: (_req, _res, next) => next(),
}));

vi.mock("../services/ai.js", async () => {
  const hygiene = await vi.importActual("../services/ai/hygiene.js");
  return {
    completeStructured: (...args) => completeStructuredMock(...args),
    completeJSON: vi.fn(),
    aiConfigured: () => false,
    resolveOverrideFromRequest: async () => ({}),
    cleanMeta: hygiene.cleanMeta,
    wrapUntrustedText: hygiene.wrapUntrustedText,
    ANTI_INJECTION_RULES: hygiene.ANTI_INJECTION_RULES,
  };
});

vi.mock("../models/index.js", () => ({
  Flashcard: {
    aggregate: (...args) => flashcardAggregateMock(...args),
    create: (...args) => flashcardCreateMock(...args),
    insertMany: (...args) => flashcardInsertManyMock(...args),
    find: vi.fn(),
    countDocuments: vi.fn(),
    findOne: vi.fn(),
    findOneAndDelete: vi.fn(),
  },
  NoteArtefact: { findOne: vi.fn() },
  Attempt: { aggregate: (...args) => attemptAggregateMock(...args) },
  NoteSource: { find: (...args) => noteSourceFindMock(...args) },
  ChatMessage: { find: (...args) => chatMessageFindMock(...args) },
}));

const {
  default: flashcardsRoutes,
  buildFlashcardSuggestions,
  FALLBACK_FLASHCARD_SUGGESTIONS,
} = await import("./flashcards.js");

function makeApp() {
  const app = express();
  app.use(express.json());
  app.use("/api/flashcards", flashcardsRoutes);
  return app;
}

describe("buildFlashcardSuggestions", () => {
  it("prioritizes weak quiz topics, due decks, notes, tutor topics, and deduplicates case-insensitively", () => {
    const out = buildFlashcardSuggestions({
      weakTopics: [{ _id: "SQL Joins", avg: 41.6 }],
      dueDecks: [{ _id: "Binary Trees", count: 4 }],
      recentNotes: [{ title: "sql joins" }, { title: "OS Deadlocks" }],
      tutorTopics: ["CAP Theorem"],
      userSubjects: ["DBMS"],
      limit: 6,
    });
    expect(out[0]).toEqual({ topic: "SQL Joins", reason: "Weak in Quiz · 42%", source: "quiz" });
    expect(out[1]).toEqual({ topic: "Binary Trees", reason: "4 due in deck", source: "deck" });
    expect(out[2]).toEqual({ topic: "OS Deadlocks", reason: "From your Notes", source: "notes" });
    expect(out[3]).toEqual({ topic: "CAP Theorem", reason: "Recent Tutor topic", source: "tutor" });
    expect(out[4]).toEqual({ topic: "DBMS", reason: "From your subjects", source: "subject" });
    expect(out.length).toBe(6);
  });

  it("falls back to starter suggestions when user has no history", () => {
    const out = buildFlashcardSuggestions({});
    expect(out).toEqual(FALLBACK_FLASHCARD_SUGGESTIONS);
  });
});

describe("flashcards routes: suggestions and demo write protection", () => {
  beforeEach(() => {
    currentUser = { _id: USER_ID, isDemo: false, subjects: ["DBMS"] };
    completeStructuredMock.mockReset();
    attemptAggregateMock.mockReset();
    flashcardAggregateMock.mockReset();
    flashcardCreateMock.mockReset();
    flashcardInsertManyMock.mockReset();
    noteSourceFindMock.mockReset();
    chatMessageFindMock.mockReset();

    attemptAggregateMock.mockResolvedValue([]);
    flashcardAggregateMock.mockResolvedValue([]);
    noteSourceFindMock.mockReturnValue({
      sort: () => ({ limit: () => ({ select: () => ({ lean: async () => [] }) }) }),
    });
    chatMessageFindMock.mockReturnValue({
      sort: () => ({ limit: () => ({ select: () => ({ lean: async () => [] }) }) }),
    });
  });

  it("GET /api/flashcards/suggestions scopes queries to req.user._id and falls back gracefully", async () => {
    const res = await request(makeApp()).get("/api/flashcards/suggestions");
    expect(res.status).toBe(200);
    expect(attemptAggregateMock.mock.calls[0][0][0]).toEqual({ $match: { user: USER_ID } });
    expect(flashcardAggregateMock.mock.calls[0][0][0].$match.userId).toEqual(USER_ID);
    expect(noteSourceFindMock).toHaveBeenCalledWith({ userId: USER_ID });
    expect(res.body.suggestions.length).toBeGreaterThanOrEqual(1);
    expect(res.body.pick.topic).toBe("DBMS");
  });

  it("allows demo users to preview AI flashcards via POST /generate", async () => {
    currentUser = { _id: USER_ID, isDemo: true, subjects: [] };
    completeStructuredMock.mockResolvedValue({
      data: { cards: [{ front: "What is JOIN?", back: "Combines rows from two tables." }] },
      provider: "test",
      model: "mock",
    });

    const res = await request(makeApp())
      .post("/api/flashcards/generate")
      .send({ topic: "SQL Joins", count: 3 });

    expect(res.status).toBe(200);
    expect(res.body.cards).toHaveLength(1);
    expect(res.body.topicId).toBe("sql-joins");
  });

  it("blocks demo users from saving flashcards via POST / and POST /bulk", async () => {
    currentUser = { _id: USER_ID, isDemo: true, subjects: [] };

    const singleRes = await request(makeApp())
      .post("/api/flashcards")
      .send({ front: "Q1", back: "A1", topicId: "sql" });
    const bulkRes = await request(makeApp())
      .post("/api/flashcards/bulk")
      .send({ topicId: "sql", cards: [{ front: "Q1", back: "A1" }] });

    expect(singleRes.status).toBe(403);
    expect(bulkRes.status).toBe(403);
    expect(flashcardCreateMock).not.toHaveBeenCalled();
    expect(flashcardInsertManyMock).not.toHaveBeenCalled();
  });
});
