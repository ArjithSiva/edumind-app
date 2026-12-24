/**
 * Shared pure helpers for Voice AI Tutor (Phase 7V.1, 7V.6, 7V.11).
 */

export const MAX_AUDIO_BYTES = 2 * 1024 * 1024; // 2 MB
export const MAX_RECORDING_SECONDS = 60;

export const PREFERRED_AUDIO_MIMES = [
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/mp4",
  "audio/ogg;codecs=opus",
];

/**
 * Picks the first supported MediaRecorder MIME type.
 */
export function negotiateAudioMime(isTypeSupported = () => false) {
  for (const mime of PREFERRED_AUDIO_MIMES) {
    try {
      if (isTypeSupported(mime)) return mime;
    } catch {
      // ignore
    }
  }
  return "";
}

/**
 * Transforms markdown tutor replies into clean spoken prose:
 * - Replaces fenced code blocks with "code shown on screen"
 * - Strips markdown tables
 * - Strips inline code backticks, links, headings, and emphasis markers
 */
export function markdownToSpeech(markdown = "") {
  let text = String(markdown || "");
  if (!text.trim()) return "";

  // Replace fenced code blocks
  text = text.replace(/```[\s\S]*?```/g, " code shown on screen. ");

  // Replace markdown tables (lines starting/ending with | or separator rows)
  text = text.replace(/^\s*\|.*\|\s*$/gm, " ");

  // Links [label](url) -> label
  text = text.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");

  // Headings, blockquotes, list bullets
  text = text.replace(/^\s{0,3}(?:#{1,6}|>|[-*+]|\d+\.)\s+/gm, "");

  // Inline code, bold, italic, strikethrough
  text = text.replace(/`([^`]+)`/g, "$1");
  text = text.replace(/(\*\*|__|\*|_|~~)/g, "");

  // Collapse whitespace
  return text.replace(/\s+/g, " ").trim();
}
