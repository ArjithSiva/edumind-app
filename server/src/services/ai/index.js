import crypto from "crypto";
import mongoose from "mongoose";
import { AiCallLog, AiCache } from "../../models/index.js";
import { AIUnavailable, stripThinkingTags } from "./errors.js";
import { AI_ROUTES } from "./routes.config.js";
import { isCircuitOpen, recordSuccess, recordFailure } from "./circuitBreaker.js";
import {
  PROVIDERS,
  getCatalog,
  pickDefaultModel,
  isModelInCatalog,
  updateModelStatus,
} from "./catalog.js";

export { AIUnavailable, stripThinkingTags } from "./errors.js";
export { getCatalog, isModelInCatalog, updateModelStatus, pickDefaultModel } from "./catalog.js";
export { wrapUntrustedText, cleanMeta, stripUntrustedTags, ANTI_INJECTION_RULES } from "./hygiene.js";
export { AI_ROUTES } from "./routes.config.js";

export function activeProvider() {
  return (process.env.AI_PROVIDER || "groq").toLowerCase();
}

export function activeModel() {
  const p = activeProvider();
  if (p === "mock") return "mock-1";
  if (p === "groq") return process.env.GROQ_MODEL || "qwen/qwen3.8-27b";
  if (p === "gemini") return process.env.GEMINI_MODEL || "gemini-flash-lite-latest";
  if (p === "openrouter") return process.env.OPENROUTER_MODEL || "meta-llama/llama-3.3-70b-instruct:free";
  return "unknown";
}

export function aiConfigured() {
  if (activeProvider() === "mock") return true;
  return Object.values(PROVIDERS).some((p) => p.id !== "mock" && p.isConfigured());
}

/**
 * Legacy helper kept for existing call sites; returns undefined when absent.
 */
export function modelFromRequest(req) {
  return req.get("x-ai-model") || undefined;
}

/**
 * Validates X-AI-Provider + X-AI-Model against the current live catalog (Phase 3.4).
 * Returns `{ provider, model }` or `{}` when no override was sent.
 * Throws 400 if an unknown/unconfigured model was explicitly requested.
 */
export async function resolveOverrideFromRequest(req) {
  const reqModel = req.get("x-ai-model")?.trim();
  const reqProvider = req.get("x-ai-provider")?.trim()?.toLowerCase();
  if (!reqModel) return {};

  // Determine provider: explicit header or infer from catalog
  let providerId = reqProvider;
  const catalog = await getCatalog();
  if (!providerId) {
    const match = catalog.find((m) => m.id === reqModel);
    providerId = match?.provider;
  }

  if (!providerId || !PROVIDERS[providerId]?.isConfigured()) {
    const err = new Error(`AI model "${reqModel}" is not available or its provider is not configured.`);
    err.status = 400;
    throw err;
  }

  const valid = await isModelInCatalog(providerId, reqModel);
  if (!valid) {
    const err = new Error(`AI model "${reqModel}" is not in the current ${providerId} catalog.`);
    err.status = 400;
    throw err;
  }

  return { provider: providerId, model: reqModel };
}

async function buildChain({ feature, provider, model, noFailover = false }) {
  if (activeProvider() === "mock") {
    return [{ provider: "mock", model: "mock-1" }];
  }

  const route = AI_ROUTES[feature] || {
    primary: activeProvider(),
    fallback: activeProvider() === "groq" ? "gemini" : "groq",
    capability: "chat",
    tokenBudget: 1400,
  };

  const chain = [];
  if (provider && PROVIDERS[provider]?.isConfigured()) {
    chain.push({ provider, model: model || (await pickDefaultModel(provider, route.capability)) });
  } else if (PROVIDERS[route.primary]?.isConfigured()) {
    chain.push({
      provider: route.primary,
      model: model || (await pickDefaultModel(route.primary, route.capability)),
    });
  }

  if (noFailover) {
    return chain.slice(0, 1);
  }

  if (route.fallback && route.fallback !== chain[0]?.provider && PROVIDERS[route.fallback]?.isConfigured()) {
    chain.push({
      provider: route.fallback,
      model: await pickDefaultModel(route.fallback, route.capability),
    });
  }

  // Last resort: any other configured non-mock provider
  for (const p of Object.values(PROVIDERS)) {
    if (p.id !== "mock" && p.isConfigured() && !chain.some((c) => c.provider === p.id)) {
      chain.push({ provider: p.id, model: await pickDefaultModel(p.id, route.capability) });
    }
  }

  return chain;
}

async function logAiCall({ userId, feature = "general", provider, model, latencyMs, tokensIn, tokensOut, outcome }) {
  if (mongoose.connection.readyState !== 1) return;
  try {
    await AiCallLog.create({ userId, feature, provider, model, latencyMs, tokensIn, tokensOut, outcome });
  } catch { /* non-blocking */ }
}

/**
 * Complete a prompt with automatic failover, circuit breaker, truncation retry, and <think> stripping.
 */
export async function complete(opts) {
  const chain = await buildChain(opts);
  if (!chain.length) throw new AIUnavailable("No AI provider is configured on the server.");

  const routeBudget = AI_ROUTES[opts.feature]?.tokenBudget;
  const maxTokens = opts.maxTokens || routeBudget || 1400;
  let lastErr = null;

  for (let i = 0; i < chain.length; i++) {
    const { provider: pId, model: mId } = chain[i];
    if (isCircuitOpen(pId, mId)) continue;

    const fn = PROVIDERS[pId];
    const start = Date.now();
    try {
      let result = await fn.complete({ ...opts, model: mId, maxTokens });
      const truncated = result.finishReason === "length" || result.finishReason === "MAX_TOKENS";
      if (truncated && maxTokens < 4096 && !opts.noRetry) {
        const retryTokens = Math.min(Math.max(maxTokens * 2, 2400), 4096);
        console.warn(`[ai] ${pId}/${mId} truncated (${result.finishReason}) at ${maxTokens}; retrying with ${retryTokens}`);
        result = await fn.complete({ ...opts, model: mId, maxTokens: retryTokens });
      }
      recordSuccess(pId, mId);
      const text = stripThinkingTags(result.text);
      await logAiCall({
        userId: opts.userId,
        feature: opts.feature || "general",
        provider: pId,
        model: mId,
        latencyMs: Date.now() - start,
        tokensIn: result.tokensIn,
        tokensOut: result.tokensOut,
        outcome: i > 0 ? "failover" : "ok",
      });
      if (opts.withMeta) return { text, provider: pId, model: mId };
      return text;
    } catch (err) {
      lastErr = err;
      recordFailure(pId, mId);
      await logAiCall({
        userId: opts.userId,
        feature: opts.feature || "general",
        provider: pId,
        model: mId,
        latencyMs: Date.now() - start,
        outcome: "error",
      });
      console.error(`[ai] ${pId}/${mId} failed (${err.message}); trying next provider if available`);
    }
  }

  throw lastErr || new AIUnavailable("All configured AI providers are temporarily unavailable.");
}

function extractJSON(raw) {
  const cleaned = raw.replace(/```json/gi, "").replace(/```/g, "").trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.search(/[[{]/);
    const openChar = cleaned[start];
    const closeChar = openChar === "[" ? "]" : "}";
    const end = cleaned.lastIndexOf(closeChar);
    if (start === -1 || end === -1) {
      throw new AIUnavailable("Model did not return JSON");
    }
    return JSON.parse(cleaned.slice(start, end + 1));
  }
}

export async function completeJSON(opts) {
  const raw = await complete({ ...opts, json: true, withMeta: false });
  let parsed;
  try {
    parsed = extractJSON(raw);
  } catch (err) {
    if (opts.zodSchema) {
      // Retry once with error feedback
      const retryRaw = await complete({
        ...opts,
        json: true,
        withMeta: false,
        prompt: `${opts.prompt}\n\nYour previous response was not valid JSON (${err.message}). Return valid JSON only.`,
      });
      parsed = extractJSON(retryRaw);
    } else {
      throw err;
    }
  }

  if (opts.zodSchema) {
    const check = opts.zodSchema.safeParse(parsed);
    if (!check.success) {
      const retryRaw = await complete({
        ...opts,
        json: true,
        withMeta: false,
        prompt: `${opts.prompt}\n\nYour previous JSON failed schema validation: ${check.error.message}. Fix it and return valid JSON only.`,
      });
      const retryParsed = extractJSON(retryRaw);
      return opts.zodSchema.parse(retryParsed);
    }
    return check.data;
  }

  return parsed;
}

/**
 * Structured JSON completion that also reports which provider/model answered.
 * Accepts `schema` (zod) and `override` ({ provider, model } from resolveOverrideFromRequest).
 * Returns `{ data, provider, model }`. One corrective retry on bad JSON or schema failure.
 */
export async function completeStructured({ schema, override = {}, noFailover = false, noRetry = false, ...opts }) {
  const base = {
    ...opts,
    provider: override.provider ?? opts.provider,
    model: override.model ?? opts.model,
    noFailover,
    noRetry,
    json: true,
    withMeta: true,
  };

  let meta = await complete(base);
  let parsed;
  let problem = null;
  try {
    parsed = extractJSON(meta.text);
  } catch (err) {
    problem = `Your previous response was not valid JSON (${err.message}). Return valid JSON only.`;
  }

  if (!problem && schema) {
    const check = schema.safeParse(parsed);
    if (check.success) return { data: check.data, provider: meta.provider, model: meta.model };
    problem = `Your previous JSON failed schema validation: ${check.error.message}. Fix it and return valid JSON only.`;
  } else if (!problem) {
    return { data: parsed, provider: meta.provider, model: meta.model };
  }

  if (noRetry) {
    throw new AIUnavailable(`Structured output validation failed (noRetry enabled): ${problem}`);
  }

  meta = await complete({ ...base, prompt: `${opts.prompt}\n\n${problem}` });
  const retryParsed = extractJSON(meta.text);
  const data = schema ? schema.parse(retryParsed) : retryParsed;
  return { data, provider: meta.provider, model: meta.model };
}

export async function streamComplete({ prompt, system, feature = "tutor", provider, model, maxTokens = 1400, signal, onDelta, userId }) {
  const chain = await buildChain({ feature, provider, model });
  if (!chain.length) throw new AIUnavailable("No AI provider is configured on the server.");

  let lastErr = null;
  for (let i = 0; i < chain.length; i++) {
    const { provider: pId, model: mId } = chain[i];
    if (isCircuitOpen(pId, mId)) continue;
    const fn = PROVIDERS[pId];
    if (typeof fn.stream !== "function") continue;

    const start = Date.now();
    let emitted = false;
    try {
      const text = await fn.stream({
        prompt,
        system,
        model: mId,
        maxTokens,
        signal,
        onDelta: (d) => {
          emitted = true;
          onDelta(d, { provider: pId, model: mId });
        },
      });
      recordSuccess(pId, mId);
      await logAiCall({
        userId,
        feature,
        provider: pId,
        model: mId,
        latencyMs: Date.now() - start,
        outcome: i > 0 ? "failover" : "ok",
      });
      return { text: stripThinkingTags(text), provider: pId, model: mId };
    } catch (err) {
      if (signal?.aborted) throw err;
      lastErr = err;
      recordFailure(pId, mId);
      await logAiCall({
        userId,
        feature,
        provider: pId,
        model: mId,
        latencyMs: Date.now() - start,
        outcome: "error",
      });
      if (emitted) throw err; // Don't switch mid-stream after partial text was sent
    }
  }

  throw lastErr || new AIUnavailable("All configured AI providers are unavailable.");
}

/* ------------------------------------------------------------- live ping */
const pingCache = new Map();

export async function livePing({ force = false, provider: reqProvider, model: reqModel } = {}) {
  const provider = reqProvider || activeProvider();
  // Never send one provider's model id to another (e.g. a Groq model to Gemini).
  const model =
    reqModel ||
    (provider === activeProvider() ? activeModel() : await pickDefaultModel(provider, "chat"));
  const cacheKey = `${provider}:${model}`;
  const cached = pingCache.get(cacheKey);
  if (!force && cached && Date.now() - cached.ts < 20000) {
    return { ...cached.res, cached: true };
  }

  const fn = PROVIDERS[provider];
  if (!fn || !fn.isConfigured()) {
    return { ok: false, provider, model, error: `${provider} is not configured`, latencyMs: 0 };
  }

  const start = Date.now();
  try {
    await fn.complete({ prompt: 'Reply with the single word "ok".', model, maxTokens: 16 });
    const latencyMs = Date.now() - start;
    await updateModelStatus(provider, model, true);
    const res = { ok: true, provider, model, latencyMs };
    pingCache.set(cacheKey, { ts: Date.now(), res });
    return res;
  } catch (err) {
    const latencyMs = Date.now() - start;
    await updateModelStatus(provider, model, false, err.message);
    const res = { ok: false, provider, model, error: err.message, latencyMs };
    pingCache.set(cacheKey, { ts: Date.now(), res });
    return res;
  }
}

/* -------------------------------------------------------- response cache */
export async function withDeterministicCache(namespace, inputObj, fn) {
  const hash = crypto.createHash("sha256").update(JSON.stringify(inputObj)).digest("hex");
  const key = `${namespace}:${hash}`;
  if (mongoose.connection.readyState === 1) {
    try {
      const hit = await AiCache.findOne({ key }).lean();
      if (hit) return hit.value;
    } catch { /* ignore */ }
  }

  const value = await fn();
  if (mongoose.connection.readyState === 1) {
    try {
      await AiCache.findOneAndUpdate({ key }, { $set: { value, createdAt: new Date() } }, { upsert: true });
    } catch { /* ignore */ }
  }
  return value;
}
