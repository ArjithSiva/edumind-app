import { useEffect, useState, useCallback, useRef } from "react";
import { Link } from "react-router-dom";
import {
  Compass, Map, Sparkles, CheckSquare, Square, CalendarPlus, Save, ArrowRight, ExternalLink, Award,
} from "lucide-react";
import { api, errMsg } from "../api";
import { useOnlineStatus } from "../hooks/useOnlineStatus";
import { ModelPicker } from "../components/ModelPicker";
import { Page, Card, Section, Banner, Skeleton, ResourceList, scoreColor, safeHttpUrl } from "../components/ui";
import { ThemedSelect } from "../components/SearchableSelect";
import { TabPanelMotion } from "../components/TabPanelMotion";

const TABS = [
  { id: "gaps", label: "Skill Gap & Compare", icon: Compass },
  { id: "roadmap", label: "Roadmap & Milestones", icon: Map },
];

export default function Career() {
  const online = useOnlineStatus();
  const [activeTab, setActiveTab] = useState("gaps");
  const tabRefs = useRef([]);

  const [roles, setRoles] = useState([]);
  const [inventory, setInventory] = useState([]);
  const [ratingsDraft, setRatingsDraft] = useState({});
  const [selectedRoleIds, setSelectedRoleIds] = useState([]);
  const [comparisons, setComparisons] = useState([]);
  const [roadmaps, setRoadmaps] = useState([]);
  const [activeRoadmap, setActiveRoadmap] = useState(null);
  const [diff, setDiff] = useState(null);

  const [targetRoleId, setTargetRoleId] = useState("");
  const [horizonWeeks, setHorizonWeeks] = useState(8);
  const [loading, setLoading] = useState(true);
  const [comparingRoles, setComparingRoles] = useState(false);
  const [savingSkills, setSavingSkills] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [pushingPlanner, setPushingPlanner] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const compareReqRef = useRef(0);

  const loadData = useCallback(async (roleIdsParam, { silent = false } = {}) => {
    const reqId = ++compareReqRef.current;
    if (silent) setComparingRoles(true);
    else setLoading(true);
    setError("");
    try {
      const qs = roleIdsParam?.length ? `?roleIds=${roleIdsParam.join(",")}` : "";
      const { data } = await api.get(`/api/roadmap${qs}`);
      if (reqId !== compareReqRef.current) return;
      setRoles(data.roles || []);
      setInventory(data.inventory || []);
      setComparisons(data.comparisons || []);
      setRoadmaps(data.roadmaps || []);

      if (!silent) {
        const draft = {};
        for (const s of data.inventory || []) {
          draft[s.id] = s.hasSelfRating ? s.selfLevel : s.effectiveLevel;
        }
        setRatingsDraft(draft);
      }

      if (!roleIdsParam && data.comparisons?.length) {
        setSelectedRoleIds(data.comparisons.map((c) => c.roleId));
      }
      if (!targetRoleId && data.roles?.length) {
        setTargetRoleId(data.roles[0].id);
      }
      if (data.roadmaps?.length && !activeRoadmap) {
        setActiveRoadmap(data.roadmaps[0]);
      }
    } catch (err) {
      if (reqId !== compareReqRef.current) return;
      setError(errMsg(err));
    } finally {
      if (reqId === compareReqRef.current) {
        if (silent) setComparingRoles(false);
        else setLoading(false);
      }
    }
  }, [activeRoadmap, targetRoleId]);

  useEffect(() => {
    loadData();
  }, []);

  function onTabKeyDown(e, index) {
    let next = null;
    if (e.key === "ArrowRight") next = (index + 1) % TABS.length;
    else if (e.key === "ArrowLeft") next = (index - 1 + TABS.length) % TABS.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = TABS.length - 1;
    if (next !== null) {
      e.preventDefault();
      setActiveTab(TABS[next].id);
      tabRefs.current[next]?.focus();
    }
  }

  function toggleCompareRole(roleId) {
    const exists = selectedRoleIds.includes(roleId);
    let next = exists
      ? selectedRoleIds.filter((id) => id !== roleId)
      : [...selectedRoleIds, roleId].slice(-3);
    if (next.length === 0) next = [roleId];
    setSelectedRoleIds(next);
    loadData(next, { silent: true });
  }

  async function handleSaveSkills() {
    setSavingSkills(true);
    setError("");
    setNotice("");
    try {
      await api.put("/api/roadmap/skills", { ratings: ratingsDraft });
      setNotice("Skill inventory saved and gap analysis updated.");
      await loadData(selectedRoleIds);
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setSavingSkills(false);
    }
  }

  async function handleGenerateRoadmap(roleIdOverride) {
    if (!online) return;
    const roleToGen = roleIdOverride || targetRoleId;
    if (!roleToGen) return;
    setGenerating(true);
    setError("");
    setNotice("");
    try {
      const { data } = await api.post("/api/roadmap/generate", {
        roleId: roleToGen,
        horizonWeeks: Number(horizonWeeks),
      });
      setActiveRoadmap(data.roadmap);
      setDiff(data.diff || null);
      setActiveTab("roadmap");
      await loadData(selectedRoleIds);
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setGenerating(false);
    }
  }

  async function handleToggleMilestone(milestoneId, completed) {
    if (!activeRoadmap) return;
    try {
      const { data } = await api.post(
        `/api/roadmap/${activeRoadmap._id}/milestones/${milestoneId}/toggle`,
        { completed }
      );
      setActiveRoadmap(data.roadmap);
    } catch (err) {
      setError(errMsg(err));
    }
  }

  async function handlePushToPlanner() {
    if (!activeRoadmap) return;
    setPushingPlanner(true);
    setError("");
    setNotice("");
    try {
      const { data } = await api.post(`/api/roadmap/${activeRoadmap._id}/to-planner`);
      setNotice(`Added ${data.tasksCreated} milestone tasks to your Study Planner.`);
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setPushingPlanner(false);
    }
  }

  return (
    <Page>
      {error && <Banner kind="error">{error}</Banner>}
      {notice && <Banner kind="success">{notice}</Banner>}

      <div className="row" style={{ justifyContent: "space-between", flexWrap: "wrap", gap: 8, marginBottom: 8 }}>
        <span className="badge">AI-generated guidance, may be wrong · curated skill taxonomy</span>
        <ModelPicker feature="roadmap" />
      </div>

      <div className="learning-tabs-bar" role="tablist" aria-label="Career Roadmap views">
        {TABS.map((t, idx) => {
          const Icon = t.icon;
          const selected = activeTab === t.id;
          return (
            <button
              key={t.id}
              ref={(el) => { tabRefs.current[idx] = el; }}
              type="button"
              role="tab"
              id={`tab-${t.id}`}
              aria-selected={selected}
              tabIndex={selected ? 0 : -1}
              className="learning-tab"
              onClick={() => setActiveTab(t.id)}
              onKeyDown={(e) => onTabKeyDown(e, idx)}
            >
              <Icon size={16} />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="learning-grid">
          <Skeleton h={140} />
          <Skeleton h={220} />
        </div>
      ) : (
        <TabPanelMotion activeKey={activeTab} labelledBy={`tab-${activeTab}`}>
          {/* -------------------------------------- TAB 1: SKILL GAP & COMPARE */}
          {activeTab === "gaps" && (
            <div className="stack" style={{ gap: 16 }}>
              <Card>
                <Section
                  title="Compare Target Roles (Pick up to 3)"
                  sub="Deterministic match % and ranked skill gaps from your inventory"
                  action={
                    comparingRoles ? (
                      <span className="row muted" style={{ gap: 6, fontSize: 12 }}>
                        <span className="spinner" aria-hidden="true" /> Updating…
                      </span>
                    ) : null
                  }
                >
                  <div className="row" style={{ gap: 8, flexWrap: "wrap", marginBottom: 14 }}>
                    {roles.map((r) => {
                      const active = selectedRoleIds.includes(r.id);
                      return (
                        <button
                          key={r.id}
                          type="button"
                          className={`btn sm ${active ? "primary" : "ghost"}`}
                          onClick={() => toggleCompareRole(r.id)}
                        >
                          {r.title}
                        </button>
                      );
                    })}
                  </div>

                  <div className="mock-modes-grid">
                    {comparisons.map((c) => (
                      <div key={c.roleId} className="action-tile" style={{ flexDirection: "column", alignItems: "stretch" }}>
                        <div className="row" style={{ justifyContent: "space-between" }}>
                          <strong style={{ fontSize: 15 }}>{c.roleTitle}</strong>
                          <strong style={{ fontSize: 18, color: scoreColor(c.matchPct) }}>{c.matchPct}%</strong>
                        </div>
                        <p className="muted" style={{ fontSize: 12, margin: "4px 0" }}>{c.summary}</p>
                        {c.gaps.length === 0 ? (
                          <span className="badge">All required skills met!</span>
                        ) : (
                          <div className="stack" style={{ gap: 4, marginTop: 4 }}>
                            {c.gaps.slice(0, 4).map((g) => (
                              <div key={g.skillId} className="row" style={{ justifyContent: "space-between", fontSize: 12 }}>
                                <span>{g.skillName}</span>
                                <span className="muted">
                                  {g.currentLevel} / {g.requiredLevel}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                        <button
                          type="button"
                          className="btn primary sm"
                          style={{ marginTop: 10 }}
                          disabled={!online || generating}
                          onClick={() => {
                            setTargetRoleId(c.roleId);
                            handleGenerateRoadmap(c.roleId);
                          }}
                        >
                          <Sparkles size={13} /> Build {horizonWeeks}w Roadmap
                        </button>
                      </div>
                    ))}
                  </div>
                </Section>
              </Card>

              {comparisons.some((c) => c.recommendedCerts?.length > 0) && (
                <Card>
                  <Section
                    title="Recommended Certificates & Courses"
                    sub="Curated canonical hubs matched to your selected roles and missing skills — always verify current pricing on the official site"
                  >
                    <div className="stack" style={{ gap: 14 }}>
                      {comparisons.map((c) => {
                        if (!c.recommendedCerts?.length) return null;
                        const costLabel = (costType) => {
                          if (costType === "free") return "Free";
                          if (costType === "free-audit") return "Free to learn";
                          if (costType === "free-learn-paid-exam") return "Free learn · Paid exam";
                          return "Paid";
                        };
                        return (
                          <div key={`certs-${c.roleId}`}>
                            <div className="row" style={{ gap: 8, marginBottom: 8, flexWrap: "wrap" }}>
                              <Award size={15} style={{ color: "var(--brand)" }} />
                              <strong style={{ fontSize: 13.5 }}>{c.roleTitle}</strong>
                              <span className="badge brand">Verified Catalog</span>
                            </div>
                            <div className="mock-modes-grid">
                              {c.recommendedCerts
                                .filter((cert) => Boolean(safeHttpUrl(cert.url)))
                                .map((cert) => (
                                <a
                                  key={`${c.roleId}-${cert.id}`}
                                  href={safeHttpUrl(cert.url)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="action-tile"
                                  style={{ flexDirection: "column", alignItems: "stretch", textDecoration: "none", color: "inherit", gap: 6 }}
                                >
                                  <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
                                    <strong style={{ fontSize: 13.5, color: "var(--text)" }}>{cert.title}</strong>
                                    <ExternalLink size={13} className="muted" style={{ flex: "none", marginTop: 2 }} />
                                  </div>
                                  <div className="row wrap" style={{ gap: 6 }}>
                                    <span className="badge">{cert.provider}</span>
                                    <span className="badge brand">{costLabel(cert.costType)}</span>
                                  </div>
                                  <p className="muted" style={{ fontSize: 12, margin: 0, lineHeight: 1.45 }}>{cert.costNote}</p>
                                  {cert.matchedSkills?.length > 0 && (
                                    <div className="muted" style={{ fontSize: 11 }}>
                                      Covers: {cert.matchedSkills.join(", ")}
                                    </div>
                                  )}
                                </a>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </Section>
                </Card>
              )}

              <Card>
                <Section
                  title="Your Skill Inventory (0–3)"
                  sub="Self-rating combined with inferred TopicMastery (inferred scores never lower your self-rating)"
                  action={
                    <button type="button" className="btn primary sm" disabled={savingSkills} onClick={handleSaveSkills}>
                      <Save size={14} /> {savingSkills ? "Saving…" : "Save Ratings"}
                    </button>
                  }
                >
                  <div className="stack" style={{ gap: 8 }}>
                    {inventory.map((s) => (
                      <div key={s.id} className="row" style={{ justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                        <div>
                          <strong style={{ fontSize: 13 }}>{s.name}</strong>
                          <div className="muted" style={{ fontSize: 11 }}>
                            Inferred from practice: {s.inferredLevel} · Effective: {s.effectiveLevel} / 3
                          </div>
                        </div>
                        <div style={{ width: 165, flex: "none" }}>
                          <ThemedSelect
                            ariaLabel={`Skill level for ${s.name}`}
                            value={String(Math.round(ratingsDraft[s.id] ?? 0))}
                            onChange={(val) =>
                              setRatingsDraft((d) => ({ ...d, [s.id]: Number(val) }))
                            }
                            options={[
                              { value: "0", label: "0 — New" },
                              { value: "1", label: "1 — Beginner" },
                              { value: "2", label: "2 — Intermediate" },
                              { value: "3", label: "3 — Strong" },
                            ]}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </Section>
              </Card>
            </div>
          )}

          {/* -------------------------------------- TAB 2: ROADMAP & MILESTONES */}
          {activeTab === "roadmap" && (
            <div className="stack" style={{ gap: 16 }}>
              <Card>
                <div className="row wrap" style={{ gap: 12, alignItems: "flex-end" }}>
                  <div className="field" style={{ flex: "1 1 200px", marginBottom: 0 }}>
                    <label htmlFor="rm-role">Target Role</label>
                    <ThemedSelect
                      id="rm-role"
                      value={targetRoleId}
                      onChange={(val) => setTargetRoleId(val)}
                      options={roles.map((r) => ({ value: r.id, label: r.title }))}
                    />
                  </div>

                  <div className="field" style={{ flex: "0 1 150px", minWidth: 120, marginBottom: 0 }}>
                    <label htmlFor="rm-horizon">Horizon</label>
                    <ThemedSelect
                      id="rm-horizon"
                      value={String(horizonWeeks)}
                      onChange={(val) => setHorizonWeeks(Number(val))}
                      options={[
                        { value: "4", label: "4 weeks" },
                        { value: "8", label: "8 weeks" },
                        { value: "12", label: "12 weeks" },
                      ]}
                    />
                  </div>

                  <button
                    type="button"
                    className="btn primary"
                    style={{ height: 40, flex: "none" }}
                    disabled={!online || generating}
                    onClick={() => handleGenerateRoadmap()}
                  >
                    <Sparkles size={15} /> {generating ? "Generating…" : "Generate Roadmap"}
                  </button>
                </div>

                {roadmaps.length > 0 && (
                  <div className="row" style={{ gap: 6, flexWrap: "wrap", marginTop: 12 }}>
                    <span className="muted" style={{ fontSize: 12 }}>Versions:</span>
                    {roadmaps.map((rm) => (
                      <button
                        key={rm._id}
                        type="button"
                        className={`btn sm ${activeRoadmap?._id === rm._id ? "primary" : "ghost"}`}
                        onClick={() => setActiveRoadmap(rm)}
                      >
                        {rm.roleTitle} v{rm.version}
                      </button>
                    ))}
                  </div>
                )}
              </Card>

              {diff && (
                <Banner kind="info">
                  Compared to v{diff.fromVersion}: match changed by{" "}
                  <strong>{diff.matchDeltaPct >= 0 ? `+${diff.matchDeltaPct}` : diff.matchDeltaPct}%</strong>
                  {diff.improvedSkills.length > 0 && ` · Improved: ${diff.improvedSkills.join(", ")}`}
                </Banner>
              )}

              {!activeRoadmap ? (
                <Card>
                  <p className="muted">
                    No roadmap generated yet. Pick a role and click <strong>Generate Roadmap</strong>!
                  </p>
                </Card>
              ) : (
                <div className="stack" style={{ gap: 16 }}>
                  <Card>
                    <Section
                      title={`${activeRoadmap.roleTitle} — v${activeRoadmap.version} (${activeRoadmap.horizonWeeks} weeks)`}
                      sub={`Match at generation: ${activeRoadmap.matchPct}% · ${activeRoadmap.model ? `by ${activeRoadmap.model}` : ""}`}
                      action={
                        <button
                          type="button"
                          className="btn ghost sm"
                          disabled={pushingPlanner}
                          onClick={handlePushToPlanner}
                        >
                          <CalendarPlus size={14} /> {pushingPlanner ? "Adding…" : "Add to Planner"}
                        </button>
                      }
                    >
                      <div className="stack" style={{ gap: 14 }}>
                        {(activeRoadmap.phases || []).map((phase, pIdx) => (
                          <div key={pIdx} className="action-tile" style={{ flexDirection: "column", alignItems: "stretch" }}>
                            <div className="row" style={{ justifyContent: "space-between" }}>
                              <strong>{phase.title}</strong>
                              <span className="badge">{phase.weekRange}</span>
                            </div>
                            <p className="muted" style={{ fontSize: 13, margin: "4px 0 8px" }}>{phase.focus}</p>
                            <div className="stack" style={{ gap: 6 }}>
                              {(phase.milestones || []).map((ms) => (
                                <div key={ms.id} className="stack" style={{ gap: 4 }}>
                                  <button
                                    type="button"
                                    className="row"
                                    style={{
                                      gap: 8,
                                      border: 0,
                                      background: "transparent",
                                      color: "var(--text)",
                                      cursor: "pointer",
                                      textAlign: "left",
                                      padding: "4px 0",
                                    }}
                                    onClick={() => handleToggleMilestone(ms.id, !ms.completed)}
                                  >
                                    {ms.completed ? <CheckSquare size={16} color="var(--brand)" /> : <Square size={16} />}
                                    <span style={{ textDecoration: ms.completed ? "line-through" : "none", fontSize: 13 }}>
                                      {ms.title}
                                    </span>
                                    <span className="badge">{ms.skillId}</span>
                                  </button>
                                  {ms.resources?.length > 0 && <ResourceList resources={ms.resources} label="Official Resources" />}
                                </div>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    </Section>
                  </Card>

                  {activeRoadmap.projects?.length > 0 && (
                    <Card>
                      <Section title="Portfolio Projects" sub="Build these with clear acceptance criteria">
                        <div className="mock-modes-grid">
                          {activeRoadmap.projects.map((proj, i) => (
                            <div key={i} className="action-tile" style={{ flexDirection: "column", alignItems: "stretch" }}>
                              <strong style={{ fontSize: 14 }}>{proj.title}</strong>
                              <p className="muted" style={{ fontSize: 12, margin: "4px 0" }}>{proj.summary}</p>
                              <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12 }}>
                                {(proj.acceptanceCriteria || []).map((ac, j) => (
                                  <li key={j}>{ac}</li>
                                ))}
                              </ul>
                            </div>
                          ))}
                        </div>
                      </Section>
                    </Card>
                  )}

                  {activeRoadmap.suggestedSkills?.length > 0 && (
                    <Card>
                      <Section title="AI-Suggested Adjacent Skills" sub="Suggested only — not merged into the curated taxonomy">
                        <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
                          {activeRoadmap.suggestedSkills.map((s) => (
                            <span key={s} className="badge">Suggested: {s}</span>
                          ))}
                        </div>
                      </Section>
                    </Card>
                  )}

                  <div className="row" style={{ justifyContent: "flex-end" }}>
                    <Link className="btn ghost sm" to="/planner">
                      View in Study Planner <ArrowRight size={14} />
                    </Link>
                  </div>
                </div>
              )}
            </div>
          )}
        </TabPanelMotion>
      )}
    </Page>
  );
}
