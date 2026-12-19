/**
 * Task-based AI routing configuration (Phase 3.6 & 3.15).
 * Hybrid default (Q1=A): Groq for snappy chat/doubts, Gemini for structured JSON.
 */
export const AI_ROUTES = {
  tutor: { primary: "groq", fallback: "gemini", capability: "chat", tokenBudget: 1400 },
  doubts: { primary: "groq", fallback: "gemini", capability: "chat", tokenBudget: 1200 },
  quiz: { primary: "gemini", fallback: "groq", capability: "json", tokenBudget: 2200 },
  planner: { primary: "gemini", fallback: "groq", capability: "json", tokenBudget: 2400 },
  career: { primary: "gemini", fallback: "groq", capability: "json", tokenBudget: 2600 },
  assignments: { primary: "gemini", fallback: "groq", capability: "json", tokenBudget: 2200 },
  assessment: { primary: "gemini", fallback: "groq", capability: "json", tokenBudget: 900 },
  grading: { primary: "gemini", fallback: "groq", capability: "json", tokenBudget: 1400 },
  stt: { primary: "groq", fallback: null, capability: "stt", tokenBudget: 0 },
  tts: { primary: "gemini", fallback: "groq", capability: "tts", tokenBudget: 0 },
  vision: { primary: "gemini", fallback: "groq", capability: "vision", tokenBudget: 2000 },
  notes: { primary: "gemini", fallback: "groq", capability: "json", tokenBudget: 3000 },
  interview: { primary: "gemini", fallback: "groq", capability: "json", tokenBudget: 1600 },
  roadmap: { primary: "gemini", fallback: "groq", capability: "json", tokenBudget: 2400 },
  insight: { primary: "groq", fallback: "gemini", capability: "chat", tokenBudget: 900 },
  moderation: { primary: "groq", fallback: "gemini", capability: "json", tokenBudget: 400 },
};
