import mongoose from "mongoose";
import { ModelCatalog } from "../../models/index.js";
import { groqProvider } from "./providers/groq.js";
import { geminiProvider } from "./providers/gemini.js";
import { openrouterProvider } from "./providers/openrouter.js";
import { mockProvider } from "./providers/mock.js";

export const PROVIDERS = {
  groq: groqProvider,
  gemini: geminiProvider,
  openrouter: openrouterProvider,
  mock: mockProvider,
};

// Preferred default order hints only — ignored if a model is not in the live catalog.
const PREFERRED_HINTS = {
  groq: ["qwen/qwen3.8-27b", "openai/gpt-oss-120b", "openai/gpt-oss-20b"],
  gemini: ["gemini-flash-lite-latest", "gemini-flash-latest", "gemini-3.8-flash", "gemini-3.5-flash-lite"],
  openrouter: ["meta-llama/llama-3.3-70b-instruct:free"],
  mock: ["mock-1"],
};

const CATALOG_TTL_MS = 60 * 60 * 1000;
const NEW_BADGE_MS = 14 * 86400 * 1000;

let memCatalog = { models: [], fetchedAt: 0 };

function withIsNew(entry) {
  const seen = entry.firstSeenAt ? new Date(entry.firstSeenAt).getTime() : Date.now();
  return {
    provider: entry.provider,
    id: entry.id,
    label: entry.label,
    capabilities: entry.capabilities || ["chat"],
    recommendedFor: entry.recommendedFor || ["chat"],
    status: entry.status || "untested",
    lastChecked: entry.lastChecked || null,
    lastError: entry.lastError || null,
    isNew: Date.now() - seen < NEW_BADGE_MS,
  };
}

export async function getCatalog({ forceRefresh = false, capability = null } = {}) {
  const now = Date.now();

  if (!forceRefresh && memCatalog.models.length && now - memCatalog.fetchedAt < CATALOG_TTL_MS) {
    return filterByCapability(memCatalog.models.map(withIsNew), capability);
  }

  // Try warming from Mongo before hitting external APIs on cold start
  let prevDoc = null;
  if (mongoose.connection.readyState === 1) {
    try {
      prevDoc = await ModelCatalog.findOne({ key: "default" }).lean();
      if (!forceRefresh && prevDoc?.models?.length && now - new Date(prevDoc.fetchedAt).getTime() < CATALOG_TTL_MS) {
        memCatalog = { models: prevDoc.models, fetchedAt: new Date(prevDoc.fetchedAt).getTime() };
        return filterByCapability(memCatalog.models.map(withIsNew), capability);
      }
    } catch { /* ignore */ }
  }

  const prevMap = new Map((prevDoc?.models || memCatalog.models).map((m) => [`${m.provider}:${m.id}`, m]));

  // Fetch live lists from all configured providers
  const results = await Promise.allSettled(
    Object.values(PROVIDERS)
      .filter((p) => p.isConfigured())
      .map((p) => p.listModels())
  );

  const freshRaw = [];
  for (const r of results) {
    if (r.status === "fulfilled" && Array.isArray(r.value)) {
      freshRaw.push(...r.value);
    }
  }

  const nextKeys = new Set();
  const merged = freshRaw.map((m) => {
    const key = `${m.provider}:${m.id}`;
    nextKeys.add(key);
    const old = prevMap.get(key);
    return {
      ...m,
      status: old?.status || "untested",
      lastChecked: old?.lastChecked || null,
      lastError: old?.lastError || null,
      firstSeenAt: old?.firstSeenAt || new Date(),
    };
  });

  // Log removed models (Phase 3.3)
  for (const [key] of prevMap) {
    if (!nextKeys.has(key)) {
      console.info(`[catalog] model removed from live provider: ${key}`);
    }
  }

  memCatalog = { models: merged, fetchedAt: now };

  if (mongoose.connection.readyState === 1) {
    try {
      await ModelCatalog.findOneAndUpdate(
        { key: "default" },
        { $set: { models: merged, fetchedAt: new Date(now) } },
        { upsert: true }
      );
    } catch { /* ignore */ }
  }

  return filterByCapability(merged.map(withIsNew), capability);
}

function filterByCapability(models, capability) {
  if (!capability) return models;
  return models.filter((m) => m.capabilities?.includes(capability));
}

export async function pickDefaultModel(providerId, capability = "chat") {
  const catalog = await getCatalog({ capability });
  const ofProvider = catalog.filter((m) => m.provider === providerId);
  if (!ofProvider.length) return PREFERRED_HINTS[providerId]?.[0] || null;
  for (const hint of PREFERRED_HINTS[providerId] || []) {
    if (ofProvider.some((m) => m.id === hint)) return hint;
  }
  return ofProvider[0].id;
}

export async function isModelInCatalog(providerId, modelId) {
  if (!providerId || !modelId) return false;
  const catalog = await getCatalog();
  return catalog.some((m) => m.provider === providerId && m.id === modelId);
}

export async function updateModelStatus(providerId, modelId, ok, errorMsg = null) {
  const now = new Date();
  const status = ok ? "verified" : "failing";
  memCatalog.models = memCatalog.models.map((m) =>
    m.provider === providerId && m.id === modelId
      ? { ...m, status, lastChecked: now, lastError: ok ? null : errorMsg }
      : m
  );
  if (mongoose.connection.readyState === 1) {
    try {
      await ModelCatalog.updateOne(
        { key: "default", "models.provider": providerId, "models.id": modelId },
        {
          $set: {
            "models.$.status": status,
            "models.$.lastChecked": now,
            "models.$.lastError": ok ? null : errorMsg,
          },
        }
      );
    } catch { /* ignore */ }
  }
}
