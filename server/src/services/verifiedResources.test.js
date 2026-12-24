import { describe, it, expect } from "vitest";
import {
  VERIFIED_RESOURCES,
  getRecommendedCertsForRole,
  getVerifiedResourcesForTopic,
  buildSafeSearchLink,
  extractAndFilterVerifiedUrls,
} from "@edumind/shared/verified-resources";

describe("verifiedResources catalog", () => {
  it("contains only https canonical URLs with required metadata", () => {
    expect(VERIFIED_RESOURCES.length).toBeGreaterThanOrEqual(16);
    for (const item of VERIFIED_RESOURCES) {
      expect(item.id).toBeTruthy();
      expect(item.url.startsWith("https://")).toBe(true);
      expect(item.costNote).toBeTruthy();
      expect(item.lastChecked).toBe("2026-12");
    }
  });

  it("ranks role- and missing-skill-matched certifications deterministically", () => {
    const certs = getRecommendedCertsForRole({
      roleId: "backend-developer",
      missingSkills: ["cloud-devops", "sql-db"],
      limit: 4,
    });
    expect(certs.length).toBe(4);
    expect(certs.every((c) => c.sourceType === "verified_catalog")).toBe(true);
    expect(certs.some((c) => c.id === "google-skills" || c.id === "microsoft-learn")).toBe(true);
  });

  it("returns matching official docs hubs for known topics", () => {
    const sqlDocs = getVerifiedResourcesForTopic({ subject: "DBMS", topic: "SQL joins" });
    expect(sqlDocs.length).toBeGreaterThan(0);
    expect(sqlDocs.some((r) => r.id === "postgresql-docs")).toBe(true);
  });

  it("builds safe encoded search links on trusted domains", () => {
    const mdn = buildSafeSearchLink("mdn", "Array map & filter");
    expect(mdn).toContain("https://developer.mozilla.org/en-US/search?q=");
    expect(mdn).toContain(encodeURIComponent("Array map & filter"));

    const fallback = buildSafeSearchLink("unknown-provider", "recursion basics");
    expect(fallback).toContain("https://www.google.com/search?q=");
  });

  it("rejects invented or untrusted URLs and preserves verified hosts", () => {
    const filtered = extractAndFilterVerifiedUrls([
      "https://developer.mozilla.org/",
      "https://fake-cert-site.example/course/12345",
      "javascript:alert(1)",
      "https://docs.python.org/3/",
    ]);
    expect(filtered.map((r) => r.url)).toEqual([
      "https://developer.mozilla.org/",
      "https://docs.python.org/3/",
    ]);
    expect(filtered[0].sourceType).toBe("verified_catalog");
  });
});
