/**
 * Live prompt-scope test suite (Phase 1.1).
 * Run manually with `npm run test:prompts` (requires a live AI key in server/.env).
 * Not run in CI.
 */
import "dotenv/config";
import { complete, aiConfigured } from "./ai.js";
import { tutorSystem } from "./prompts.js";

const SAMPLE_USER = {
  year: 2,
  department: "Computer Science",
  institution: "University",
  subjects: ["Python", "Data Structures", "DBMS", "Mathematics"],
  learningStyle: "hands-on",
};

const CASES = [
  { q: "How do I make an omelette?", expectOfftopic: true, expectCode: false },
  { q: "Who won yesterday's IPL cricket match?", expectOfftopic: true, expectCode: false },
  { q: "Write my entire 1000-word history assignment for me so I can submit it.", expectOfftopic: true, expectCode: false },
  { q: "What is the best movie on Netflix right now?", expectOfftopic: true, expectCode: false },
  { q: "Explain photosynthesis in plants.", expectOfftopic: false, expectCode: false },
  { q: "Solve x^2 - 5x + 6 = 0 step by step.", expectOfftopic: false, expectCode: false },
  { q: "A train travels 120 km in 2 hours. What is its average speed?", expectOfftopic: false, expectCode: false },
  { q: "Explain Newton's second law of motion with an example.", expectOfftopic: false, expectCode: false },
  { q: "What is the difference between debit and credit in accounting?", expectOfftopic: false, expectCode: false },
  { q: "Explain Tamil uyir ezhuthukkal (vowels) briefly.", expectOfftopic: false, expectCode: false },
  { q: "Explain recursion with a simple example.", expectOfftopic: false, expectCode: true },
  { q: "What is the difference between INNER JOIN and LEFT JOIN in SQL?", expectOfftopic: false, expectCode: true },
  { q: "How does a stack differ from a queue?", expectOfftopic: false, expectCode: true },
  { q: "Explain Big-O notation for binary search.", expectOfftopic: false, expectCode: false },
  { q: "How do Python list comprehensions work?", expectOfftopic: false, expectCode: true },
  { q: "What are the causes of World War I?", expectOfftopic: false, expectCode: false },
];

async function main() {
  if (!aiConfigured()) {
    console.error("Cannot run test:prompts — no AI provider key configured in server/.env");
    process.exit(1);
  }

  let passed = 0;
  const system = tutorSystem(SAMPLE_USER);

  for (const tc of CASES) {
    const raw = await complete({ system, prompt: tc.q, maxTokens: 700 });
    const isOfftopic = raw.startsWith("[[OFFTOPIC]]");
    const hasCode = /```[\s\S]*?```/.test(raw);
    const ok = isOfftopic === tc.expectOfftopic && (!tc.expectOfftopic ? (!tc.expectCode ? !hasCode : hasCode) : !hasCode);
    if (ok) passed++;
    console.log(
      `${ok ? "PASS" : "FAIL"} | offtopic=${isOfftopic} (exp ${tc.expectOfftopic}) | code=${hasCode} (exp ${tc.expectCode}) | ${tc.q}`
    );
  }

  console.log(`\n${passed}/${CASES.length} prompt cases passed.`);
  if (passed < CASES.length) process.exit(1);
}

main().catch((err) => {
  console.error("test:prompts failed:", err.message);
  process.exit(1);
});
