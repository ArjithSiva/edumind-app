import { AIUnavailable, postJSON, getJSON } from "../errors.js";

function classifyGeminiCapabilities(id, methods = []) {
  const lower = id.toLowerCase();
  if (/embedding|aqa|veo|imagen|robotics|computer-use|native-audio|transcribe/.test(lower)) {
    return null;
  }
  if (/tts/.test(lower)) return ["tts"];
  if (!methods.includes("generateContent")) return null;
  return ["chat", "json", "vision", "pdf"];
}

export const geminiProvider = {
  id: "gemini",

  isConfigured() {
    return Boolean(process.env.GEMINI_API_KEY);
  },

  async listModels() {
    const key = process.env.GEMINI_API_KEY;
    if (!key) return [];
    const out = [];
    let pageToken = "";
    for (let page = 0; page < 5; page++) {
      const qs = new URLSearchParams({ pageSize: "100", ...(pageToken ? { pageToken } : {}) });
      const data = await getJSON(`https://generativelanguage.googleapis.com/v1beta/models?${qs}`, {
        "x-goog-api-key": key,
      });
      for (const m of data?.models || []) {
        const id = String(m.name || "").replace(/^models\//, "");
        const caps = classifyGeminiCapabilities(id, m.supportedGenerationMethods || []);
        if (!caps) continue;
        out.push({
          provider: "gemini",
          id,
          label: m.displayName || id,
          capabilities: caps,
          recommendedFor: caps.includes("json") ? ["json", "chat"] : caps,
        });
      }
      if (!data?.nextPageToken) break;
      pageToken = data.nextPageToken;
    }
    return out;
  },

  async complete({ prompt, system, json, model, responseSchema, maxTokens = 1400 }) {
    const key = process.env.GEMINI_API_KEY;
    if (!key) throw new AIUnavailable("GEMINI_API_KEY is not set");
    const modelId = model || "gemini-flash-lite-latest";

    const data = await postJSON(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelId)}:generateContent`,
      { "x-goog-api-key": key },
      {
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
        generationConfig: {
          temperature: json ? 0.3 : 0.6,
          maxOutputTokens: maxTokens,
          ...(json ? { responseMimeType: "application/json" } : {}),
          ...(json && responseSchema ? { responseSchema } : {}),
        },
      }
    );
    const candidate = data.candidates?.[0];
    return {
      text: candidate?.content?.parts?.map((p) => p.text).join("").trim() || "",
      finishReason: candidate?.finishReason || "STOP",
      tokensIn: data.usageMetadata?.promptTokenCount,
      tokensOut: data.usageMetadata?.candidatesTokenCount,
    };
  },

  async stream({ prompt, system, model, maxTokens = 1400, signal, onDelta }) {
    const key = process.env.GEMINI_API_KEY;
    if (!key) throw new AIUnavailable("GEMINI_API_KEY is not set");
    const modelId = model || "gemini-flash-lite-latest";

    const timeoutSignal = AbortSignal.timeout(45000);
    const mergedSignal = signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal;
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelId)}:streamGenerateContent?alt=sse`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
          generationConfig: { temperature: 0.6, maxOutputTokens: maxTokens },
        }),
        signal: mergedSignal,
      }
    );
    if (!res.ok) {
      const txt = await res.text();
      throw new AIUnavailable(`${res.status} ${txt.slice(0, 300)}`);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let full = "";

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith("data:")) continue;
        try {
          const parsed = JSON.parse(trimmed.slice(5).trim());
          const delta = parsed.candidates?.[0]?.content?.parts?.map((p) => p.text).join("") || "";
          if (delta) {
            full += delta;
            onDelta(delta);
          }
        } catch { /* ignore partial SSE chunk */ }
      }
    }
    return full;
  },
};
