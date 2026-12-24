import { describe, it, expect } from "vitest";
import {
  resolveCloudinaryCreds,
  getMediaStatus,
  signUpload,
  isOwnedPublicId,
  buildAvatarTransformUrl,
} from "./cloudinary.js";

describe("Cloudinary media service (Phase 4)", () => {
  const fakeEnv = {
    CLOUDINARY_CLOUD_NAME: "demo-cloud",
    CLOUDINARY_API_KEY: "123456",
    CLOUDINARY_API_SECRET: "super-secret-value",
    CLOUDINARY_URL: "",
  };

  it("falls back cleanly when Cloudinary env vars are unset", () => {
    const empty = { CLOUDINARY_CLOUD_NAME: "", CLOUDINARY_API_KEY: "", CLOUDINARY_API_SECRET: "", CLOUDINARY_URL: "" };
    expect(resolveCloudinaryCreds(empty)).toBeNull();
    expect(getMediaStatus(empty)).toEqual({ mode: "inline-fallback", configured: false });
    expect(() => signUpload({ userId: "u1", purpose: "avatar", env: empty })).toThrow(/not configured/i);
  });

  it("parses CLOUDINARY_URL when explicit vars are absent", () => {
    const creds = resolveCloudinaryCreds({
      CLOUDINARY_CLOUD_NAME: "",
      CLOUDINARY_API_KEY: "",
      CLOUDINARY_API_SECRET: "",
      CLOUDINARY_URL: "cloudinary://mykey:mysecret@mycloud",
    });
    expect(creds).toEqual({ cloudName: "mycloud", apiKey: "mykey", apiSecret: "mysecret" });
  });

  it("signs direct uploads scoped to user folder without exposing secret", () => {
    const signed = signUpload({ userId: "user123", purpose: "avatar", env: fakeEnv, timestamp: 1700000000 });
    expect(signed.cloudName).toBe("demo-cloud");
    expect(signed.apiKey).toBe("123456");
    expect(signed.folder).toBe("edumind/user123/avatar");
    expect(signed.signature).toMatch(/^[a-f0-9]+$/);
    expect(JSON.stringify(signed)).not.toContain("super-secret-value");
  });

  it("validates publicId ownership strictly and rejects traversal", () => {
    expect(isOwnedPublicId("user123", "edumind/user123/avatar/pic1")).toBe(true);
    expect(isOwnedPublicId("user123", "edumind/other/avatar/pic1")).toBe(false);
    expect(isOwnedPublicId("user123", "edumind/user123/../other/pic1")).toBe(false);
    expect(isOwnedPublicId("user123", "")).toBe(false);
  });

  it("builds 256x256 auto-format avatar transform URLs", () => {
    const url = buildAvatarTransformUrl("demo-cloud", "edumind/u1/avatar/abc");
    expect(url).toBe("https://res.cloudinary.com/demo-cloud/image/upload/c_fill,w_256,h_256,q_auto,f_auto/edumind/u1/avatar/abc");
  });
});
