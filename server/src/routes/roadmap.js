import { Router } from "express";
import { z } from "zod";
import {
  skillRatingsSchema,
  generateRoadmapSchema,
  toggleMilestoneSchema,
} from "@edumind/shared/schemas";
import { TopicMastery, SkillInventory, RoadmapVersion, Task } from "../models/index.js";
import { protect } from "../middleware/auth.js";
import { aiRateLimiter, aiDailyQuota } from "../middleware/aiGuard.js";
import { validateBody } from "../middleware/validate.js";
import { asyncHandler } from "../middleware/error.js";
import { completeStructured, resolveOverrideFromRequest, AIUnavailable } from "../services/ai.js";
import { sanitizeResources } from "../services/resources.js";
import { getRecommendedCertsForRole } from "@edumind/shared/verified-resources";
import { recordActivity } from "../services/activity.js";
import {
  ROLES,
  SKILLS,
  getRoleById,
  buildSkillInventory,
  computeRoleGap,
  diffRoadmapVersions,
} from "../services/roadmap/gap.js";

const router = Router();
router.use(protect);

async function loadInventory(userId) {
  const [invDoc, masteryDocs] = await Promise.all([
    SkillInventory.findOne({ userId }).lean(),
    TopicMastery.find({ userId }).lean(),
  ]);
  return buildSkillInventory({
    selfRatings: invDoc?.ratings || {},
    masteryDocs,
  });
}

/** GET /api/roadmap — curated taxonomy, skill inventory, role comparisons, and saved roadmaps */
router.get("/", asyncHandler(async (req, res) => {
  const inventory = await loadInventory(req.user._id);
  const requestedIds = req.query.roleIds
    ? String(req.query.roleIds).split(",").map((s) => s.trim()).filter(Boolean).slice(0, 3)
    : ROLES.slice(0, 3).map((r) => r.id);

  const comparisons = requestedIds
    .map((id) => getRoleById(id))
    .filter(Boolean)
    .map((role) => {
      const gap = computeRoleGap({ role, inventory });
      const recommendedCerts = getRecommendedCertsForRole({
        roleId: role.id,
        missingSkills: gap.gaps.map((g) => g.skillId),
        limit: 4,
      });
      return { ...gap, recommendedCerts };
    });

  const roadmaps = await RoadmapVersion.find({ userId: req.user._id })
    .sort({ createdAt: -1 })
    .limit(10)
    .lean();

  res.json({
    roles: ROLES,
    skills: SKILLS,
    inventory,
    comparisons,
    roadmaps,
  });
}));

/** PUT /api/roadmap/skills — update learner self-ratings (0..3) */
router.put("/skills", validateBody(skillRatingsSchema), asyncHandler(async (req, res) => {
  await SkillInventory.findOneAndUpdate(
    { userId: req.user._id },
    { $set: { ratings: req.body.ratings } },
    { upsert: true }
  );
  const inventory = await loadInventory(req.user._id);
  res.json({ inventory });
}));

const roadmapAiSchema = z.object({
  phases: z.array(
    z.object({
      title: z.string().min(1).max(120),
      weekRange: z.string().min(1).max(40),
      focus: z.string().min(1).max(300),
      milestones: z.array(
        z.object({
          id: z.string().min(1).max(60),
          title: z.string().min(1).max(160),
          skillId: z.string().min(1).max(80),
        })
      ).min(1).max(6),
    })
  ).min(1).max(6),
  projects: z.array(
    z.object({
      title: z.string().min(1).max(140),
      summary: z.string().min(1).max(300),
      acceptanceCriteria: z.array(z.string().min(1).max(200)).min(2).max(5),
    })
  ).min(1).max(3),
  suggestedSkills: z.array(z.string().min(1).max(80)).max(4).optional().default([]),
});

/** POST /api/roadmap/generate */
router.post(
  "/generate",
  aiRateLimiter,
  aiDailyQuota,
  validateBody(generateRoadmapSchema),
  asyncHandler(async (req, res) => {
    const role = getRoleById(req.body.roleId);
    if (!role) return res.status(404).json({ message: "Role not found in curated taxonomy." });

    const horizonWeeks = req.body.horizonWeeks;
    const inventory = await loadInventory(req.user._id);
    const gapResult = computeRoleGap({ role, inventory });

    const gapList = gapResult.gaps.length
      ? gapResult.gaps
      : gapResult.allSkills.slice(0, 3);
    const allowedSkillIds = new Set(gapList.map((g) => g.skillId));

    const override = await resolveOverrideFromRequest(req);
    let aiRes;
    try {
      aiRes = await completeStructured({
        feature: "roadmap",
        system: `Create a ${horizonWeeks}-week learning roadmap for "${role.title}" using ONLY the gap skills provided.
Return JSON:
{
  "phases": [{ "title": "...", "weekRange": "Weeks 1-2", "focus": "...", "milestones": [{ "id": "m1", "title": "...", "skillId": "<one of the gap skillIds>" }] }],
  "projects": [{ "title": "...", "summary": "...", "acceptanceCriteria": ["...", "..."] }],
  "suggestedSkills": ["optional adjacent skills outside taxonomy, max 3"]
}
STRICT RULES:
- Every milestone.skillId MUST be one of the provided gap skillIds.
- Provide up to 3 practical portfolio projects with clear acceptanceCriteria.
- Do NOT include salary figures, job counts, or external URLs.`,
        prompt: `Target Role: ${role.title}\nHorizon: ${horizonWeeks} weeks\nGap Skills:\n${JSON.stringify(
          gapList.map((g) => ({
            skillId: g.skillId,
            skillName: g.skillName,
            deficit: g.deficit,
            weight: g.weight,
          })),
          null,
          2
        )}`,
        schema: roadmapAiSchema,
        override,
      });
    } catch (err) {
      if (err instanceof AIUnavailable) {
        return res.status(503).json({
          code: "AI_UNAVAILABLE",
          message: "AI roadmap service is temporarily unavailable.",
          retryAfter: 30,
        });
      }
      throw err;
    }

    // Enforce gap-set membership and attach allowlisted search-link resources (7R.4)
    const fallbackSkillId = gapList[0]?.skillId || role.skills[0]?.skillId || "general";
    const phases = aiRes.data.phases.map((p, pIdx) => ({
      title: p.title,
      weekRange: p.weekRange,
      focus: p.focus,
      milestones: p.milestones.map((m, mIdx) => {
        const safeSkillId = allowedSkillIds.has(m.skillId) ? m.skillId : fallbackSkillId;
        const skillMeta = SKILLS.find((s) => s.id === safeSkillId);
        const searchTerm = skillMeta?.searchTerms?.[0] || m.title;
        return {
          id: m.id || `p${pIdx + 1}-m${mIdx + 1}`,
          title: m.title,
          skillId: safeSkillId,
          completed: false,
          resources: sanitizeResources([
            { name: `Study: ${skillMeta?.name || safeSkillId}`, kind: "docs", searchQuery: searchTerm },
          ]),
        };
      }),
    }));

    const prev = await RoadmapVersion.findOne({ userId: req.user._id, roleId: role.id })
      .sort({ version: -1 })
      .lean();
    const nextVersion = (prev?.version || 0) + 1;

    const roadmap = await RoadmapVersion.create({
      userId: req.user._id,
      roleId: role.id,
      roleTitle: role.title,
      version: nextVersion,
      horizonWeeks,
      matchPct: gapResult.matchPct,
      gapsSnapshot: gapResult.gaps,
      phases,
      projects: aiRes.data.projects,
      suggestedSkills: aiRes.data.suggestedSkills || [],
      provider: aiRes.provider,
      model: aiRes.model,
    });

    const diff = diffRoadmapVersions(prev, roadmap.toObject());
    res.status(201).json({ roadmap, diff });
  })
);

/** POST /api/roadmap/:id/milestones/:milestoneId/toggle */
router.post(
  "/:id/milestones/:milestoneId/toggle",
  validateBody(toggleMilestoneSchema),
  asyncHandler(async (req, res) => {
    const roadmap = await RoadmapVersion.findOne({ _id: req.params.id, userId: req.user._id });
    if (!roadmap) return res.status(404).json({ message: "Roadmap not found." });

    let matchedMilestone = null;
    roadmap.phases = (roadmap.phases || []).map((p) => ({
      ...p,
      milestones: (p.milestones || []).map((m) => {
        if (m.id === req.params.milestoneId) {
          matchedMilestone = { ...m, completed: req.body.completed };
          return matchedMilestone;
        }
        return m;
      }),
    }));

    if (!matchedMilestone) {
      return res.status(404).json({ message: "Milestone not found." });
    }

    roadmap.markModified("phases");
    await roadmap.save();

    if (req.body.completed) {
      await recordActivity(req.user, {
        type: "task_complete",
        subjectId: roadmap.roleId,
        topicId: matchedMilestone.skillId,
        timezone: req.get("x-timezone"),
        idemKey: `roadmap_milestone:${roadmap._id}:${matchedMilestone.id}`,
      });
    }

    res.json({ roadmap });
  })
);

/** POST /api/roadmap/:id/to-planner — opt-in push of incomplete milestones to Planner */
router.post("/:id/to-planner", asyncHandler(async (req, res) => {
  const roadmap = await RoadmapVersion.findOne({ _id: req.params.id, userId: req.user._id }).lean();
  if (!roadmap) return res.status(404).json({ message: "Roadmap not found." });

  const now = new Date();
  const tasks = [];
  let dayOffset = 0;

  for (const phase of roadmap.phases || []) {
    for (const m of phase.milestones || []) {
      if (m.completed) continue;
      tasks.push({
        user: req.user._id,
        title: `${roadmap.roleTitle}: ${m.title}`,
        subject: roadmap.roleTitle,
        topic: m.skillId,
        scheduledFor: new Date(now.getTime() + dayOffset * 86400000),
        durationMinutes: 45,
        priority: 2,
        autoScheduled: true,
        note: `From ${phase.title} (${phase.weekRange})`,
      });
      dayOffset++;
    }
  }

  const created = tasks.length ? await Task.insertMany(tasks) : [];
  res.status(201).json({ tasksCreated: created.length });
}));

export default router;
