import express, { Router } from "express";
import { MAX_AUDIO_BYTES } from "@edumind/shared/voice";
import { ModelCatalog } from "../models/index.js";
import { getConfig } from "../config/index.js";
import { protect } from "../middleware/auth.js";
import { aiRateLimiter, aiDailyQuota } from "../middleware/aiGuard.js";
import { asyncHandler } from "../middleware/error.js";

const router = Router();
router.use(protect);

async function pickSttModel() {
  try {
    const cat = await ModelCatalog.findOne({ key: "default" }).lean();
    const stt = (cat?.models || []).find(
      (m) => m.provider === "groq" && (m.capabilities || []).includes("stt")
    );
    if (stt?.id) return stt.id;
  } catch {
    // ignore
  }
  return "whisper-large-v3-turbo";
}

/**
 * POST /api/voice/transcribe
 * Accepts raw audio/* <= 2 MB, forwards to Groq Whisper, never stores audio (7V.2).
 */
router.post(
  "/transcribe",
  aiRateLimiter,
  aiDailyQuota,
  express.raw({ type: ["audio/*", "application/octet-stream"], limit: MAX_AUDIO_BYTES }),
  asyncHandler(async (req, res) => {
    const buf = req.body;
    if (!Buffer.isBuffer(buf) || buf.length === 0) {
      return res.status(400).json({ message: "No audio data received." });
    }
    if (buf.length > MAX_AUDIO_BYTES) {
      return res.status(413).json({ message: "Audio exceeds the 2 MB limit (max 60s)." });
    }

    const cfg = getConfig();
    const lang = String(req.query.lang || "en").slice(0, 10);

    if (cfg.AI_PROVIDER === "mock") {
      return res.json({
        text: "Explain binary search with an example.",
        detectedLanguage: lang,
        model: "mock-whisper",
      });
    }

    if (!cfg.GROQ_API_KEY) {
      return res.status(503).json({
        code: "AI_UNAVAILABLE",
        message: "Voice transcription requires GROQ_API_KEY.",
        retryAfter: 30,
      });
    }

    const modelId = await pickSttModel();
    const contentType = req.get("content-type") || "audio/webm";
    const ext = contentType.includes("mp4") ? "mp4" : contentType.includes("ogg") ? "ogg" : "webm";

    const form = new FormData();
    form.append("file", new Blob([buf], { type: contentType }), `recording.${ext}`);
    form.append("model", modelId);
    form.append("response_format", "verbose_json");
    if (lang) form.append("language", lang);

    const upstream = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
      method: "POST",
      headers: { Authorization: `Bearer ${cfg.GROQ_API_KEY}` },
      body: form,
      signal: AbortSignal.timeout(25000),
    });

    if (!upstream.ok) {
      const errText = await upstream.text().catch(() => "");
      return res.status(503).json({
        code: "AI_UNAVAILABLE",
        message: `Speech-to-text failed (${upstream.status}): ${errText.slice(0, 160)}`,
        retryAfter: 15,
      });
    }

    const data = await upstream.json();
    res.json({
      text: String(data.text || "").trim(),
      detectedLanguage: data.language || lang,
      model: modelId,
    });
  })
);

export default router;
