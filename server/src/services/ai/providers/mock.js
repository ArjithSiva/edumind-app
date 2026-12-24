import { AIUnavailable } from "../errors.js";

export const mockProvider = {
  id: "mock",

  isConfigured() {
    return process.env.AI_PROVIDER === "mock";
  },

  async listModels() {
    if (process.env.AI_PROVIDER !== "mock") return [];
    return [
      {
        provider: "mock",
        id: "mock-1",
        label: "Mock Model",
        capabilities: ["chat", "json", "vision", "pdf", "stt", "tts"],
        recommendedFor: ["chat", "json"],
      },
    ];
  },

  async complete({ prompt, json }) {
    const latency = Number(process.env.MOCK_AI_LATENCY_MS) || 0;
    if (latency > 0) await new Promise((r) => setTimeout(r, latency));
    const failRate = Number(process.env.MOCK_AI_FAIL_RATE) || 0;
    if (failRate > 0 && Math.random() < failRate) {
      throw new AIUnavailable("Simulated mock AI failure");
    }

    if (!json) {
      return {
        text: "Here is a concise, deterministic mock explanation for your study question.\n\n- Key idea: break the problem into smaller parts.\n- Common mistake: skipping the base case or boundary check.",
        finishReason: "stop",
      };
    }

    const p = String(prompt || "").toLowerCase();
    if (p.includes("multiple-choice questions")) {
      return {
        text: JSON.stringify({
          questions: [
            { q: "Mock question 1: Which approach breaks a problem into subproblems?", options: ["Recursion", "Looping only", "Hardcoding", "Skipping"], answerIndex: 0, explanation: "Recursion solves smaller subproblems." },
            { q: "Mock question 2: What stops infinite recursion?", options: ["Print statement", "Base case", "Global variable", "Comment"], answerIndex: 1, explanation: "A base case terminates recursion." },
            { q: "Mock question 3: Which structure is LIFO?", options: ["Queue", "Stack", "Graph", "Heap"], answerIndex: 1, explanation: "A stack is Last-In, First-Out." },
          ],
        }),
        finishReason: "stop",
      };
    }
    if (p.includes("study plan")) {
      return {
        text: JSON.stringify({
          tasks: [
            { title: "Mock: Review weak topic", subject: "General", topic: "Revision", dayOffset: 0, durationMinutes: 45, priority: 1, note: "Mock scheduled task", resources: [] },
          ],
        }),
        finishReason: "stop",
      };
    }
    if (p.includes("career guidance")) {
      return {
        text: JSON.stringify({
          recommendations: [
            { role: "Software Engineer", match: 82, why: "Mock recommendation.", skillsToLearn: ["Data Structures"], firstSteps: ["Build a small API"], resources: [], certifications: [] },
          ],
        }),
        finishReason: "stop",
      };
    }
    if (p.includes("grade a student")) {
      return {
        text: JSON.stringify({ score: 80, feedback: "Mock grading feedback.", strengths: ["Clear structure"], improvements: ["Add edge cases"] }),
        finishReason: "stop",
      };
    }
    return {
      text: JSON.stringify({ topic: "Mock Study Topic", subject: "General", reason: "Mock suggestion." }),
      finishReason: "stop",
    };
  },

  async stream({ prompt, onDelta }) {
    const res = await this.complete({ prompt, json: false });
    for (const chunk of res.text.split(" ")) {
      onDelta(chunk + " ");
    }
    return res.text;
  },
};
