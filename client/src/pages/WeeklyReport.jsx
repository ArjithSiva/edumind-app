import { useEffect, useState } from "react";
import { Printer, FileBarChart, Mail } from "lucide-react";
import { api, errMsg } from "../api";
import { Banner, Page, Skeleton } from "../components/ui";
import { ReadAloudButton } from "../components/ReadAloudButton";

export default function WeeklyReport() {
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [emailStatus, setEmailStatus] = useState("");
  const [emailing, setEmailing] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const { data } = await api.get("/api/report/weekly");
        setReport(data);
      } catch (e) {
        setError(errMsg(e));
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  if (loading) return <Page><Skeleton rows={5} /></Page>;
  if (error) return <Page><Banner kind="error">{error}</Banner></Page>;
  if (!report) return null;

  const accuracy = report.thisWeek.questions
    ? Math.round((report.thisWeek.correct / report.thisWeek.questions) * 100)
    : 0;

  const summaryText = `Weekly report ending ${report.periodEndDay}. You studied ${report.thisWeek.minutes} minutes across ${report.thisWeek.activeDays} active days, answered ${report.thisWeek.questions} questions with ${accuracy}% accuracy, and hold a ${report.streak}-day streak.`;

  return (
    <Page>
    <div className="print-report">
      <div className="print-only print-report-meta">
        <strong>EduMind AI — Weekly Learning Report</strong>
        <span>Period ending {report.periodEndDay} · Level {report.level}</span>
      </div>
      <div className="card pad" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
        <div>
          <h2 style={{ margin: 0, display: "flex", alignItems: "center", gap: 8, fontSize: 18 }}>
            <FileBarChart size={18} /> Weekly Learning Report
          </h2>
          <p className="muted" style={{ margin: "4px 0 0", fontSize: 13 }}>
            7-day summary ending {report.periodEndDay} · Level {report.level}
          </p>
        </div>
        <div className="no-print" style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <ReadAloudButton text={summaryText} />
          <button
            type="button"
            className="btn ghost sm"
            disabled={emailing}
            onClick={async () => {
              setEmailing(true);
              setEmailStatus("");
              try {
                const { data } = await api.post("/api/report/weekly/email");
                setEmailStatus(data.message || "Weekly report emailed.");
              } catch (e) {
                setEmailStatus(errMsg(e, "Could not email weekly report."));
              } finally {
                setEmailing(false);
              }
            }}
          >
            <Mail size={14} /> {emailing ? "Sending…" : "Email report"}
          </button>
          <button type="button" className="btn primary sm" onClick={() => window.print()}>
            <Printer size={14} /> Print / PDF
          </button>
        </div>
      </div>
      {emailStatus && <Banner kind={emailStatus.toLowerCase().includes("sent") ? "success" : "warn"}>{emailStatus}</Banner>}

      <div className="stats-grid">
        <div className="card stat-card">
          <small className="muted">Study Minutes</small>
          <strong style={{ fontSize: 24 }}>{report.thisWeek.minutes}</strong>
          <small className="muted">prev week: {report.prevWeek.minutes}</small>
        </div>
        <div className="card stat-card">
          <small className="muted">Questions</small>
          <strong style={{ fontSize: 24 }}>{report.thisWeek.questions}</strong>
          <small className="muted">{accuracy}% accuracy</small>
        </div>
        <div className="card stat-card">
          <small className="muted">Active Days</small>
          <strong style={{ fontSize: 24 }}>{report.thisWeek.activeDays} / 7</strong>
          <small className="muted">Streak: {report.streak}d</small>
        </div>
        <div className="card stat-card">
          <small className="muted">Weekly XP</small>
          <strong style={{ fontSize: 24 }}>{report.thisWeek.xp}</strong>
          <small className="muted">Total XP: {report.xp}</small>
        </div>
      </div>

      <div style={{ display: "grid", gap: 16, gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))" }}>
        <section className="card pad">
          <h3 style={{ margin: "0 0 10px", fontSize: 15 }}>Needs Focus</h3>
          {report.weakTopics.length === 0 ? (
            <p className="muted" style={{ fontSize: 13 }}>No weak topics flagged yet.</p>
          ) : (
            <ul style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 6 }}>
              {report.weakTopics.map((t) => (
                <li key={`${t.subjectId}:${t.topicId}`}>{t.topicId} ({Math.round((t.decayedMastery || 0) * 100)}%)</li>
              ))}
            </ul>
          )}
        </section>

        <section className="card pad">
          <h3 style={{ margin: "0 0 10px", fontSize: 15 }}>Recommended Next Actions</h3>
          {report.nextActions.length === 0 ? (
            <p className="muted" style={{ fontSize: 13 }}>Keep up your current study cadence.</p>
          ) : (
            <ul style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 6 }}>
              {report.nextActions.map((a, i) => (
                <li key={i}>{a.label || a.title || JSON.stringify(a)}</li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
    </Page>
  );
}
