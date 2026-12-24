import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import request from "supertest";
import mongoose from "mongoose";

const USER_ID = new mongoose.Types.ObjectId();
let currentUser = { _id: USER_ID, isDemo: false };

const flashcardFindMock = vi.fn();
const flashcardInsertManyMock = vi.fn();
const sharedDeckCreateMock = vi.fn();
const sharedDeckFindOneMock = vi.fn();
const userFindByIdMock = vi.fn();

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

vi.mock("../models/index.js", () => ({
  User: { findById: (...args) => userFindByIdMock(...args), findOne: vi.fn() },
  UserStats: { findOne: vi.fn() },
  Flashcard: {
    find: (...args) => flashcardFindMock(...args),
    insertMany: (...args) => flashcardInsertManyMock(...args),
  },
  SharedDeck: {
    create: (...args) => sharedDeckCreateMock(...args),
    findOne: (...args) => sharedDeckFindOneMock(...args),
  },
}));

const { default: shareRoutes } = await import("./share.js");

function makeApp() {
  const app = express();
  app.use(express.json());
  app.use("/api/share", shareRoutes);
  return app;
}

describe("Shareable Flashcard Deck routes", () => {
  beforeEach(() => {
    currentUser = { _id: USER_ID, isDemo: false };
    flashcardFindMock.mockReset();
    flashcardInsertManyMock.mockReset();
    sharedDeckCreateMock.mockReset();
    sharedDeckFindOneMock.mockReset();
    userFindByIdMock.mockReset();
  });

  it("POST /api/share/deck creates a public deck link from owner's cards", async () => {
    flashcardFindMock.mockReturnValue({
      select: () => ({
        sort: () => ({
          limit: () => ({
            lean: async () => [{ front: "Q1", back: "A1" }],
          }),
        }),
      }),
    });
    sharedDeckCreateMock.mockResolvedValue({ slug: "deck123", title: "My Deck", cards: [{ front: "Q1", back: "A1" }] });

    const res = await request(makeApp()).post("/api/share/deck").send({ title: "My Deck" });
    expect(res.status).toBe(201);
    expect(res.body).toEqual({ slug: "deck123", title: "My Deck", cardCount: 1 });
  });

  it("blocks demo users from creating or cloning shared decks", async () => {
    currentUser = { _id: USER_ID, isDemo: true };
    const createRes = await request(makeApp()).post("/api/share/deck").send({ title: "X" });
    const cloneRes = await request(makeApp()).post("/api/share/deck/abc/clone");
    expect(createRes.status).toBe(403);
    expect(cloneRes.status).toBe(403);
  });

  it("GET /api/share/deck/:slug returns public deck and POST /clone copies to user library", async () => {
    sharedDeckFindOneMock.mockReturnValue({
      lean: async () => ({
        slug: "abc",
        userId: USER_ID,
        title: "SQL Deck",
        topicId: "sql",
        cards: [{ front: "What is JOIN?", back: "Combines rows" }],
      }),
    });
    userFindByIdMock.mockReturnValue({
      select: () => ({ lean: async () => ({ name: "Arjith" }) }),
    });
    flashcardFindMock.mockReturnValue({
      select: () => ({ lean: async () => [] }),
    });
    flashcardInsertManyMock.mockResolvedValue([{}]);

    const getRes = await request(makeApp()).get("/api/share/deck/abc");
    expect(getRes.status).toBe(200);
    expect(getRes.body.title).toBe("SQL Deck");
    expect(getRes.body.ownerName).toBe("Arjith");

    const cloneRes = await request(makeApp()).post("/api/share/deck/abc/clone");
    expect(cloneRes.status).toBe(201);
    expect(cloneRes.body).toEqual({ cloned: 1 });
  });
});
