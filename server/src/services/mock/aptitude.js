import { z } from "zod";
import { completeStructured } from "../ai.js";

/**
 * Deterministic, seeded quantitative aptitude generators (Phase 7M.2, Q24=A).
 * Every answerKey is computed in code — zero AI hallucination risk.
 */

function createRng(seed) {
  let state = (seed >>> 0) || 1;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function randInt(rand, min, max) {
  return min + Math.floor(rand() * (max - min + 1));
}

function buildOptions(rand, correctVal, distractors, format = (v) => String(v)) {
  const seen = new Set([format(correctVal)]);
  const pool = [format(correctVal)];

  for (const d of distractors) {
    const s = format(d);
    if (!seen.has(s)) {
      seen.add(s);
      pool.push(s);
    }
    if (pool.length === 4) break;
  }

  let offset = 1;
  while (pool.length < 4) {
    const candidate = format(typeof correctVal === "number" ? correctVal + offset : `${correctVal} (${offset})`);
    if (!seen.has(candidate)) {
      seen.add(candidate);
      pool.push(candidate);
    }
    offset = offset > 0 ? -offset : -offset + 1;
  }

  // Fisher-Yates shuffle
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const answerIndex = pool.indexOf(format(correctVal));
  return { options: pool, answerIndex };
}

const GENERATORS = [
  function genPercentage(rand, difficulty) {
    const base = randInt(rand, 4, 25) * 20;
    const pct = difficulty === "Hard" ? randInt(rand, 12, 38) : randInt(rand, 1, 6) * 5;
    const ans = Number(((base * pct) / 100).toFixed(2));
    const { options, answerIndex } = buildOptions(rand, ans, [ans + 5, ans - 5, Number((ans * 1.1).toFixed(2))]);
    return {
      kind: "quant",
      topicId: "quant-percentages",
      difficulty,
      prompt: `What is ${pct}% of ${base}?`,
      options,
      answerKey: answerIndex,
      explanation: `${pct}% of ${base} = (${pct} / 100) × ${base} = ${ans}.`,
    };
  },

  function genRatio(rand, difficulty) {
    const a = randInt(rand, 2, 7);
    const b = randInt(rand, 3, 9);
    const mult = difficulty === "Easy" ? randInt(rand, 4, 10) : randInt(rand, 8, 20);
    const total = (a + b) * mult;
    const ans = a * mult;
    const { options, answerIndex } = buildOptions(rand, ans, [b * mult, ans + mult, ans - mult]);
    return {
      kind: "quant",
      topicId: "quant-ratios",
      difficulty,
      prompt: `Two quantities are in the ratio ${a}:${b} and their sum is ${total}. What is the first quantity?`,
      options,
      answerKey: answerIndex,
      explanation: `Total parts = ${a} + ${b} = ${a + b}. Each part = ${total}/${a + b} = ${mult}. First quantity = ${a} × ${mult} = ${ans}.`,
    };
  },

  function genProfitLoss(rand, difficulty) {
    const cp = randInt(rand, 5, 25) * 40;
    const pct = difficulty === "Hard" ? randInt(rand, 12, 28) : randInt(rand, 2, 6) * 5;
    const sp = Number((cp * (1 + pct / 100)).toFixed(2));
    const { options, answerIndex } = buildOptions(rand, sp, [sp + 20, sp - 20, cp + pct]);
    return {
      kind: "quant",
      topicId: "quant-profit-loss",
      difficulty,
      prompt: `An item bought for ${cp} is sold at a ${pct}% profit. What is the selling price?`,
      options,
      answerKey: answerIndex,
      explanation: `SP = CP × (1 + ${pct}/100) = ${cp} × ${(1 + pct / 100).toFixed(2)} = ${sp}.`,
    };
  },

  function genTimeWork(rand, difficulty) {
    const a = randInt(rand, 2, 5) * 3; // e.g. 6, 9, 12, 15
    const b = a * 2;
    // 1/a + 1/b = 3/(2a) -> days = 2a/3
    const ans = (2 * a) / 3;
    const { options, answerIndex } = buildOptions(rand, ans, [ans + 2, ans - 1, a + b]);
    return {
      kind: "quant",
      topicId: "quant-time-work",
      difficulty,
      prompt: `A can complete a task in ${a} days and B can complete it in ${b} days. Working together, how many days will they take?`,
      options,
      answerKey: answerIndex,
      explanation: `Combined rate = 1/${a} + 1/${b} = 3/${b} per day, so time = ${b}/3 = ${ans} days.`,
    };
  },

  function genSpeedDistance(rand, difficulty) {
    const speed = randInt(rand, 4, 12) * 10; // km/h
    const hours = difficulty === "Hard" ? 2.5 : randInt(rand, 2, 6);
    const dist = speed * hours;
    const { options, answerIndex } = buildOptions(rand, dist, [dist + 20, dist - 20, speed + hours]);
    return {
      kind: "quant",
      topicId: "quant-speed-distance",
      difficulty,
      prompt: `A train travels at ${speed} km/h for ${hours} hours. How many km does it cover?`,
      options,
      answerKey: answerIndex,
      explanation: `Distance = Speed × Time = ${speed} × ${hours} = ${dist} km.`,
    };
  },

  function genSimpleInterest(rand, difficulty) {
    const p = randInt(rand, 5, 20) * 500;
    const r = difficulty === "Hard" ? randInt(rand, 6, 14) : randInt(rand, 2, 5) * 2;
    const t = randInt(rand, 2, 5);
    const si = (p * r * t) / 100;
    const { options, answerIndex } = buildOptions(rand, si, [si + 100, si - 100, si * 2]);
    return {
      kind: "quant",
      topicId: "quant-interest",
      difficulty,
      prompt: `Find the simple interest on ${p} at ${r}% per annum for ${t} years.`,
      options,
      answerKey: answerIndex,
      explanation: `SI = (P × R × T) / 100 = (${p} × ${r} × ${t}) / 100 = ${si}.`,
    };
  },

  function genAverage(rand, difficulty) {
    const n = difficulty === "Hard" ? 5 : 4;
    const start = randInt(rand, 10, 40);
    const step = randInt(rand, 2, 6);
    const nums = Array.from({ length: n }, (_, i) => start + i * step);
    const sum = nums.reduce((s, v) => s + v, 0);
    const avg = sum / n;
    const { options, answerIndex } = buildOptions(rand, avg, [avg + step, avg - step, avg + 1]);
    return {
      kind: "quant",
      topicId: "quant-averages",
      difficulty,
      prompt: `What is the average of ${nums.join(", ")}?`,
      options,
      answerKey: answerIndex,
      explanation: `Sum = ${sum}, Count = ${n}, Average = ${sum}/${n} = ${avg}.`,
    };
  },

  function genNumberSeries(rand, difficulty) {
    const start = randInt(rand, 2, 12);
    const d1 = randInt(rand, 2, 5);
    const inc = difficulty === "Hard" ? randInt(rand, 2, 4) : 0;
    const seq = [start];
    for (let i = 0; i < 4; i++) {
      seq.push(seq[seq.length - 1] + d1 + i * inc);
    }
    const nextVal = seq[seq.length - 1] + d1 + 4 * inc;
    const { options, answerIndex } = buildOptions(rand, nextVal, [nextVal + 2, nextVal - 2, nextVal + d1]);
    return {
      kind: "quant",
      topicId: "quant-series",
      difficulty,
      prompt: `Find the next number in the series: ${seq.join(", ")}, ?`,
      options,
      answerKey: answerIndex,
      explanation:
        inc === 0
          ? `Constant difference of +${d1}, so ${seq[seq.length - 1]} + ${d1} = ${nextVal}.`
          : `Differences increase by +${inc} each step (+${d1}, +${d1 + inc}, ...), giving ${nextVal}.`,
    };
  },

  function genPermutations(rand, difficulty) {
    const n = difficulty === "Hard" ? randInt(rand, 5, 7) : randInt(rand, 4, 5);
    const r = 2;
    const ans = n * (n - 1); // nP2
    const { options, answerIndex } = buildOptions(rand, ans, [(n * (n - 1)) / 2, n * n, ans + n]);
    return {
      kind: "quant",
      topicId: "quant-permutations",
      difficulty,
      prompt: `In how many ways can ${r} distinct prizes be awarded to ${n} students (at most one prize per student)?`,
      options,
      answerKey: answerIndex,
      explanation: `P(${n}, ${r}) = ${n} × ${n - 1} = ${ans}.`,
    };
  },
];

export function generateQuantAptitude({ count = 10, difficulty = "Medium", seed = Date.now() }) {
  const rand = createRng(seed);
  const items = [];
  for (let i = 0; i < count; i++) {
    const gen = GENERATORS[i % GENERATORS.length];
    items.push(gen(rand, difficulty));
  }
  return items;
}

const verbalLogicalGenSchema = z.object({
  items: z.array(
    z.object({
      kind: z.enum(["verbal", "logical"]),
      topicId: z.string().min(1).max(80),
      prompt: z.string().min(10).max(600),
      options: z.array(z.string().min(1).max(200)).length(4),
      answerIndex: z.number().int().min(0).max(3),
      explanation: z.string().min(5).max(400),
    })
  ),
});

const verifySolveSchema = z.object({
  answerIndex: z.number().int().min(0).max(3),
});

/**
 * Generates verbal & logical aptitude MCQs and runs an independent verification pass;
 * any item whose verifier answerIndex disagrees is discarded (Phase 7M.2).
 */
export async function generateVerifiedVerbalLogical({ count = 3, difficulty = "Medium", override }) {
  const genRes = await completeStructured({
    feature: "quiz",
    system: `Generate ${count} ${difficulty}-difficulty verbal reasoning and logical deduction MCQs.
Return JSON: { "items": [{ "kind": "verbal"|"logical", "topicId": "verbal-..."|"logical-...", "prompt": "...", "options": ["...","...","...","..."], "answerIndex": 0..3, "explanation": "..." }] }.`,
    prompt: `Create ${count} unambiguous ${difficulty} verbal/logical aptitude questions.`,
    schema: verbalLogicalGenSchema,
    override,
  });

  const verified = [];
  for (const item of genRes.data.items.slice(0, count)) {
    try {
      const check = await completeStructured({
        feature: "quiz",
        system: `Solve this MCQ independently and return ONLY { "answerIndex": 0..3 }.`,
        prompt: `${item.prompt}\nOptions:\n${item.options.map((o, idx) => `${idx}: ${o}`).join("\n")}`,
        schema: verifySolveSchema,
        override,
      });
      if (check.data.answerIndex === item.answerIndex) {
        verified.push({
          kind: item.kind,
          topicId: item.topicId,
          difficulty,
          prompt: item.prompt,
          options: item.options,
          answerKey: item.answerIndex,
          explanation: item.explanation,
        });
      }
    } catch {
      // Discard unverified item
    }
  }
  return verified;
}
