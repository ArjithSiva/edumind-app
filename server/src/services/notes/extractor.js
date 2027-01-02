import { extractText, getDocumentProxy } from "unpdf";
import { getConfig } from "../../config/index.js";
import { AIUnavailable, postJSON } from "../ai/errors.js";
import { MAX_PDF_PAGES } from "./fileStore.js";

/**
 * Multimodal OCR helper using Gemini REST API (Phase 7N.3).
 * Used for scanned PDFs and photos/handwriting.
 */
async function geminiOcr({ base64, mimeType, isHandwriting = true }) {
  const cfg = getConfig();
  if (cfg.AI_PROVIDER === "mock") {
    return `[Mock OCR extraction from ${mimeType}] Key concepts extracted for review.`;
  }
  const key = cfg.GEMINI_API_KEY;
  if (!key) throw new AIUnavailable("GEMINI_API_KEY is required for image/scanned-PDF OCR.");

  const modelId = process.env.GEMINI_MODEL || "gemini-flash-lite-latest";
  const prompt = isHandwriting
    ? "Transcribe all text from this study note accurately. Preserve headings, bullet points, and formulas. If handwriting is unclear, mark uncertain words with [?]. Return plain text only."
    : "Extract all text from this document accurately. Preserve headings and lists. Return plain text only.";

  const data = await postJSON(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelId)}:generateContent`,
    { "x-goog-api-key": key },
    {
      contents: [
        {
          role: "user",
          parts: [
            { text: prompt },
            { inlineData: { mimeType, data: base64 } },
          ],
        },
      ],
      generationConfig: { temperature: 0.1, maxOutputTokens: 4000 },
    }
  );

  const text = (data.candidates?.[0]?.content?.parts || [])
    .map((p) => p.text || "")
    .join("\n")
    .trim();
  if (!text) throw new Error("OCR returned empty text.");
  return text;
}

/**
 * Extracts text from staged files (text, PDF, or images) behind an Extractor interface.
 */
export async function extractFromStagedFiles(stagedFiles = []) {
  const parts = [];
  let totalPages = 0;
  let usedOcr = false;
  let sourceKind = "text";

  for (const f of stagedFiles) {
    if (f.detectedType === "text/plain") {
      parts.push(f.buffer.toString("utf8").trim());
      sourceKind = "text";
      continue;
    }

    if (f.detectedType === "pdf") {
      sourceKind = "pdf";
      const uint8 = new Uint8Array(f.buffer);
      const pdf = await getDocumentProxy(uint8);
      const numPages = pdf.numPages || 1;
      totalPages += numPages;
      if (totalPages > MAX_PDF_PAGES) {
        throw new Error(`PDF exceeds the ${MAX_PDF_PAGES}-page limit in v1.`);
      }
      const { text } = await extractText(pdf, { mergePages: true });
      const clean = String(text || "").trim();
      if (clean.length >= 40) {
        parts.push(clean);
      } else {
        // Scanned PDF -> Gemini multimodal OCR
        usedOcr = true;
        const ocrText = await geminiOcr({
          base64: f.buffer.toString("base64"),
          mimeType: "application/pdf",
          isHandwriting: true,
        });
        parts.push(ocrText);
      }
      continue;
    }

    if (f.detectedType.startsWith("image/")) {
      sourceKind = "image";
      usedOcr = true;
      totalPages += 1;
      const ocrText = await geminiOcr({
        base64: f.buffer.toString("base64"),
        mimeType: f.detectedType,
        isHandwriting: true,
      });
      parts.push(ocrText);
    }
  }

  const combined = parts.filter(Boolean).join("\n\n---\n\n").slice(0, 200000);
  return {
    extractedText: combined,
    pageCount: Math.max(1, totalPages),
    usedOcr,
    sourceKind,
  };
}
