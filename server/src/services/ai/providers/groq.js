import { AIUnavailable, postJSON, getJSON } from "../errors.js";

function classifyGroqCapabilities(id) {
  const lower = id.toLowerCase();
  if (/guard|prompt-guard|embed/.test(lower)) return null;
  if (/whisper/.test(lower)) return ["stt"];
  if (/tts|orpheus/.test(lower)) return ["tts"];
  if (/vision|llama-4/.test(lower)) return ["chat", "json", "vision"];
  return ["chat", "json"];
}

export const groqProvider = {
  id: "groq",

  isConfigured() {
    return Boolean(process.env.GROQ_API_KEY);
  },

  async listModels() {
    const key = process.env.GROQ_API_KEY;
    if (!key) return [];
    const data = await getJSON("https://api.groq.com/openai/v1/models", {
      Authorization: `Bearer ${key}`,
    });
    const list = [];
    for (const m of data?.data || []) {
      if (m.active === false) continue;
      const caps = classifyGroqCapabilities(m.id);
      if (!caps) continue;
      list.push({
        provider: "groq",
        id: m.id,
        label: m.id,
        capabilities: caps,
        recommendedFor: caps.includes("chat") ? ["chat"] : caps,
      });
    }
    return list;
  },

  async complete({ prompt, system, json, model, maxTokens = 1400 }) {
    const key = process.env.GROQ_API_KEY;
    if (!key) throw new AIUnavailable("GROQ_API_KEY is not set");
    const messages = [];
    if (system) messages.push({ role: "system", content: system });
    messages.push({ role: "user", content: prompt });

    const data = await postJSON(
      "https://api.groq.com/openai/v1/chat/completions",
      { Authorization: `Bearer ${key}` },
      {
        model: model || "qwen/qwen3.8-27b",
        messages,
        temperature: json ? 0.3 : 0.6,
        max_tokens: maxTokens,
        ...(json ? { response_format: { type: "json_object" } } : {}),
      }
    );
    const choice = data.choices?.[0];
    return {
      text: choice?.message?.content?.trim() || "",
      finishReason: choice?.finish_reason || "stop",
      tokensIn: data.usage?.prompt_tokens,
      tokensOut: data.usage?.completion_tokens,
    };
  },

  async stream({ prompt, system, model, maxTokens = 1400, signal, onDelta }) {
    const key = process.env.GROQ_API_KEY;
    if (!key) throw new AIUnavailable("GROQ_API_KEY is not set");
    const messages = [];
    if (system) messages.push({ role: "system", content: system });
    messages.push({ role: "user", content: prompt });

    const timeoutSignal = AbortSignal.timeout(45000);
    const mergedSignal = signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal;
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model: model || "qwen/qwen3.8-27b",
        messages,
        temperature: 0.6,
        max_tokens: maxTokens,
        stream: true,
      }),
      signal: mergedSignal,
    });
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
        const payload = trimmed.slice(5).trim();
        if (payload === "[DONE]") continue;
        try {
          const parsed = JSON.parse(payload);
          const delta = parsed.choices?.[0]?.delta?.content || "";
          if (delta) {
            full += delta;
            onDelta(delta);
          }
        } catch { /* ignore partial SSE JSON */ }
      }
    }
    return full;
  },
};
