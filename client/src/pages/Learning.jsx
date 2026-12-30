import { useEffect, useState, useCallback, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Brain, Target, Sparkles, Clock, TrendingUp, CalendarCheck,
  AlertTriangle, CheckCircle2, ArrowRight, RefreshCw, Sliders,
} from "lucide-react";
import { api, errMsg } from "../api";
import { useAuth } from "../context/AuthContext";
import { useOnlineStatus } from "../hooks/useOnlineStatus";
import { ModelPicker } from "../components/ModelPicker";
import { ThemedSelect } from "../components/SearchableSelect";
import { ThemedDatePicker } from "../components/ThemedDatePicker";
import { TabPanelMotion } from "../components/TabPanelMotion";
import { Page, Card, Section, Banner, Skeleton, scoreColor } from "../components/ui";
import { TextField } from "../components/TextField";

const TABS = [
  { id: "behaviour", label: "Behaviour Analyzer", icon: Brain },
  { id: "readiness", label: "Exam Readiness Score", icon: Target },
];

export default function Learning() {
  const { user } = useAuth();
  const online = useOnlineStatus();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState("behaviour");
  const tabRefs = useRef([]);

  // Behaviour state
  const [summary, setSummary] = useState(null);
  const [loadingSummary, setLoadingSummary] = useState(true);
  const [summaryError, setSummaryError] = useState("");
  const [insight, setInsight] = useState(null);
  const [loadingInsight, setLoadingInsight] = useState(false);
  const [insightError, setInsightError] = useState("");

  // Readiness state
  const userSubjects = user?.subjects?.length ? user.subjects : ["General"];
  const [subjectId, setSubjectId] = useState(userSubjects[0]);
  const [examDate, setExamDate] = useState(() => {
    const d = new Date(Date.now() + 14 * 86400000);
    return d.toISOString().slice(0, 10);
  });
  const [readiness, setReadiness] = useState(null);
  const [loadingReadiness, setLoadingReadiness] = useState(false);
  const [readinessError, setReadinessError] = useState("");
  const [weightsDraft, setWeightsDraft] = useState({});
  const [savingWeights, setSavingWeights] = useState(false);
  const [suggestingWeights, setSuggestingWeights] = useState(false);
  const [planResult, setPlanResult] = useState(null);
  const [creatingPlan, setCreatingPlan] = useState(false);

  // Calibration state
  const [actualScore, setActualScore] = useState("");
  const [calNotes, setCalNotes] = useState("");
  const [savingCal, setSavingCal] = useState(false);
  const [calMsg, setCalMsg] = useState("");

  const loadSummary = useCallback(async () => {
    setLoadingSummary(true);
    setSummaryError("");
    try {
      const { data } = await api.get("/api/engine/summary");
      setSummary(data);
      if (data.insight) setInsight(data.insight);
    } catch (err) {
      setSummaryError(errMsg(err));
    } finally {
      setLoadingSummary(false);
    }
  }, []);

  const loadReadiness = useCallback(async (subj, date) => {
    if (!subj) return;
    setLoadingReadiness(true);
    setReadinessError("");
    try {
      const params = new URLSearchParams({ subjectId: subj });
      if (date) params.set("examDate", date);
      const { data } = await api.get(`/api/readiness?${params.toString()}`);
      setReadiness(data);
      const initialWeights = {};
      for (const item of data.breakdown || []) {
        initialWeights[item.topicId] = data.weights?.[item.topicId] ?? item.weight ?? 1;
      }
      setWeightsDraft(initialWeights);
    } catch (err) {
      setReadinessError(errMsg(err));
    } finally {
      setLoadingReadiness(false);
    }
  }, []);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  useEffect(() => {
    if (activeTab === "readiness") {
      loadReadiness(subjectId, examDate);
    }
  }, [activeTab, subjectId, examDate, loadReadiness]);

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

  async function handleGenerateInsight() {
    if (!online) return;
    setLoadingInsight(true);
    setInsightError("");
    try {
      const { data } = await api.post("/api/engine/insight", { force: true });
      setInsight(data.insight);
    } catch (err) {
      setInsightError(errMsg(err));
    } finally {
      setLoadingInsight(false);
    }
  }

  async function handleSaveWeights() {
    setSavingWeights(true);
    setReadinessError("");
    try {
      await api.put("/api/readiness/weights", { subjectId, weights: weightsDraft });
      await loadReadiness(subjectId, examDate);
    } catch (err) {
      setReadinessError(errMsg(err));
    } finally {
      setSavingWeights(false);
    }
  }

  async function handleSuggestWeights() {
    if (!online) return;
    setSuggestingWeights(true);
    setReadinessError("");
    try {
      const { data } = await api.post(
        "/api/readiness/weights/suggest",
        { subjectId }
      );
      setReadiness((prev) => (prev ? { ...prev, aiSuggestedWeights: data.aiSuggestedWeights } : prev));
    } catch (err) {
      setReadinessError(errMsg(err));
    } finally {
      setSuggestingWeights(false);
    }
  }

  async function handleBuildExamPlan() {
    setCreatingPlan(true);
    setPlanResult(null);
    setReadinessError("");
    try {
      const { data } = await api.post("/api/readiness/plan", { subjectId, examDate, useAi: false });
      setPlanResult(data);
    } catch (err) {
      setReadinessError(errMsg(err));
    } finally {
      setCreatingPlan(false);
    }
  }

  async function handleSaveCalibration(e) {
    e.preventDefault();
    if (!readiness || readiness.score === null) return;
    setSavingCal(true);
    setCalMsg("");
    try {
      await api.post("/api/readiness/calibration", {
        subjectId,
        examDate,
        predictedScore: readiness.score,
        confidenceBand: readiness.confidenceBand,
        actualScore: Number(actualScore),
        notes: calNotes,
      });
      setActualScore("");
      setCalNotes("");
      setCalMsg("Exam result logged for calibration.");
      await loadReadiness(subjectId, examDate);
    } catch (err) {
      setReadinessError(errMsg(err));
    } finally {
      setSavingCal(false);
    }
  }

  function handleActionClick(action) {
    if (action.kind === "practice_quiz" || action.kind === "revise_topic") {
      navigate("/quiz", { state: { topic: action.topicId, subject: action.subjectId } });
    } else if (action.kind === "short_session") {
      navigate("/planner");
    } else {
      navigate("/tutor", { state: { topic: action.topicId, subject: action.subjectId } });
    }
  }

  return (
    <Page>
      <div className="learning-tabs-bar" role="tablist" aria-label="My Learning views">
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

      <TabPanelMotion activeKey={activeTab} labelledBy={`tab-${activeTab}`}>
      {/* -------------------------------------------------- TAB 1: BEHAVIOUR */}
      {activeTab === "behaviour" && (
        <>
        {summaryError && <Banner kind="error">{summaryError}</Banner>}

        {loadingSummary ? (
          <div className="learning-grid">
            <Skeleton h={120} />
            <Skeleton h={120} />
            <Skeleton h={220} />
          </div>
        ) : summary && !summary.hasEnoughData ? (
          <Card>
            <div className="empty-state">
              <Brain size={28} style={{ color: "var(--brand)" }} />
              <h3>Not enough learning data yet</h3>
              <p className="muted">
                Complete at least 3 quiz attempts or study sessions so EduMind can measure your pace,
                strong/weak topics, and study consistency.
              </p>
              <div className="row" style={{ gap: 10, justifyContent: "center", marginTop: 12 }}>
                <Link className="btn primary" to="/quiz">Take a Quiz</Link>
                <Link className="btn ghost" to="/tutor">Ask AI Tutor</Link>
              </div>
            </div>
          </Card>
        ) : summary ? (
          <div className="stack" style={{ gap: 18 }}>
            {/* Top metrics */}
            <div className="stats-grid learning-metrics-grid">
              <Card>
                <div className="row" style={{ gap: 8, color: "var(--muted)", fontSize: 13 }}>
                  <CalendarCheck size={15} /> Consistency (14d)
                </div>
                <div className="learning-metric-value">
                  {summary.consistency.activeDays} / {summary.consistency.windowDays} days
                </div>
                <div className="muted" style={{ fontSize: 12 }}>
                  {summary.consistency.regularityPct}% regularity · longest gap {summary.consistency.longestGapDays}d
                </div>
              </Card>

              <Card>
                <div className="row" style={{ gap: 8, color: "var(--muted)", fontSize: 13 }}>
                  <Clock size={15} /> Quiz Pace
                </div>
                <div className="learning-metric-value" style={{ textTransform: "capitalize" }}>
                  {summary.speed.status === "insufficient" ? "Need 2+ quizzes" : summary.speed.status}
                </div>
                <div className="muted" style={{ fontSize: 12 }}>
                  {summary.speed.recentMedianSec
                    ? `${summary.speed.recentMedianSec}s recent vs ${summary.speed.baselineMedianSec}s baseline`
                    : "Complete timed quizzes to track pace"}
                </div>
              </Card>

              <Card>
                <div className="row" style={{ gap: 8, color: "var(--muted)", fontSize: 13 }}>
                  <TrendingUp size={15} /> Improvement
                </div>
                <div className="learning-metric-value" style={{ textTransform: "capitalize" }}>
                  {summary.improvement.status === "insufficient"
                    ? "Need 4+ quizzes"
                    : `${summary.improvement.deltaScorePct >= 0 ? "+" : ""}${summary.improvement.deltaScorePct}%`}
                </div>
                <div className="muted" style={{ fontSize: 12 }}>
                  {summary.improvement.perStudyHourPct !== null
                    ? `${summary.improvement.perStudyHourPct}% per study hour (${summary.improvement.totalStudyHours}h)`
                    : `${summary.improvement.totalStudyHours}h logged so far`}
                </div>
              </Card>

              <Card>
                <div className="row" style={{ gap: 8, color: "var(--muted)", fontSize: 13 }}>
                  <Sparkles size={15} /> Best Study Window
                </div>
                <div className="learning-metric-value">
                  {summary.bestStudyWindow?.windowLabel || "Not enough data"}
                </div>
                <div className="muted" style={{ fontSize: 12 }}>
                  Based on your local timezone ({user?.timezone || "UTC"})
                </div>
              </Card>
            </div>

            {/* Topic Mastery Bars + Do This Next */}
            <div className="learning-two-col">
              <Card>
                <Section title="Topic Mastery" sub="Smoothed accuracy & confidence across your practiced topics">
                  {summary.topics.length === 0 ? (
                    <p className="muted">No topic attempts recorded yet.</p>
                  ) : (
                    <div className="stack" style={{ gap: 10 }}>
                      {summary.topics.slice(0, 10).map((t) => (
                        <div key={`${t.subjectId}:${t.topicId}`} className="learning-mastery-row">
                          <div className="learning-mastery-head">
                            <span>
                              <strong>{t.topicId}</strong>{" "}
                              <span className="muted">({t.attempts} attempts)</span>
                            </span>
                            <span style={{ color: t.status === "insufficient" ? "var(--muted)" : scoreColor(t.smoothedPct) }}>
                              {t.status === "insufficient" ? "Not enough data (<3)" : `${t.smoothedPct}% · ${t.status}`}
                            </span>
                          </div>
                          <div className="mastery-track">
                            <div
                              className="mastery-fill"
                              style={{
                                width: `${t.smoothedPct}%`,
                                background: t.status === "weak" ? "var(--danger)" : t.status === "strong" ? "var(--success)" : "var(--brand)",
                              }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </Section>
              </Card>

              <div className="stack" style={{ gap: 16 }}>
                <Card>
                  <Section title="Do This Next" sub="Deterministic recommendations from your mastery & consistency">
                    {summary.nextActions.length === 0 ? (
                      <p className="muted">You're on track — keep practicing regularly.</p>
                    ) : (
                      <div className="stack" style={{ gap: 10 }}>
                        {summary.nextActions.map((a, i) => (
                          <div key={i} className="action-tile">
                            <div className="action-tile-body">
                              <div style={{ fontWeight: 600, fontSize: 14 }}>{a.title}</div>
                              <div className="muted" style={{ fontSize: 12 }}>{a.reason}</div>
                            </div>
                            <div className="action-tile-actions row">
                              <button type="button" className="btn ghost sm" onClick={() => handleActionClick(a)}>
                                Go <ArrowRight size={14} />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </Section>
                </Card>

                <Card>
                  <Section
                    title="AI Study Coach"
                    sub="Phrases study-technique advice strictly from your computed metrics"
                    action={
                      <div className="row wrap" style={{ gap: 8 }}>
                        <ModelPicker feature="insight" />
                        <button
                          type="button"
                          className="btn primary sm"
                          disabled={!online || loadingInsight}
                          title={!online ? "Needs internet" : "Generate AI coaching"}
                          onClick={handleGenerateInsight}
                        >
                          <RefreshCw size={14} className={loadingInsight ? "spin" : ""} />
                          {loadingInsight ? "Analyzing…" : insight ? "Refresh" : "Generate"}
                        </button>
                      </div>
                    }
                  >
                    {insightError && <Banner kind="error">{insightError}</Banner>}
                    {insight ? (
                      <div className="stack" style={{ gap: 8 }}>
                        <div className="row wrap" style={{ gap: 8, fontSize: 12 }}>
                          <span className="badge">AI-generated, may be wrong</span>
                          {insight.model && <span className="muted">by {insight.model}</span>}
                        </div>
                        <p style={{ fontWeight: 600, margin: 0 }}>{insight.headline}</p>
                        <ul style={{ margin: 0, paddingLeft: 18 }}>
                          {(insight.suggestions || []).map((s, idx) => (
                            <li key={idx} style={{ fontSize: 13, marginBottom: 4 }}>{s}</li>
                          ))}
                        </ul>
                      </div>
                    ) : (
                      <p className="muted" style={{ fontSize: 13 }}>
                        Click Generate to get personalized study-technique advice grounded in your real stats.
                      </p>
                    )}
                  </Section>
                </Card>
              </div>
            </div>
          </div>
        ) : null}
        </>
      )}

      {/* -------------------------------------------------- TAB 2: READINESS */}
      {activeTab === "readiness" && (
        <>
        {readinessError && <Banner kind="error">{readinessError}</Banner>}
        {calMsg && <Banner kind="success">{calMsg}</Banner>}

        <Card style={{ marginBottom: 16 }}>
          <div className="readiness-plan-row">
            <div className="field readiness-plan-field">
              <label htmlFor="readiness-subject">Subject</label>
              <ThemedSelect
                id="readiness-subject"
                value={subjectId}
                onChange={(val) => setSubjectId(val)}
                options={userSubjects.map((s) => ({ value: s, label: s }))}
              />
            </div>

            <div className="field readiness-plan-field readiness-plan-date">
              <label htmlFor="readiness-date">Exam Date</label>
              <ThemedDatePicker
                id="readiness-date"
                ariaLabel="Exam Date"
                value={examDate}
                onChange={setExamDate}
              />
            </div>

            <button
              type="button"
              className="btn primary readiness-plan-btn"
              disabled={creatingPlan || !examDate}
              onClick={handleBuildExamPlan}
            >
              {creatingPlan ? "Scheduling…" : "Build Backward Revision Plan"}
            </button>
          </div>
          {planResult && (
            <div style={{ marginTop: 12, fontSize: 13 }}>
              <CheckCircle2 size={14} style={{ verticalAlign: "middle", color: "var(--success)" }} />{" "}
              Added <strong>{planResult.tasksCreated}</strong> spaced-repetition tasks to your{" "}
              <Link to="/planner">Study Planner</Link> ({planResult.daysLeft} days until exam).
            </div>
          )}
        </Card>

        {loadingReadiness ? (
          <Skeleton h={220} />
        ) : readiness ? (
          <div className="stack" style={{ gap: 16 }}>
            <div className="learning-two-col">
              <Card>
                <Section title="Exam Readiness Score" sub={readiness.disclaimer}>
                  {readiness.status === "insufficient_data" ? (
                    <div className="empty-state" style={{ padding: "20px 0" }}>
                      <AlertTriangle size={24} style={{ color: "var(--warn)" }} />
                      <h4>Not enough data for {readiness.subjectName}</h4>
                      <p className="muted" style={{ fontSize: 13 }}>
                        Complete at least 3 topic attempts in this subject to compute your Readiness Score.
                      </p>
                      <Link className="btn primary sm" to="/quiz" state={{ subject: subjectId }}>
                        Practise {readiness.subjectName}
                      </Link>
                    </div>
                  ) : (
                    <div className="stack" style={{ gap: 10 }}>
                      <div className="row" style={{ alignItems: "baseline", gap: 12 }}>
                        <span style={{ fontSize: 40, fontWeight: 800, color: scoreColor(readiness.score) }}>
                          {readiness.score}%
                        </span>
                        <span className="muted" style={{ fontSize: 13 }}>
                          Confidence band: {readiness.confidenceBand.low}%–{readiness.confidenceBand.high}%
                        </span>
                      </div>
                      <div className="row" style={{ gap: 16, fontSize: 13, flexWrap: "wrap" }}>
                        <span>Syllabus coverage: <strong>{Math.round(readiness.coverage * 100)}%</strong></span>
                        {readiness.daysLeft !== null && (
                          <span>Days left: <strong>{readiness.daysLeft}</strong> ({readiness.pressure} pressure)</span>
                        )}
                      </div>
                      <code style={{ fontSize: 11, opacity: 0.8 }}>{readiness.formula}</code>
                    </div>
                  )}
                </Section>
              </Card>

              <Card>
                <Section title="Top 5 Revision Priorities" sub="Ranked by weight × (1 − decayed mastery × confidence)">
                  {readiness.topRevisionTopics.length === 0 ? (
                    <p className="muted">No topics tracked for this subject yet.</p>
                  ) : (
                    <div className="stack" style={{ gap: 8 }}>
                      {readiness.topRevisionTopics.map((t) => (
                        <div key={t.topicId} className="action-tile">
                          <div className="action-tile-body">
                            <div style={{ fontWeight: 600, fontSize: 13 }}>{t.topicId}</div>
                            <div className="muted" style={{ fontSize: 12 }}>
                              Weight {t.weight} · {t.attempts} attempts · {t.effectivePct}% effective
                            </div>
                          </div>
                          <div className="action-tile-actions row">
                            <Link className="btn ghost sm" to="/quiz" state={{ topic: t.topicId, subject: subjectId }}>
                              Practise
                            </Link>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </Section>
              </Card>
            </div>

            {/* Editable + AI-Suggested Weights (Q26 A+B) */}
            <Card>
              <Section
                title="Syllabus Topic Weights"
                sub="Equal (1.0) by default — edit to match your exam blueprint, or request AI suggestions"
                action={
                  <div className="row wrap" style={{ gap: 8 }}>
                    <button
                      type="button"
                      className="btn ghost sm"
                      disabled={!online || suggestingWeights}
                      onClick={handleSuggestWeights}
                    >
                      <Sliders size={14} /> {suggestingWeights ? "Suggesting…" : "AI Suggest Weights"}
                    </button>
                    <button
                      type="button"
                      className="btn primary sm"
                      disabled={savingWeights}
                      onClick={handleSaveWeights}
                    >
                      {savingWeights ? "Saving…" : "Save Weights"}
                    </button>
                  </div>
                }
              >
                {readiness.breakdown.length === 0 ? (
                  <p className="muted">No syllabus topics yet for {readiness.subjectName}.</p>
                ) : (
                  <div className="stack" style={{ gap: 8 }}>
                    {readiness.breakdown.map((b) => {
                      const suggested = readiness.aiSuggestedWeights?.[b.topicId];
                      return (
                        <div key={b.topicId} className="row wrap" style={{ justifyContent: "space-between", gap: 8 }}>
                          <span style={{ fontSize: 13, flex: "1 1 160px", minWidth: 0, overflowWrap: "anywhere" }}>{b.topicId}</span>
                          <div className="row wrap" style={{ gap: 8, alignItems: "center" }}>
                            {typeof suggested === "number" && (
                              <button
                                type="button"
                                className="badge"
                                title="AI suggestion (may be wrong) — click to apply"
                                onClick={() => setWeightsDraft((w) => ({ ...w, [b.topicId]: suggested }))}
                              >
                                AI suggestion: {suggested} (apply)
                              </button>
                            )}
                            <TextField
                              type="number"
                              className="input weight-num-input"
                              min="0.1"
                              max="10"
                              step="0.1"
                              aria-label={`Weight for ${b.topicId}`}
                              value={weightsDraft[b.topicId] ?? 1}
                              onChange={(e) =>
                                setWeightsDraft((w) => ({ ...w, [b.topicId]: Number(e.target.value) || 1 }))
                              }
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </Section>
            </Card>

            {/* Calibration (5B.9) */}
            <Card>
              <Section title="Exam Calibration" sub="Log your actual exam score afterwards to compare predicted vs actual">
                <form onSubmit={handleSaveCalibration} className="cal-form-row">
                  <div className="field cal-score-field">
                    <label htmlFor="cal-actual">Actual Score (%)</label>
                    <TextField
                      id="cal-actual"
                      type="number"
                      min="0"
                      max="100"
                      required
                      value={actualScore}
                      onChange={(e) => setActualScore(e.target.value)}
                    />
                  </div>
                  <div className="field cal-notes-field">
                    <label htmlFor="cal-notes">Notes (optional)</label>
                    <TextField
                      id="cal-notes"
                      type="text"
                      maxLength={500}
                      placeholder="e.g. Mock 1 or Final exam"
                      value={calNotes}
                      onChange={(e) => setCalNotes(e.target.value)}
                    />
                  </div>
                  <button
                    type="submit"
                    className="btn primary cal-submit-btn"
                    disabled={savingCal || readiness.score === null}
                  >
                    {savingCal ? "Logging…" : "Log Real Score"}
                  </button>
                </form>

                {readiness.calibrations?.length > 0 && (
                  <div className="stack" style={{ gap: 6, marginTop: 14 }}>
                    {readiness.calibrations.map((c) => (
                      <div key={c._id} className="row wrap" style={{ justifyContent: "space-between", gap: "4px 12px", fontSize: 13 }}>
                        <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>
                          Predicted <strong>{c.predictedScore}%</strong> → Actual <strong>{c.actualScore}%</strong>
                          {c.notes ? ` · ${c.notes}` : ""}
                        </span>
                        <span className="muted" style={{ fontVariantNumeric: "tabular-nums" }}>{new Date(c.createdAt).toLocaleDateString()}</span>
                      </div>
                    ))}
                  </div>
                )}
              </Section>
            </Card>
          </div>
        ) : null}
        </>
      )}
      </TabPanelMotion>
    </Page>
  );
}
