import { createHash } from "crypto";
import { Router } from "express";
import {
  extractNotesSchema,
  saveNoteSourceSchema,
  generateNoteArtefactSchema,
} from "@edumind/shared/schemas";
import { NoteSource, NoteArtefact } from "../models/index.js";
import { protect } from "../middleware/auth.js";
import { aiRateLimiter, aiDailyQuota } from "../middleware/aiGuard.js";
import { validateBody } from "../middleware/validate.js";
import { asyncHandler } from "../middleware/error.js";
import { resolveOverrideFromRequest, AIUnavailable } from "../services/ai.js";
import { recordActivity } from "../services/activity.js";
import { getFileStore } from "../services/notes/fileStore.js";
import { extractFromStagedFiles } from "../services/notes/extractor.js";
import { generateNoteArtefact } from "../services/notes/generator.js";

const router = Router();
router.use(protect);

/** GET /api/notes — list saved NoteSources (paginated) */
router.get("/", asyncHandler(async (req, res) => {
  const notes = await NoteSource.find({ userId: req.user._id })
    .sort({ createdAt: -1 })
    .limit(30)
    .select("title subjectId pageCount sourceKind createdAt updatedAt")
    .lean();
  res.json({ notes });
}));

/** GET /api/notes/:id — get a NoteSource and its generated artefacts */
router.get("/:id", asyncHandler(async (req, res) => {
  const note = await NoteSource.findOne({ _id: req.params.id, userId: req.user._id }).lean();
  if (!note) return res.status(404).json({ message: "Note not found." });
  const artefacts = await NoteArtefact.find({ noteId: note._id, userId: req.user._id })
    .sort({ createdAt: -1 })
    .lean();
  res.json({ note, artefacts });
}));

/** POST /api/notes/extract — stage & extract text for user review (7N.3) */
router.post(
  "/extract",
  aiRateLimiter,
  aiDailyQuota,
  validateBody(extractNotesSchema),
  asyncHandler(async (req, res) => {
    const { title, subjectId, pastedText, files } = req.body;

    if (pastedText && pastedText.trim().length > 0 && files.length === 0) {
      return res.json({
        title,
        subjectId,
        extractedText: pastedText.trim().slice(0, 200000),
        pageCount: 1,
        usedOcr: false,
        sourceKind: "paste",
      });
    }

    if (!files.length) {
      return res.status(400).json({ message: "Paste text or upload at least one file." });
    }

    const store = getFileStore();
    const staged = [];
    try {
      for (const f of files) {
        const buffer = Buffer.from(f.base64, "base64");
        staged.push(await store.stage({ buffer, mimeType: f.mimeType, name: f.name }));
      }
      const extracted = await extractFromStagedFiles(staged);
      if (!extracted.extractedText || extracted.extractedText.length < 10) {
        return res.status(422).json({
          message: "Could not extract readable text from the upload. Try clearer lighting or paste the text instead.",
        });
      }
      res.json({
        title,
        subjectId,
        ...extracted,
      });
    } catch (err) {
      if (err instanceof AIUnavailable) {
        return res.status(503).json({
          code: "AI_UNAVAILABLE",
          message: "OCR service is temporarily unavailable. Try pasting text instead.",
          retryAfter: 30,
        });
      }
      return res.status(400).json({ message: err.message || "Failed to process upload." });
    } finally {
      await store.cleanup(staged);
    }
  })
);

/** POST /api/notes/sources — save reviewed text (deduplicated by hash, original file never stored) */
router.post("/sources", validateBody(saveNoteSourceSchema), asyncHandler(async (req, res) => {
  const { title, subjectId, extractedText, pageCount, sourceKind } = req.body;
  const hash = createHash("sha256").update(extractedText).digest("hex");

  const existing = await NoteSource.findOne({ userId: req.user._id, hash }).lean();
  if (existing) {
    return res.json({ note: existing, deduplicated: true });
  }

  const note = await NoteSource.create({
    userId: req.user._id,
    title,
    subjectId,
    extractedText: extractedText.slice(0, 200000),
    pageCount,
    hash,
    sourceKind,
  });

  res.status(201).json({ note, deduplicated: false });
}));

/** POST /api/notes/:id/generate — generate a single artefact kind */
router.post(
  "/:id/generate",
  aiRateLimiter,
  aiDailyQuota,
  validateBody(generateNoteArtefactSchema),
  asyncHandler(async (req, res) => {
    const note = await NoteSource.findOne({ _id: req.params.id, userId: req.user._id }).lean();
    if (!note) return res.status(404).json({ message: "Note not found." });

    const override = await resolveOverrideFromRequest(req);
    let generated;
    try {
      generated = await generateNoteArtefact({
        kind: req.body.kind,
        title: note.title,
        extractedText: note.extractedText,
        length: req.body.length,
        override,
      });
    } catch (err) {
      if (err instanceof AIUnavailable) {
        return res.status(503).json({
          code: "AI_UNAVAILABLE",
          message: "AI notes generator is temporarily unavailable.",
          retryAfter: 30,
        });
      }
      throw err;
    }

    const artefact = await NoteArtefact.findOneAndUpdate(
      { noteId: note._id, userId: req.user._id, kind: req.body.kind },
      {
        $set: {
          payload: generated.payload,
          provider: generated.provider,
          model: generated.model,
        },
      },
      { upsert: true, returnDocument: "after" }
    ).lean();

    await recordActivity(req.user, {
      type: "task_complete",
      subjectId: note.subjectId || "general",
      topicId: `notes:${req.body.kind}`,
      timezone: req.get("x-timezone"),
      idemKey: `notes_gen:${note._id}:${req.body.kind}`,
    });

    res.status(201).json({ artefact });
  })
);

/** DELETE /api/notes/:id — delete NoteSource and all its artefacts (7N.5) */
router.delete("/:id", asyncHandler(async (req, res) => {
  const deleted = await NoteSource.findOneAndDelete({ _id: req.params.id, userId: req.user._id });
  if (!deleted) return res.status(404).json({ message: "Note not found." });
  await NoteArtefact.deleteMany({ noteId: deleted._id, userId: req.user._id });
  res.json({ ok: true });
}));

export default router;
