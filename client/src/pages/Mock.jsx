import { useEffect, useState, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import {
  ClipboardCheck, Clock, Flag, CheckCircle2, ArrowRight,
  Play, RotateCcw, AlertTriangle, Code2, Sparkles,
} from "lucide-react";
import { api, errMsg } from "../api";
import { useAuth } from "../context/AuthContext";
import { useOnlineStatus } from "../hooks/useOnlineStatus";
import { ModelPicker } from "../components/ModelPicker";
import { ThemedSelect } from "../components/SearchableSelect";
import { ThemedCheckbox } from "../components/ThemedCheckbox";
import { Page, Card, Section, Banner, Skeleton, scoreColor, timeAgo } from "../components/ui";
import { TextField } from "../components/TextField";

const MODES = [
  { id: "aptitude", label: "Aptitude Test", desc: "Deterministic quant + optional AI-verified verbal & logical" },
  { id: "technical", label: "Technical Interview", desc: "Adaptive Q&A with rubric grading (code reviewed statically)" },
  { id: "hr", label: "HR / Behavioural", desc: "STAR-framework interview practice with model answers" },
  { id: "exam", label: "Subject Exam", desc: "Timed subject-level MCQ exam with negative marking option" },
];

function formatCountdown(ms) {
  const sec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export default function Mock() {
  const { user } = useAuth();
  const online = useOnlineStatus();
  const navigate = useNavigate();

  const [sessions, setSessions] = useState([]);
  const [quota, setQuota] = useState({ dailyLimit: 5, sessionsLeftToday: 5 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Setup state
  const [kind, setKind] = useState("aptitude");
  const [subjectId, setSubjectId] = useState(user?.subjects?.[0] || "General");
  const [roleId, setRoleId] = useState("Backend Developer");
  const [difficulty, setDifficulty] = useState("Medium");
  const [count, setCount] = useState(10);
  const [durationMinutes, setDurationMinutes] = useState(15);
  const [negativeMarking, setNegativeMarking] = useState(false);
  const [includeVerbalLogical, setIncludeVerbalLogical] = useState(false);
  const [starting, setStarting] = useState(false);

  // Active session state
  const [activeSession, setActiveSession] = useState(null);
  const [items, setItems] = useState([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [remainingMs, setRemainingMs] = useState(0);
  const [interviewAnswer, setInterviewAnswer] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const itemStartRef = useRef(Date.now());

  const loadList = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const { data } = await api.get("/api/mock");
      setSessions(data.sessions || []);
      setQuota({ dailyLimit: data.dailyLimit, sessionsLeftToday: data.sessionsLeftToday });
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadList();
  }, [loadList]);

  const submittingRef = useRef(false);
  const handleSubmitSession = useCallback(async (sessionId) => {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    setError("");
    try {
      const { data } = await api.post(`/api/mock/sessions/${sessionId}/submit`);
      setActiveSession(data.session);
      setItems(data.items || []);
      await loadList();
    } catch (err) {
      setError(errMsg(err));
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }, [loadList]);

  // Server-authoritative timer
  useEffect(() => {
    if (!activeSession || activeSession.status !== "in_progress") return;
    const tick = () => {
      const ms = new Date(activeSession.expiresAt).getTime() - Date.now();
      setRemainingMs(Math.max(0, ms));
      if (ms <= 0) {
        clearInterval(id); // auto-submit once; the manual Submit button stays available if it fails
        handleSubmitSession(activeSession._id);
      }
    };
    const id = setInterval(tick, 1000);
    tick();
    return () => clearInterval(id);
  }, [activeSession, handleSubmitSession]);

  async function handleStart(e) {
    e.preventDefault();
    setStarting(true);
    setError("");
    setNotice("");
    try {
      const { data } = await api.post("/api/mock/sessions", {
        kind,
        subjectId,
        roleId: kind === "technical" || kind === "hr" ? roleId : "",
        count: kind === "technical" || kind === "hr" ? Math.min(10, Math.max(3, Number(count))) : Number(count),
        durationMinutes: Number(durationMinutes),
        negativeMarking,
        difficulty,
        includeVerbalLogical,
      });
      setActiveSession(data.session);
      setItems(data.items || []);
      setCurrentIdx(0);
      itemStartRef.current = Date.now();
      setQuota((q) => ({ ...q, sessionsLeftToday: data.sessionsLeftToday }));
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setStarting(false);
    }
  }

  async function openSession(id) {
    setError("");
    try {
      const { data } = await api.get(`/api/mock/sessions/${id}`);
      setActiveSession(data.session);
      setItems(data.items || []);
      setCurrentIdx(0);
      itemStartRef.current = Date.now();
    } catch (err) {
      setError(errMsg(err));
    }
  }

  async function saveMcqAnswer(idx, answerVal, markedForReview) {
    const spent = Date.now() - itemStartRef.current;
    itemStartRef.current = Date.now();
    setItems((prev) =>
      prev.map((it) =>
        it.index === idx
          ? {
              ...it,
              userAnswer: answerVal !== undefined ? answerVal : it.userAnswer,
              markedForReview: markedForReview !== undefined ? markedForReview : it.markedForReview,
            }
          : it
      )
    );
    try {
      await api.patch(`/api/mock/sessions/${activeSession._id}/answer`, {
        itemIndex: idx,
        answer: answerVal,
        markedForReview,
        timeSpentMs: spent,
      });
    } catch (err) {
      setError(errMsg(err));
    }
  }

  async function handleSubmitInterviewAnswer(e) {
    e.preventDefault();
    if (!interviewAnswer.trim()) return;
    setSubmitting(true);
    setError("");
    const spent = Date.now() - itemStartRef.current;
    itemStartRef.current = Date.now();
    try {
      const { data } = await api.post(`/api/mock/sessions/${activeSession._id}/interview-answer`, {
        itemIndex: currentIdx,
        answer: interviewAnswer.trim(),
        timeSpentMs: spent,
      });
      setInterviewAnswer("");
      setItems((prev) => {
        const updated = prev.map((it) => (it.index === currentIdx ? data.evaluatedItem : it));
        return data.nextItem ? [...updated, data.nextItem] : updated;
      });
      if (data.nextItem) {
        setCurrentIdx((i) => i + 1);
      }
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleFlagItem(itemId) {
    const reason = window.prompt("Optional note on why you disagree with this grade:") || "Disagreed with AI grade";
    try {
      await api.post(`/api/mock/items/${itemId}/flag`, { reason });
      setItems((prev) => prev.map((it) => (it._id === itemId ? { ...it, flaggedDisagree: true } : it)));
      setNotice("Feedback logged for review.");
    } catch (err) {
      setError(errMsg(err));
    }
  }

  const currentItem = items[currentIdx];

  return (
    <Page>
      {error && <Banner kind="error">{error}</Banner>}
      {notice && <Banner kind="success">{notice}</Banner>}

      {!activeSession ? (
        <div className="stack" style={{ gap: 16 }}>
          <Card>
            <Section
              title="Mock Interview & Exam Arena"
              sub="Deterministic quantitative aptitude + AI-verified verbal/logical & rubric-graded interviews"
              action={
                <span className="badge">
                  {quota.sessionsLeftToday} / {quota.dailyLimit} sessions left today
                </span>
              }
            >
              <div className="mock-modes-grid" style={{ marginBottom: 16 }}>
                {MODES.map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    className={`mock-mode-card ${kind === mode.id ? "active" : ""}`}
                    onClick={() => setKind(mode.id)}
                  >
                    <strong>{mode.label}</strong>
                    <span className="muted" style={{ fontSize: 12 }}>{mode.desc}</span>
                  </button>
                ))}
              </div>

              <form onSubmit={handleStart} className="stack" style={{ gap: 12 }}>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(150px, 100%), 1fr))", gap: 12, alignItems: "end" }}>
                  {(kind === "technical" || kind === "hr") ? (
                    <div className="field" style={{ marginBottom: 0 }}>
                      <label htmlFor="mock-role">Target Role</label>
                      <TextField
                        id="mock-role"
                        className="input"
                        type="text"
                        value={roleId}
                        onChange={(e) => setRoleId(e.target.value)}
                      />
                    </div>
                  ) : (
                    <div className="field" style={{ marginBottom: 0 }}>
                      <label htmlFor="mock-subject">Subject</label>
                      <ThemedSelect
                        id="mock-subject"
                        value={subjectId}
                        onChange={(val) => setSubjectId(val)}
                        options={(user?.subjects?.length ? user.subjects : ["General"]).map((s) => ({ value: s, label: s }))}
                      />
                    </div>
                  )}

                  <div className="field" style={{ marginBottom: 0 }}>
                    <label htmlFor="mock-diff">Difficulty</label>
                    <ThemedSelect
                      id="mock-diff"
                      value={difficulty}
                      onChange={(val) => setDifficulty(val)}
                      options={[
                        { value: "Easy", label: "Easy" },
                        { value: "Medium", label: "Medium" },
                        { value: "Hard", label: "Hard" },
                      ]}
                    />
                  </div>

                  <div className="field" style={{ marginBottom: 0 }}>
                    <label htmlFor="mock-count">Questions</label>
                    <TextField
                      id="mock-count"
                      className="input"
                      type="number"
                      min="3"
                      max={kind === "technical" || kind === "hr" ? 10 : 20}
                      value={count}
                      onChange={(e) => setCount(e.target.value)}
                    />
                  </div>

                  <div className="field" style={{ marginBottom: 0 }}>
                    <label htmlFor="mock-mins">Minutes</label>
                    <TextField
                      id="mock-mins"
                      className="input"
                      type="number"
                      min="5"
                      max="120"
                      value={durationMinutes}
                      onChange={(e) => setDurationMinutes(e.target.value)}
                    />
                  </div>
                </div>

                <div className="row wrap" style={{ gap: 10, alignItems: "center" }}>
                  {(kind === "aptitude" || kind === "exam") && (
                    <div className="checkbox-row" onClick={() => setNegativeMarking((v) => !v)}>
                      <ThemedCheckbox
                        ariaLabel="Negative marking"
                        checked={negativeMarking}
                        onChange={setNegativeMarking}
                      />
                      <span>Negative marking (−0.25)</span>
                    </div>
                  )}
                  {kind === "aptitude" && (
                    <div className="checkbox-row" onClick={() => setIncludeVerbalLogical((v) => !v)}>
                      <ThemedCheckbox
                        ariaLabel="Include AI-verified verbal and logical items"
                        checked={includeVerbalLogical}
                        onChange={setIncludeVerbalLogical}
                      />
                      <span>Include AI-verified verbal &amp; logical items</span>
                    </div>
                  )}
                  {(kind !== "aptitude" || includeVerbalLogical) && <ModelPicker feature="interview" />}
                </div>

                <div>
                  <button
                    type="submit"
                    className="btn primary"
                    disabled={starting || quota.sessionsLeftToday <= 0 || (!online && (kind !== "aptitude" || includeVerbalLogical))}
                  >
                    <Play size={15} /> {starting ? "Preparing…" : "Start Mock Session"}
                  </button>
                </div>
              </form>
            </Section>
          </Card>

          <Card>
            <Section title="Recent Mock Sessions">
              {loading ? (
                <Skeleton h={100} />
              ) : sessions.length === 0 ? (
                <p className="muted">No mock sessions yet. Start one above!</p>
              ) : (
                <div className="stack" style={{ gap: 8 }}>
                  {sessions.map((s) => (
                    <div key={s._id} className="action-tile">
                      <div>
                        <div style={{ fontWeight: 600, fontSize: 14, textTransform: "capitalize" }}>
                          {s.kind} · {s.roleId || s.subjectId} ({s.config?.difficulty})
                        </div>
                        <div className="muted" style={{ fontSize: 12 }}>
                          {s.status === "submitted"
                            ? `Score: ${s.percentage}%`
                            : "In progress"} · {timeAgo(s.createdAt)}
                        </div>
                      </div>
                      <button type="button" className="btn ghost sm" onClick={() => openSession(s._id)}>
                        {s.status === "in_progress" ? "Resume" : "Review"} <ArrowRight size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </Section>
          </Card>
        </div>
      ) : activeSession.status === "in_progress" ? (
        /* -------------------------------------------------- LIVE RUNNER */
        <div className="stack" style={{ gap: 16 }}>
          <Card>
            <div className="row" style={{ justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
              <div className="row" style={{ gap: 10 }}>
                <strong style={{ textTransform: "capitalize" }}>
                  {activeSession.kind} Mock
                </strong>
                <span className="badge">
                  Question {currentIdx + 1} / {activeSession.kind === "technical" || activeSession.kind === "hr" ? activeSession.config?.count : items.length}
                </span>
              </div>
              <div className="row" style={{ gap: 10 }}>
                <span className="badge" style={{ color: remainingMs < 60000 ? "var(--danger)" : undefined }}>
                  <Clock size={13} /> {formatCountdown(remainingMs)}
                </span>
                <button
                  type="button"
                  className="btn primary sm"
                  disabled={submitting}
                  onClick={() => handleSubmitSession(activeSession._id)}
                >
                  {submitting ? "Submitting…" : "Finish & Submit"}
                </button>
              </div>
            </div>

            {/* Question Palette */}
            <div className="row" style={{ gap: 6, flexWrap: "wrap", marginTop: 12 }}>
              {items.map((it, idx) => {
                const answered = it.userAnswer !== undefined && it.userAnswer !== null && it.userAnswer !== -1;
                return (
                  <button
                    key={it.index}
                    type="button"
                    className={`palette-btn ${idx === currentIdx ? "current" : ""} ${answered ? "answered" : ""} ${it.markedForReview ? "review" : ""}`}
                    onClick={() => { setCurrentIdx(idx); itemStartRef.current = Date.now(); }}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>
          </Card>

          {currentItem && (
            <Card>
              {activeSession.kind === "aptitude" || activeSession.kind === "exam" ? (
                <div className="stack" style={{ gap: 14 }}>
                  <div className="row" style={{ justifyContent: "space-between" }}>
                    <span className="badge">{currentItem.topicId}</span>
                    <button
                      type="button"
                      className="btn ghost sm"
                      onClick={() => saveMcqAnswer(currentItem.index, undefined, !currentItem.markedForReview)}
                    >
                      <Flag size={13} /> {currentItem.markedForReview ? "Marked for review" : "Mark for review"}
                    </button>
                  </div>

                  <p style={{ fontSize: 16, fontWeight: 600, margin: 0 }}>{currentItem.prompt}</p>

                  <div className="stack" style={{ gap: 8 }}>
                    {currentItem.options.map((opt, oIdx) => {
                      const selected = currentItem.userAnswer === oIdx;
                      return (
                        <button
                          key={oIdx}
                          type="button"
                          className={`option-btn ${selected ? "selected" : ""}`}
                          onClick={() => saveMcqAnswer(currentItem.index, oIdx, undefined)}
                        >
                          <span>{String.fromCharCode(65 + oIdx)}.</span>
                          <span>{opt}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="row" style={{ justifyContent: "space-between" }}>
                    <button
                      type="button"
                      className="btn ghost"
                      disabled={currentIdx === 0}
                      onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      className="btn primary"
                      disabled={currentIdx >= items.length - 1}
                      onClick={() => setCurrentIdx((i) => Math.min(items.length - 1, i + 1))}
                    >
                      Next
                    </button>
                  </div>
                </div>
              ) : (
                /* Technical / HR Interview Runner */
                <div className="stack" style={{ gap: 14 }}>
                  <div className="row" style={{ justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
                    <span className="badge">{currentItem.topicId} · {currentItem.difficulty}</span>
                    {activeSession.kind === "technical" && (
                      <span className="badge">
                        <Code2 size={13} /> Code answers reviewed statically (not executed)
                      </span>
                    )}
                  </div>

                  <p style={{ fontSize: 16, fontWeight: 600, margin: 0 }}>{currentItem.prompt}</p>

                  {currentItem.evaluation ? (
                    <div className="stack" style={{ gap: 10 }}>
                      <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
                        <span className="badge">AI-graded, may be wrong</span>
                        <strong>Score: {currentItem.evaluation.score} / 10</strong>
                        {!currentItem.flaggedDisagree && (
                          <button type="button" className="btn ghost sm" onClick={() => handleFlagItem(currentItem._id)}>
                            <AlertTriangle size={13} /> Disagree with this grade
                          </button>
                        )}
                      </div>
                      <p className="muted" style={{ fontSize: 13, margin: 0 }}>
                        <strong>Model Answer:</strong> {currentItem.evaluation.modelAnswer}
                      </p>
                    </div>
                  ) : (
                    <form onSubmit={handleSubmitInterviewAnswer} className="stack" style={{ gap: 10 }}>
                      <textarea
                        rows={6}
                        placeholder={
                          activeSession.kind === "hr"
                            ? "Answer using STAR (Situation, Task, Action, Result)…"
                            : "Write your explanation or code here…"
                        }
                        value={interviewAnswer}
                        onChange={(e) => setInterviewAnswer(e.target.value)}
                        style={{ fontSize: 16 }}
                      />
                      <button type="submit" className="btn primary" disabled={submitting || !online}>
                        <Sparkles size={15} /> {submitting ? "Evaluating…" : "Submit & Get Rubric Feedback"}
                      </button>
                    </form>
                  )}
                </div>
              )}
            </Card>
          )}
        </div>
      ) : (
        /* -------------------------------------------------- REVIEW & REPORT */
        <div className="stack" style={{ gap: 16 }}>
          <Card>
            <div className="row" style={{ justifyContent: "space-between", flexWrap: "wrap", gap: 12 }}>
              <div>
                <div className="muted" style={{ fontSize: 12 }}>Mock Session Report</div>
                <div style={{ fontSize: 34, fontWeight: 800, color: scoreColor(activeSession.percentage) }}>
                  {activeSession.percentage}%
                </div>
                <div className="muted" style={{ fontSize: 13 }}>
                  Score: {activeSession.score} / {activeSession.total}
                </div>
              </div>
              <button
                type="button"
                className="btn ghost"
                onClick={() => { setActiveSession(null); setItems([]); }}
              >
                <RotateCcw size={14} /> Back to Mock Arena
              </button>
            </div>

            {activeSession.report?.actions?.length > 0 && (
              <div className="stack" style={{ gap: 8, marginTop: 16 }}>
                <strong style={{ fontSize: 14 }}>Recommended Next Actions</strong>
                {activeSession.report.actions.map((a, i) => (
                  <div key={i} className="action-tile">
                    <div className="action-tile-body">
                      <div style={{ fontWeight: 600, fontSize: 13 }}>{a.title}</div>
                      <div className="muted" style={{ fontSize: 12 }}>{a.reason}</div>
                    </div>
                    <div className="row wrap action-tile-actions" style={{ gap: 6 }}>
                      <button
                        type="button"
                        className="btn ghost sm"
                        onClick={() => navigate("/tutor", { state: { topic: a.topicId } })}
                      >
                        Ask Tutor
                      </button>
                      <button
                        type="button"
                        className="btn primary sm"
                        onClick={() => navigate("/quiz", { state: { topic: a.topicId } })}
                      >
                        Practise
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card>
            <Section title="Item-by-Item Review">
              <div className="stack" style={{ gap: 12 }}>
                {items.map((it) => (
                  <div key={it._id} className="action-tile" style={{ flexDirection: "column", alignItems: "stretch" }}>
                    <div className="row" style={{ justifyContent: "space-between", fontSize: 13 }}>
                      <strong>Q{it.index + 1} · {it.topicId}</strong>
                      {it.evaluation ? (
                        <span className="badge">AI-graded: {it.evaluation.score}/10</span>
                      ) : (
                        <span style={{ color: it.userAnswer === it.answerKey ? "var(--success)" : "var(--danger)" }}>
                          {it.userAnswer === it.answerKey ? <CheckCircle2 size={14} /> : "Incorrect"}
                        </span>
                      )}
                    </div>
                    <p style={{ margin: "4px 0", fontSize: 14 }}>{it.prompt}</p>
                    {it.explanation && (
                      <p className="muted" style={{ margin: 0, fontSize: 12 }}>
                        <strong>Explanation:</strong> {it.explanation}
                      </p>
                    )}
                    {it.evaluation && (
                      <div className="row" style={{ justifyContent: "space-between", marginTop: 6, flexWrap: "wrap", gap: 8 }}>
                        <span className="muted" style={{ fontSize: 12 }}>
                          AI-graded, may be wrong · Model answer: {it.evaluation.modelAnswer}
                        </span>
                        {!it.flaggedDisagree && (
                          <button type="button" className="btn ghost sm" onClick={() => handleFlagItem(it._id)}>
                            Disagree with this grade
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </Section>
          </Card>
        </div>
      )}
    </Page>
  );
}
