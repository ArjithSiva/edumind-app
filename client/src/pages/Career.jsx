import { useEffect, useState, useCallback, useRef } from "react";
import { Link } from "react-router-dom";
import {
  Compass, Map, Sparkles, CheckSquare, Square, CalendarPlus, Save, ArrowRight,
} from "lucide-react";
import { api, errMsg } from "../api";
import { useOnlineStatus } from "../hooks/useOnlineStatus";
import { ModelPicker } from "../components/ModelPicker";
import { Page, Card, Section, Banner, Skeleton, ResourceList, scoreColor } from "../components/ui";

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
  const [savingSkills, setSavingSkills] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [pushingPlanner, setPushingPlanner] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadData = useCallback(async (roleIdsParam) => {
    setLoading(true);
    setError("");
    try {
      const qs = roleIdsParam?.length ? `?roleIds=${roleIdsParam.join(",")}` : "";
      const { data } = await api.get(`/api/roadmap${qs}`);
      setRoles(data.roles || []);
      setInventory(data.inventory || []);
      setComparisons(data.comparisons || []);
      setRoadmaps(data.roadmaps || []);

      const draft = {};
      for (const s of data.inventory || []) {
        draft[s.id] = s.hasSelfRating ? s.selfLevel : s.effectiveLevel;
      }
      setRatingsDraft(draft);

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
      setError(errMsg(err));
    } finally {
      setLoading(false);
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
    setSelectedRoleIds((prev) => {
      const exists = prev.includes(roleId);
      let next = exists ? prev.filter((id) => id !== roleId) : [...prev, roleId].slice(-3);
      if (next.length === 0) next = [roleId];
      loadData(next);
      return next;
    });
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
        <>
          {/* -------------------------------------- TAB 1: SKILL GAP & COMPARE */}
          <div role="tabpanel" aria-labelledby="tab-gaps" hidden={activeTab !== "gaps"}>
            <div className="stack" style={{ gap: 16 }}>
              <Card>
                <Section
                  title="Compare Target Roles (Pick up to 3)"
                  sub="Deterministic match % and ranked skill gaps from your inventory"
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
                        <select
                          aria-label={`Skill level for ${s.name}`}
                          value={Math.round(ratingsDraft[s.id] ?? 0)}
                          onChange={(e) =>
                            setRatingsDraft((d) => ({ ...d, [s.id]: Number(e.target.value) }))
                          }
                          style={{ width: 150 }}
                        >
                          <option value={0}>0 — New</option>
                          <option value={1}>1 — Beginner</option>
                          <option value={2}>2 — Intermediate</option>
                          <option value={3}>3 — Strong</option>
                        </select>
                      </div>
                    ))}
                  </div>
                </Section>
              </Card>
            </div>
          </div>

          {/* -------------------------------------- TAB 2: ROADMAP & MILESTONES */}
          <div role="tabpanel" aria-labelledby="tab-roadmap" hidden={activeTab !== "roadmap"}>
            <div className="stack" style={{ gap: 16 }}>
              <Card>
                <div className="row" style={{ gap: 10, flexWrap: "wrap", alignItems: "flex-end" }}>
                  <div className="field" style={{ flex: 1, minWidth: 180 }}>
                    <label htmlFor="rm-role">Target Role</label>
                    <select id="rm-role" value={targetRoleId} onChange={(e) => setTargetRoleId(e.target.value)}>
                      {roles.map((r) => (
                        <option key={r.id} value={r.id}>{r.title}</option>
                      ))}
                    </select>
                  </div>

                  <div className="field" style={{ width: 140 }}>
                    <label htmlFor="rm-horizon">Horizon</label>
                    <select id="rm-horizon" value={horizonWeeks} onChange={(e) => setHorizonWeeks(Number(e.target.value))}>
                      <option value={4}>4 weeks</option>
                      <option value={8}>8 weeks</option>
                      <option value={12}>12 weeks</option>
                    </select>
                  </div>

                  <button
                    type="button"
                    className="btn primary"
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
                              {(phase.milestones || []).map((m) => (
                                <div key={m.id} className="stack" style={{ gap: 4 }}>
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
                                    onClick={() => handleToggleMilestone(m.id, !m.completed)}
                                  >
                                    {m.completed ? <CheckSquare size={16} color="var(--brand)" /> : <Square size={16} />}
                                    <span style={{ textDecoration: m.completed ? "line-through" : "none", fontSize: 13 }}>
                                      {m.title}
                                    </span>
                                    <span className="badge">{m.skillId}</span>
                                  </button>
                                  {m.resources?.length > 0 && <ResourceList items={m.resources} />}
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
          </div>
        </>
      )}
    </Page>
  );
}
