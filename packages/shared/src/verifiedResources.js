/**
 * Single source of truth for verified canonical learning resources,
 * official documentation hubs, and role-matched certificates/courses.
 *
 * Only top-level / stable hub URLs are stored — never guessed deep course
 * slugs that can 404 or hallucinated links.
 */

export const LAST_CHECKED = "2026-12";

export const VERIFIED_RESOURCES = [
  // ---- Certificates & Free Courses ----
  {
    id: "freecodecamp",
    title: "freeCodeCamp Certifications",
    provider: "freeCodeCamp",
    url: "https://www.freecodecamp.org/learn",
    kind: "certificate",
    costType: "free",
    costNote: "100% free interactive curriculum and verified certifications.",
    roles: ["backend-developer", "frontend-engineer", "fullstack-developer", "ml-engineer", "data-analyst"],
    skills: ["frontend-react", "backend-apis", "sql-db", "python", "dsa", "ml-stats"],
    lastChecked: LAST_CHECKED,
  },
  {
    id: "kaggle-learn",
    title: "Kaggle Learn Micro-Courses",
    provider: "Kaggle",
    url: "https://www.kaggle.com/learn",
    kind: "course",
    costType: "free",
    costNote: "Free hands-on micro-courses with completion certificates.",
    roles: ["ml-engineer", "data-analyst", "research-scientist", "financial-analyst"],
    skills: ["ml-stats", "python", "sql-db", "business-analytics"],
    lastChecked: LAST_CHECKED,
  },
  {
    id: "harvard-cs50x",
    title: "Harvard CS50x",
    provider: "Harvard / edX",
    url: "https://cs50.harvard.edu/x/",
    kind: "course",
    costType: "free-audit",
    costNote: "Free to complete with Harvard's free certificate; paid verified edX certificate optional.",
    roles: ["backend-developer", "frontend-engineer", "fullstack-developer", "ml-engineer", "competitive-exam-aspirant"],
    skills: ["dsa", "python", "backend-apis", "sql-db"],
    lastChecked: LAST_CHECKED,
  },
  {
    id: "google-skills",
    title: "Google Skills (Cloud & AI)",
    provider: "Google",
    url: "https://www.skills.google/",
    kind: "certificate",
    costType: "free",
    costNote: "Free skill badges & 35 monthly lab credits (formerly Google Cloud Skills Boost).",
    roles: ["backend-developer", "fullstack-developer", "ml-engineer", "data-analyst"],
    skills: ["cloud-devops", "ml-stats", "backend-apis", "sql-db", "business-analytics"],
    lastChecked: LAST_CHECKED,
  },
  {
    id: "google-skillshop",
    title: "Google Skillshop",
    provider: "Google",
    url: "https://skillshop.withgoogle.com/",
    kind: "certificate",
    costType: "free",
    costNote: "Free official Google training and certifications.",
    roles: ["data-analyst", "financial-analyst", "policy-research-analyst"],
    skills: ["business-analytics", "communication"],
    lastChecked: LAST_CHECKED,
  },
  {
    id: "microsoft-learn",
    title: "Microsoft Learn Training",
    provider: "Microsoft",
    url: "https://learn.microsoft.com/en-us/training/",
    kind: "course",
    costType: "free",
    costNote: "Free self-paced learning paths and hands-on modules.",
    roles: ["backend-developer", "frontend-engineer", "fullstack-developer", "ml-engineer", "data-analyst"],
    skills: ["cloud-devops", "backend-apis", "sql-db", "python", "ml-stats", "business-analytics"],
    lastChecked: LAST_CHECKED,
  },
  {
    id: "github-credentials",
    title: "GitHub Credentials",
    provider: "GitHub",
    url: "https://learn.github.com/credentials",
    kind: "certificate",
    costType: "free-learn-paid-exam",
    costNote: "Free prep modules on Microsoft Learn; proctored exam voucher required.",
    roles: ["backend-developer", "frontend-engineer", "fullstack-developer"],
    skills: ["cloud-devops", "backend-apis", "frontend-react"],
    lastChecked: LAST_CHECKED,
  },
  {
    id: "aws-skill-builder",
    title: "AWS Skill Builder",
    provider: "AWS",
    url: "https://explore.skillbuilder.aws/",
    kind: "course",
    costType: "free-learn-paid-exam",
    costNote: "Free foundational digital training; certification exams are paid.",
    roles: ["backend-developer", "fullstack-developer", "ml-engineer", "iot-embedded-engineer"],
    skills: ["cloud-devops", "backend-apis", "ml-stats"],
    lastChecked: LAST_CHECKED,
  },
  {
    id: "cisco-netacad",
    title: "Cisco Networking Academy",
    provider: "Cisco",
    url: "https://www.netacad.com/",
    kind: "certificate",
    costType: "free",
    costNote: "Free self-paced networking, IoT, and cybersecurity courses with digital badges.",
    roles: ["iot-embedded-engineer", "backend-developer", "vlsi-design-engineer"],
    skills: ["embedded-iot", "cloud-devops", "python"],
    lastChecked: LAST_CHECKED,
  },
  {
    id: "ibm-skillsbuild",
    title: "IBM SkillsBuild",
    provider: "IBM",
    url: "https://skillsbuild.org/",
    kind: "certificate",
    costType: "free",
    costNote: "Free courses and digital credentials in AI, data, cloud, and professional skills.",
    roles: ["ml-engineer", "data-analyst", "backend-developer", "policy-research-analyst"],
    skills: ["ml-stats", "business-analytics", "cloud-devops", "communication", "research-writing"],
    lastChecked: LAST_CHECKED,
  },
  {
    id: "nptel-swayam",
    title: "NPTEL / SWAYAM Courses",
    provider: "NPTEL / SWAYAM",
    url: "https://nptel.ac.in/",
    kind: "certificate",
    costType: "free-learn-paid-exam",
    costNote: "Free to learn from IIT/IISc faculty; optional proctored certificate exam is paid.",
    roles: [
      "backend-developer",
      "ml-engineer",
      "iot-embedded-engineer",
      "vlsi-design-engineer",
      "data-analyst",
      "financial-analyst",
      "clinical-practitioner",
      "research-scientist",
      "policy-research-analyst",
      "competitive-exam-aspirant",
    ],
    skills: [
      "dsa",
      "embedded-iot",
      "circuits-vlsi",
      "physics-math",
      "financial-accounting",
      "quant-aptitude",
      "clinical-anatomy",
      "research-writing",
    ],
    lastChecked: LAST_CHECKED,
  },
  {
    id: "infosys-springboard",
    title: "Infosys Springboard",
    provider: "Infosys",
    url: "https://infyspringboard.onwingspan.com/",
    kind: "certificate",
    costType: "free",
    costNote: "Free courses and completion certificates across software, data, and career skills.",
    roles: ["backend-developer", "frontend-engineer", "fullstack-developer", "data-analyst", "financial-analyst"],
    skills: ["python", "sql-db", "frontend-react", "backend-apis", "communication", "business-analytics"],
    lastChecked: LAST_CHECKED,
  },

  // ---- Official Documentation Hubs ----
  {
    id: "mdn",
    title: "MDN Web Docs",
    provider: "MDN",
    url: "https://developer.mozilla.org/",
    kind: "docs",
    costType: "free",
    costNote: "Official open web documentation (HTML, CSS, JavaScript, Web APIs).",
    roles: ["frontend-engineer", "fullstack-developer", "backend-developer"],
    skills: ["frontend-react", "backend-apis"],
    keywords: ["html", "css", "javascript", "js", "web", "dom", "http", "frontend"],
    lastChecked: LAST_CHECKED,
  },
  {
    id: "python-docs",
    title: "Python Official Docs",
    provider: "python.org",
    url: "https://docs.python.org/3/",
    kind: "docs",
    costType: "free",
    costNote: "Official Python 3 documentation and tutorial.",
    roles: ["backend-developer", "ml-engineer", "research-scientist", "iot-embedded-engineer"],
    skills: ["python", "ml-stats", "dsa"],
    keywords: ["python", "recursion", "loop", "django", "flask", "pandas", "numpy"],
    lastChecked: LAST_CHECKED,
  },
  {
    id: "react-docs",
    title: "React Official Docs",
    provider: "react.dev",
    url: "https://react.dev/",
    kind: "docs",
    costType: "free",
    costNote: "Official React documentation and interactive guides.",
    roles: ["frontend-engineer", "fullstack-developer"],
    skills: ["frontend-react"],
    keywords: ["react", "hooks", "jsx", "frontend", "web development", "component"],
    lastChecked: LAST_CHECKED,
  },
  {
    id: "nodejs-docs",
    title: "Node.js API Docs",
    provider: "nodejs.org",
    url: "https://nodejs.org/docs/latest/api/",
    kind: "docs",
    costType: "free",
    costNote: "Official Node.js runtime API reference.",
    roles: ["backend-developer", "fullstack-developer"],
    skills: ["backend-apis"],
    keywords: ["node", "nodejs", "express", "api", "backend", "server"],
    lastChecked: LAST_CHECKED,
  },
  {
    id: "postgresql-docs",
    title: "PostgreSQL Docs",
    provider: "postgresql.org",
    url: "https://www.postgresql.org/docs/",
    kind: "docs",
    costType: "free",
    costNote: "Official PostgreSQL SQL and database documentation.",
    roles: ["backend-developer", "fullstack-developer", "data-analyst", "ml-engineer"],
    skills: ["sql-db"],
    keywords: ["sql", "postgres", "postgresql", "dbms", "join", "database", "normalization"],
    lastChecked: LAST_CHECKED,
  },
  {
    id: "mongodb-docs",
    title: "MongoDB Docs",
    provider: "mongodb.com",
    url: "https://www.mongodb.com/docs/",
    kind: "docs",
    costType: "free",
    costNote: "Official MongoDB query, schema, and aggregation documentation.",
    roles: ["backend-developer", "fullstack-developer"],
    skills: ["sql-db", "backend-apis"],
    keywords: ["mongo", "mongodb", "nosql", "database", "aggregation"],
    lastChecked: LAST_CHECKED,
  },
  {
    id: "docker-docs",
    title: "Docker Docs",
    provider: "docker.com",
    url: "https://docs.docker.com/",
    kind: "docs",
    costType: "free",
    costNote: "Official Docker containerization guides and CLI reference.",
    roles: ["backend-developer", "fullstack-developer", "ml-engineer"],
    skills: ["cloud-devops"],
    keywords: ["docker", "container", "devops", "deployment"],
    lastChecked: LAST_CHECKED,
  },
  {
    id: "kubernetes-docs",
    title: "Kubernetes Docs",
    provider: "kubernetes.io",
    url: "https://kubernetes.io/docs/",
    kind: "docs",
    costType: "free",
    costNote: "Official Kubernetes orchestration documentation.",
    roles: ["backend-developer", "fullstack-developer", "ml-engineer"],
    skills: ["cloud-devops"],
    keywords: ["kubernetes", "k8s", "cloud", "devops", "orchestration"],
    lastChecked: LAST_CHECKED,
  },
];

const BY_ID = new Map(VERIFIED_RESOURCES.map((item) => [item.id, item]));

export const VERIFIED_HOSTS = new Set(
  VERIFIED_RESOURCES.map((item) => {
    try {
      return new URL(item.url).hostname;
    } catch {
      return "";
    }
  }).filter(Boolean)
);

const SEARCH_TEMPLATES = {
  mdn: (q) => `https://developer.mozilla.org/en-US/search?q=${encodeURIComponent(q)}`,
  microsoft: (q) => `https://learn.microsoft.com/en-us/search/?terms=${encodeURIComponent(q)}`,
  google: (q) => `https://www.google.com/search?q=${encodeURIComponent(q)}`,
  coursera: (q) => `https://www.coursera.org/search?query=${encodeURIComponent(q)}`,
  youtube: (q) => `https://www.youtube.com/results?search_query=${encodeURIComponent(`${q} tutorial`)}`,
  skills: (q) => `https://www.skills.google/catalog?keywords=${encodeURIComponent(q)}`,
  leetcode: (q) => `https://leetcode.com/problemset/?search=${encodeURIComponent(q)}`,
};

export function getVerifiedResourceById(id) {
  return BY_ID.get(String(id || "").trim().toLowerCase()) || null;
}

/**
 * Deterministic role + missing-skill match scoring against verified
 * certificates and free courses.
 */
export function getRecommendedCertsForRole({ roleId, missingSkills = [], limit = 4 } = {}) {
  const roleKey = String(roleId || "").toLowerCase();
  const skillSet = new Set((missingSkills || []).map((s) => String(s).toLowerCase()));

  const scored = VERIFIED_RESOURCES.filter(
    (item) => item.kind === "certificate" || item.kind === "course"
  )
    .map((item) => {
      let score = 0;
      const roleMatch = roleKey && item.roles.includes(roleKey);
      if (roleMatch) score += 3;
      const matchedSkills = item.skills.filter((s) => skillSet.has(s));
      score += matchedSkills.length * 2;
      if (item.costType === "free") score += 0.5;
      return {
        ...item,
        score,
        matchedSkills,
        sourceType: "verified_catalog",
      };
    })
    .filter((item) => item.score > 0 || !roleKey)
    .sort((a, b) => b.score - a.score || a.title.localeCompare(b.title));

  return scored.slice(0, Math.max(1, limit)).map((item) => ({
    id: item.id,
    title: item.title,
    provider: item.provider,
    url: item.url,
    kind: item.kind,
    costType: item.costType,
    costNote: item.costNote,
    matchedSkills: item.matchedSkills,
    lastChecked: item.lastChecked,
    sourceType: "verified_catalog",
  }));
}

/**
 * Returns matching verified official docs / practice / course hubs for a topic.
 */
export function getVerifiedResourcesForTopic({ subject = "", topic = "", limit = 3 } = {}) {
  const haystack = `${topic} ${subject}`.toLowerCase().trim();
  if (!haystack) return [];

  const scored = VERIFIED_RESOURCES.map((item) => {
    let score = 0;
    const kws = item.keywords || [];
    for (const kw of kws) {
      if (haystack.includes(kw)) score += 3;
    }
    for (const sk of item.skills || []) {
      const normalized = sk.replace(/-/g, " ");
      if (haystack.includes(normalized) || haystack.includes(sk)) score += 2;
    }
    if (haystack.includes(item.provider.toLowerCase())) score += 2;
    if (item.kind === "docs" && score > 0) score += 0.5;
    return { item, score };
  })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.max(1, limit));

  return scored.map(({ item }) => ({
    id: item.id,
    name: item.title,
    title: item.title,
    provider: item.provider,
    kind: item.kind === "certificate" ? "course" : item.kind,
    url: item.url,
    searchQuery: `${topic || subject} ${item.provider}`.trim(),
    sourceType: "verified_catalog",
    costNote: item.costNote,
  }));
}

/**
 * Builds a safe, encoded search URL on a trusted domain so fallback
 * verification links never 404.
 */
export function buildSafeSearchLink(provider, query) {
  const q = String(query || "").trim().slice(0, 120);
  const key = String(provider || "google").trim().toLowerCase();
  const builder = SEARCH_TEMPLATES[key] || SEARCH_TEMPLATES.google;
  return builder(q || "computer science fundamentals");
}

/**
 * Validates URLs strictly against http:/https: and the verified host allowlist.
 * Never allows arbitrary invented deep URLs to pass through as "verified".
 */
export function extractAndFilterVerifiedUrls(textOrItems) {
  if (!textOrItems) return [];

  const candidates = Array.isArray(textOrItems)
    ? textOrItems
    : String(textOrItems).match(/https?:\/\/[^\s)>"']+/gi) || [];

  const seen = new Set();
  const out = [];

  for (const raw of candidates) {
    const rawUrl = typeof raw === "string" ? raw : raw?.url;
    if (!rawUrl || typeof rawUrl !== "string") continue;

    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") continue;
      if (!VERIFIED_HOSTS.has(parsed.hostname)) continue;

      const normalized = parsed.toString();
      if (seen.has(normalized)) continue;
      seen.add(normalized);

      const exactCatalog = VERIFIED_RESOURCES.find((item) => item.url === normalized);
      out.push({
        id: exactCatalog?.id || null,
        title: (typeof raw === "object" && raw?.title) || exactCatalog?.title || parsed.hostname,
        provider: (typeof raw === "object" && raw?.provider) || exactCatalog?.provider || parsed.hostname,
        url: normalized,
        sourceType: exactCatalog ? "verified_catalog" : "official_search",
      });
    } catch {
      // Ignore malformed URLs
    }
  }

  return out;
}
