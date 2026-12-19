import { AIUnavailable, postJSON } from "../errors.js";

export const openrouterProvider = {
  id: "openrouter",

  isConfigured() {
    return Boolean(process.env.OPENROUTER_API_KEY);
  },

  async listModels() {
    if (!this.isConfigured()) return [];
    const id = process.env.OPENROUTER_MODEL || "meta-llama/llama-3.3-70b-instruct:free";
    return [
      {
        provider: "openrouter",
        id,
        label: id,
        capabilities: ["chat", "json"],
        recommendedFor: ["chat"],
      },
    ];
  },

  async complete({ prompt, system, json, model, maxTokens = 1400 }) {
    const key = process.env.OPENROUTER_API_KEY;
    if (!key) throw new AIUnavailable("OPENROUTER_API_KEY is not set");
    const messages = [];
    if (system) messages.push({ role: "system", content: system });
    messages.push({ role: "user", content: prompt });

    const data = await postJSON(
      "https://openrouter.ai/api/v1/chat/completions",
      {
        Authorization: `Bearer ${key}`,
        "HTTP-Referer": process.env.CLIENT_URL || "http://localhost:5173",
        "X-Title": "EduMind AI",
      },
      {
        model: model || process.env.OPENROUTER_MODEL || "meta-llama/llama-3.3-70b-instruct:free",
        messages,
        temperature: json ? 0.3 : 0.6,
        max_tokens: maxTokens,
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

  async stream({ prompt, system, model, maxTokens = 1400, onDelta }) {
    const res = await this.complete({ prompt, system, model, maxTokens, json: false });
    if (res.text) onDelta(res.text);
    return res.text;
  },
};
