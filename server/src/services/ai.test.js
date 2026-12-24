import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { z } from "zod";
import { complete, completeJSON, completeStructured, aiConfigured } from "./ai.js";
import { buildOpenApiSpec } from "@edumind/shared/openapi";

describe("mock AI provider & OpenAPI spec", () => {
  const prev = process.env.AI_PROVIDER;

  beforeEach(() => {
    process.env.AI_PROVIDER = "mock";
  });

  afterEach(() => {
    if (prev === undefined) delete process.env.AI_PROVIDER;
    else process.env.AI_PROVIDER = prev;
  });

  it("reports configured and returns deterministic text & JSON", async () => {
    expect(aiConfigured()).toBe(true);
    const text = await complete({ prompt: "Explain recursion" });
    expect(text).toContain("mock explanation");

    const quiz = await completeJSON({ prompt: "Write 3 multiple-choice questions on recursion" });
    expect(Array.isArray(quiz.questions)).toBe(true);
    expect(quiz.questions.length).toBeGreaterThanOrEqual(3);
  });

  it("completeStructured returns { data, provider, model } and validates with the schema", async () => {
    const schema = z.object({ questions: z.array(z.object({ q: z.string() }).passthrough()).min(1) }).passthrough();
    const res = await completeStructured({
      prompt: "Write 3 multiple-choice questions on recursion",
      schema,
      override: {},
    });
    expect(res.provider).toBe("mock");
    expect(typeof res.model).toBe("string");
    expect(res.data.questions.length).toBeGreaterThanOrEqual(1);
  });

  it("generates a valid OpenAPI 3.1 spec from shared zod schemas", () => {
    const spec = buildOpenApiSpec();
    expect(spec.openapi).toBe("3.1.0");
    expect(spec.paths["/api/auth/login"]).toBeDefined();
    expect(spec.paths["/api/tutor/ask"]).toBeDefined();
  });
});
