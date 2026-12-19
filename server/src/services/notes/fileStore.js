/**
 * FileStore interface + InlineFileStore (Phase 7N.3, Q23=A).
 * Original files are never persisted in v1; BlobFileStore plugs in here for Q23=B.
 */

export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024; // 4 MB
export const MAX_PDF_PAGES = 20;
export const MAX_IMAGE_FILES = 5;

export function detectMagicType(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 4) return "unknown";

  // PDF: %PDF-
  if (buf.subarray(0, 5).toString("ascii") === "%PDF-") return "pdf";

  // PNG: 89 50 4E 47
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return "image/png";

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";

  // WebP: RIFF....WEBP
  if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }

  // Plain text / markdown: no null bytes
  if (!buf.includes(0x00)) return "text/plain";

  return "unknown";
}

export function isEncryptedPdf(buf) {
  // Quick trailer/header scan for /Encrypt dictionary
  const sample = buf.subarray(0, Math.min(buf.length, 256 * 1024)).toString("latin1");
  return /\/Encrypt\s+\d+\s+\d+\s+R/.test(sample) || /\/Encrypt\s*<</.test(sample);
}

export function validateUploadBuffer(buf) {
  if (!Buffer.isBuffer(buf) || buf.length === 0) {
    return { ok: false, error: "Empty file." };
  }
  if (buf.length > MAX_UPLOAD_BYTES) {
    return { ok: false, error: "File exceeds the 4 MB upload limit. Compress or paste the text instead." };
  }
  const detected = detectMagicType(buf);
  if (detected === "unknown") {
    return { ok: false, error: "Unsupported file format. Upload PDF, PNG, JPEG, WebP, TXT, or MD." };
  }
  if (detected === "pdf" && isEncryptedPdf(buf)) {
    return { ok: false, error: "Encrypted or password-protected PDFs are not supported." };
  }
  return { ok: true, detectedType: detected };
}

class InlineFileStore {
  async stage({ buffer, mimeType, name }) {
    const check = validateUploadBuffer(buffer);
    if (!check.ok) throw new Error(check.error);
    return { buffer, detectedType: check.detectedType, mimeType, name };
  }
  async cleanup() {
    // Nothing persisted in v1
  }
}

const inlineStore = new InlineFileStore();

export function getFileStore() {
  return inlineStore;
}
