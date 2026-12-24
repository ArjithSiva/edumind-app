import { describe, it, expect } from "vitest";
import {
  detectMagicType,
  isEncryptedPdf,
  validateUploadBuffer,
  MAX_UPLOAD_BYTES,
} from "./fileStore.js";

describe("Smart Notes — magic-byte & upload validation (7N.1)", () => {
  it("detects PDF, PNG, JPEG, WebP, and plain text by magic bytes", () => {
    expect(detectMagicType(Buffer.from("%PDF-1.7\n"))).toBe("pdf");
    expect(detectMagicType(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a]))).toBe("image/png");
    expect(detectMagicType(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(detectMagicType(Buffer.from("RIFF\x00\x00\x00\x00WEBP"))).toBe("image/webp");
    expect(detectMagicType(Buffer.from("# Lecture 1\nBinary trees"))).toBe("text/plain");
    expect(detectMagicType(Buffer.from([0x00, 0x01, 0x02, 0x03]))).toBe("unknown");
  });

  it("rejects encrypted PDFs and oversized files", () => {
    const enc = Buffer.from("%PDF-1.4\n1 0 obj << /Encrypt 2 0 R >> endobj");
    expect(isEncryptedPdf(enc)).toBe(true);
    expect(validateUploadBuffer(enc).ok).toBe(false);

    const tooBig = Buffer.alloc(MAX_UPLOAD_BYTES + 1, 0x41);
    expect(validateUploadBuffer(tooBig).ok).toBe(false);
  });
});
