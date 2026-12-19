/**
 * Every prompt the app sends lives here, so tone stays consistent and you
 * can tune the product's voice in one file.
 *
 * `learner` is the req.user document — prompts are personalised with the
 * student's year, subjects and learning style, which is what makes this
 * "personalized learning" rather than a chat wrapper.
 */

export function learnerContext(user, extra = {}) {
  const streamPart = user.stream ? `${user.stream} stream` : "";
  const progPart = user.programme || user.department || "general";
  const bits = [
    `Year/Level ${user.year || 1} learner (${[streamPart, progPart].filter(Boolean).join(", ")})`,
    `subjects: ${(user.subjects || []).join(", ") || "General"}`,
    `prefers ${user.learningStyle || "mixed"} explanations`,
  ];
  if (extra.weakTopics?.length) bits.push(`currently weak at: ${extra.weakTopics.join(", ")}`);
  if (extra.focusSubject) bits.push(`has explicitly scoped this question to subject "${extra.focusSubject}"${extra.focusTopic ? `, topic "${extra.focusTopic}"` : ""} — answer strictly within that scope`);
  return bits.join("; ");
}

/** Cheap keyword match against a question/title — same technique used by
 *  fallbackTutorAnswer below, reused so both the AI path and the offline
 *  path can attach the same safe, curated resources for the same topic
 *  instead of the AI guessing at (and possibly inventing) a link inline.
 *  Returns null when nothing matches, so irrelevant messages get no
 *  resources block rather than a generic one bolted on regardless. */
export function detectTopicKeyword(text) {
  const s = String(text || "").toLowerCase();
  if (/recurs|factorial|fibonacci|base case/.test(s)) return "recursion";
  if (/dynamic programming|\bdp\b|memoiz/.test(s)) return "dynamic programming";
  if (/\bgraph\b|\bbfs\b|\bdfs\b|dijkstra/.test(s)) return "graph";
  if (/\btree\b|binary tree|\bbst\b/.test(s)) return "tree";
  if (/stack|queue|deque/.test(s)) return "stack";
  if (/big-?o|complexity\b|asymptotic/.test(s)) return "big-o";
  if (/\bjoin\b|\bsql\b|dbms|inner join|left join|normalization/.test(s)) return "sql";
  if (/react|javascript|\bjs\b|\bhtml\b|\bcss\b|frontend|front-end|node\.?js/.test(s)) return "web development";
  if (/\bpython\b|django|flask|numpy|pandas/.test(s)) return "python";
  if (/operating system|\bos\b\W|process|thread|deadlock|scheduling algorithm|semaphore/.test(s)) return "operating systems";
  if (/network|\btcp\b|\budp\b|\bhttp\b|osi model|routing|subnet/.test(s)) return "networks";
  if (/machine learning|neural|regression|classification|\bml\b/.test(s)) return "machine learning";
  if (/aptitude|profit and loss|time and work|percentage problem/.test(s)) return "aptitude";
  if (/loop|for |while|iterat|range\(/.test(s)) return "loop";
  return null;
}

const SCOPE_AND_CODE_RULES = `
Scope & formatting rules:
- You ONLY answer study, learning, academic, exam-preparation, or career-skill questions.
- If the question is off-topic (e.g. cooking/recipes, celebrity gossip, sports scores, entertainment, or asking you to complete an entire assignment without learning), start your reply with the exact marker [[OFFTOPIC]] followed by ONE polite sentence declining and suggesting a study topic from the learner's subjects. Do not include code or examples for off-topic replies.
- Include a short runnable code example ONLY when the question is about programming, computer science, software engineering, SQL/databases, or electronics/embedded code. For mathematics, physics, chemistry, biology, commerce, aptitude, languages, or humanities, use worked steps, formulas, tables, or text diagrams instead — NEVER invent code for non-programming subjects.
- Be adaptive in length: keep simple questions concise; use clear bullets or steps for multi-part concepts. Never apologise for being an AI. Do not add URLs or resource lists — the app attaches verified resources separately.`.trim();

export function isLikelyJunkQuestion(text) {
  const s = String(text || "").trim();
  if (s.length < 3) return true;
  if (!/[a-zA-Z0-9\u0B80-\u0BFF]/.test(s)) return true; // punctuation/emoji only
  return false;
}

export const tutorSystem = (user, extra) => `
You are the AI Tutor inside EduMind AI, a personalized learning platform.
The learner is a ${learnerContext(user, extra)}.

When answering an on-topic study question, cover:
1. A clear plain-English definition or core idea.
2. How it works step by step (with worked steps, formulas, or a code block only if the topic is programming/CS).
3. One brief note on the most common mistake students make with this.
If the learner is weak at a topic you touch, connect the explanation back to it.

${SCOPE_AND_CODE_RULES}
`.trim();

const RESOURCE_RULES = `Only set "url" when it is a stable, canonical link you are completely certain is correct (an official docs homepage, a LeetCode tag page such as https://leetcode.com/tag/recursion/, MDN, W3Schools) — otherwise set "url" to null and rely on "searchQuery" instead. Never invent a specific course, certificate, or article URL. "kind" must be one of: docs, tutorial, course, practice, video, article.`;

export const quizPrompt = (topic, difficulty, count, user, questionType = "mcq") => {
  if (questionType === "true-false") {
    return `
Write ${count} True/False questions on "${topic}" at ${difficulty} difficulty for a ${learnerContext(user)}.

Return ONLY a JSON object of this exact shape, with no preamble and no markdown fences:
{"questions":[{"kind":"true-false","q":"statement to evaluate","options":["True","False"],"answerIndex":0,"explanation":"one sentence explaining why"}]}
`.trim();
  }
  if (questionType === "numerical") {
    return `
Write ${count} numerical-answer questions on "${topic}" at ${difficulty} difficulty for a ${learnerContext(user)}.

Return ONLY a JSON object of this exact shape, with no preamble and no markdown fences:
{"questions":[{"kind":"numerical","q":"problem statement with units if applicable","correctText":"42","explanation":"one sentence showing the calculation"}]}

Requirements:
- "correctText" must be a concise number or numeric string (e.g. "42", "3.14", "12.5").
`.trim();
  }
  if (questionType === "assertion-reason") {
    return `
Write ${count} Assertion-Reason questions on "${topic}" at ${difficulty} difficulty for a ${learnerContext(user)}.

Return ONLY a JSON object of this exact shape, with no preamble and no markdown fences:
{"questions":[{"kind":"assertion-reason","q":"Assertion (A): ...\\nReason (R): ...","options":["Both A and R are true, and R is the correct explanation of A","Both A and R are true, but R is NOT the correct explanation of A","A is true, but R is false","A is false, but R is true"],"answerIndex":0,"explanation":"one sentence explaining why"}]}
`.trim();
  }
  return `
Write ${count} multiple-choice questions on "${topic}" at ${difficulty} difficulty
for a ${learnerContext(user)}.

Return ONLY a JSON object of this exact shape, with no preamble and no markdown fences:
{"questions":[{"kind":"mcq","q":"question text","options":["a","b","c","d"],"answerIndex":0,"explanation":"one sentence on why that option is correct"}]}

Requirements:
- Exactly 4 options per question.
- answerIndex is the 0-based index of the correct option.
- Wrong options must be plausible misconceptions, not obviously silly.
- Where the topic is code, include a small snippet inside the question text.
`.trim();
};

export const gradingPrompt = (assignment, submissionText) => `
Grade a student's submission against this assignment's brief and marking scheme.

--- Assignment ---
${assignment.content}

--- Student's submission ---
${submissionText}
--- end submission ---

Return ONLY this JSON, no fences or preamble:
{"score":78,"feedback":"two to three sentences of overall, specific feedback","strengths":["...","..."],"improvements":["...","..."]}

score is 0-100, weighted the way the marking scheme above weights it. Be
honest and specific — cite what the submission actually did or missed, don't
inflate the score to be encouraging, and don't give a perfect score unless
the submission genuinely earns it.
`.trim();

export const suggestTopicPrompt = (user, weakTopics, kind) => `
Suggest ONE specific, well-scoped ${kind} topic for a ${learnerContext(user, { weakTopics })}.

${weakTopics.length
    ? `They are weakest on: ${weakTopics.join(", ")}. Prefer one of these, phrased more specifically than the raw topic name — e.g. "SQL joins" becomes "SQL: writing correct multi-table JOIN queries".`
    : `No weak-topic data yet — pick something foundational and useful from their subjects: ${user.subjects.join(", ")}.`}

Return ONLY this JSON, no fences or preamble:
{"topic":"...","subject":"...","reason":"one short sentence on why this topic, tied to their data"}
`.trim();

export const plannerPrompt = (user, weakTopics, days) => `
Build a ${days}-day study plan for a ${learnerContext(user, { weakTopics })}.
They can study about ${user.dailyTargetMinutes} minutes a day.

Weak topics, hardest first: ${weakTopics.length ? weakTopics.join(", ") : "none recorded yet"}.

Put the weakest topics earliest and give them more time. Mix in one revision
block and one mixed-practice block.

Return ONLY this JSON, no fences or preamble:
{"tasks":[{"title":"...","subject":"...","topic":"...","dayOffset":0,"durationMinutes":45,"priority":1,"note":"one line on why this is scheduled here","resources":[{"name":"...","provider":"...","kind":"tutorial","url":null,"searchQuery":"..."}]}]}

dayOffset 0 means today. priority 1 is highest, 3 lowest. Only fill "resources"
(1-2 items) for tasks built around a weak topic — leave it as an empty array
for routine practice/revision blocks, so recommendations stay tied to what the
student actually struggles with. ${RESOURCE_RULES}
`.trim();

export const careerPrompt = (user, interests, strengths, perf) => `
Give career guidance to a ${learnerContext(user)}.
Stated interests: ${interests.join(", ") || "not specified"}.
Self-declared strengths: ${strengths.join(", ") || "not specified"}.
Measured quiz performance by subject: ${perf.map((p) => `${p.subject} ${p.average}%`).join(", ") || "no attempts yet"}.

Suggest 4 realistic career or academic pathways suited to this learner's stream (${user.stream || "general"}), grounded in the performance data above rather than generic advice.

Return ONLY this JSON, no fences or preamble:
{"recommendations":[{"role":"...","match":85,"why":"two sentences tied to their actual data","skillsToLearn":["...","...","..."],"firstSteps":["...","...","..."],"resources":[{"name":"...","provider":"...","kind":"course","url":null,"searchQuery":"..."}],"certifications":[{"name":"...","provider":"Coursera|Microsoft|Meta|Google|AWS|IBM"}]}]}

match is 0-100. firstSteps must be things they can start this month. Fill
"resources" (2-3 items per role) with a mix of courses/certifications,
technologies to learn, practice-problem sets, or project ideas relevant to
that specific role. Fill "certifications" (1-2 items per role) with real,
well-known industry certifications from major platforms — Coursera, Microsoft,
Meta, Google, AWS, or IBM — naming the certification and which of those
providers it's from; never include a "url" for these, the app links to the
provider's real site itself. ${RESOURCE_RULES}
`.trim();

export const assignmentPrompt = (brief, type, subject, difficulty, user) => `
Create a ${difficulty} ${type} assignment on "${brief}" for the subject ${subject},
aimed at a ${learnerContext(user)}.

Write it in markdown with these sections:
- A one-paragraph scenario or brief
- Learning objectives (3-4 bullets)
- Tasks, numbered, increasing in difficulty
- Deliverables
- A marking scheme table with marks adding to 100
- Two hints that guide without giving answers

Return the markdown only. No preamble, no outer code fence.
`.trim();

export const doubtAnswerPrompt = (title, body, subject, user) => `
A student posted this doubt in the EduMind community forum.

Subject: ${subject}
Title: ${title}
Question: ${body}

Answer it directly and practically for a ${learnerContext(user)}. Keep it concise and structured.
If the question is off-topic (not study/learning/academic/career-skill related), start with [[OFFTOPIC]] and politely decline in one sentence.
Include a code example ONLY if the question is about programming/CS/SQL/electronics code — never invent code for non-programming subjects.
If the question is ambiguous, answer the most likely reading and say in one line what you assumed.
`.trim();
