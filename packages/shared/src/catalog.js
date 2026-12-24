import catalogData from "./catalog.json" with { type: "json" };

export const CATALOG = catalogData;

export function slugify(text) {
  return String(text || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "general";
}

const subjectByName = new Map();
const subjectById = new Map();
const topicByName = new Map();

for (const stream of CATALOG.streams) {
  for (const prog of stream.programmes) {
    for (const subj of prog.subjects) {
      subjectByName.set(subj.name.toLowerCase(), subj.id);
      subjectById.set(subj.id, subj);
      for (const t of subj.topics || []) {
        topicByName.set(t.name.toLowerCase(), t.id);
      }
    }
  }
}

export function findSubjectById(idOrName) {
  const raw = String(idOrName || "").trim();
  if (!raw) return null;
  if (subjectById.has(raw)) return subjectById.get(raw);
  const byName = subjectByName.get(raw.toLowerCase());
  return byName ? subjectById.get(byName) || null : null;
}

export function resolveSubjectId(name) {
  const key = String(name || "").trim().toLowerCase();
  if (!key) return "general";
  return subjectByName.get(key) || `custom:${slugify(key)}`;
}

export function resolveTopicId(topicName, subjectName) {
  const tKey = String(topicName || "").trim().toLowerCase();
  if (!tKey) return resolveSubjectId(subjectName);
  if (topicByName.has(tKey)) return topicByName.get(tKey);
  for (const [name, id] of topicByName.entries()) {
    if (tKey.includes(name) || name.includes(tKey)) return id;
  }
  return `custom:${slugify(tKey)}`;
}

const topicById = new Map();
for (const stream of CATALOG.streams) {
  for (const prog of stream.programmes) {
    for (const subj of prog.subjects) {
      for (const t of subj.topics || []) topicById.set(t.id, { topic: t.name, subject: subj.name });
    }
  }
}

const unslug = (id) => String(id || "").replace(/^custom:/, "").replace(/-/g, " ");

/** Turns topic/subject ids (catalog or `custom:<slug>`) into display names. */
export function describeRef(topicId, subjectId) {
  const hit = topicById.get(topicId);
  if (hit) return hit;
  return {
    topic: topicId ? findSubjectById(topicId)?.name || unslug(topicId) : "",
    subject: subjectId ? findSubjectById(subjectId)?.name || unslug(subjectId) : "",
  };
}
