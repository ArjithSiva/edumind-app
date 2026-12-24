import { Link } from "react-router-dom";
import { Layers, Cpu, Database, ShieldCheck, ArrowRight, ArrowLeft } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { AiDataNotice } from "../components/AiDataNotice";

export default function About() {
  const { user } = useAuth();
  return (
    <div style={{ maxWidth: 880, margin: "0 auto", padding: "20px 16px 60px", display: "grid", gap: 20 }}>
      <div>
        <Link to={user ? "/" : "/login"} className="btn ghost sm" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          <ArrowLeft size={14} /> {user ? "Back to Dashboard" : "Back to Sign In"}
        </Link>
      </div>
      <div className="card pad">
        <span className="badge" style={{ marginBottom: 10 }}>Architecture Case Study</span>
        <h1 style={{ fontSize: "clamp(1.4rem, 1.1rem + 1.4vw, 2rem)", marginBottom: 8 }}>
          EduMind AI — Built to Scale on Free-Tier Seams
        </h1>
        <p className="muted" style={{ fontSize: 14.5, lineHeight: 1.65 }}>
          EduMind AI is a personalized MERN learning platform where quiz performance automatically reshapes your study plan,
          powered by a single idempotent Learning Engine, multi-provider AI routing (Groq + Google Gemini), and clean adapter seams.
        </p>
        <div className="row wrap" style={{ gap: 10, marginTop: 14 }}>
          <Link to="/" className="btn primary sm">Open App <ArrowRight size={14} /></Link>
          <Link to="/login" className="btn ghost sm">Sign in / Demo</Link>
        </div>
      </div>

      <div style={{ display: "grid", gap: 14, gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))" }}>
        <div className="card pad">
          <Cpu size={18} style={{ color: "var(--brand)", marginBottom: 8 }} />
          <h3 style={{ fontSize: 15, marginBottom: 6 }}>Multi-Provider AI Routing</h3>
          <p className="muted" style={{ fontSize: 13 }}>
            Dynamic model discovery (no hardcoded model lists), task-based routing (Groq for chat/STT, Gemini for structured JSON &amp; OCR), circuit breakers, and zero fake AI fallbacks.
          </p>
        </div>
        <div className="card pad">
          <Database size={18} style={{ color: "var(--brand)", marginBottom: 8 }} />
          <h3 style={{ fontSize: 15, marginBottom: 6 }}>O(1) Learning Engine</h3>
          <p className="muted" style={{ fontSize: 13 }}>
            A single <code>recordActivity()</code> choke point writes idempotent events and updates materialised <code>TopicMastery</code>, <code>DailyRollup</code>, and <code>UserStats</code> read models.
          </p>
        </div>
        <div className="card pad">
          <Layers size={18} style={{ color: "var(--brand)", marginBottom: 8 }} />
          <h3 style={{ fontSize: 15, marginBottom: 6 }}>5-Tab PWA &amp; Offline Mode</h3>
          <p className="muted" style={{ fontSize: 13 }}>
            Streamlined 5-tab navigation (Today, Tutor, Library, Practice, Me), zero-flash standalone splash screen, IndexedDB offline flashcards with queued review sync, and optional VAPID Web Push alerts.
          </p>
        </div>
        <div className="card pad">
          <ShieldCheck size={18} style={{ color: "var(--brand)", marginBottom: 8 }} />
          <h3 style={{ fontSize: 15, marginBottom: 6 }}>Security, Privacy &amp; Ops</h3>
          <p className="muted" style={{ fontSize: 13 }}>
            <code>httpOnly</code> cookies with <code>tokenVersion</code> revocation, Zod validation, HTTPS-only push SSRF checks, soft-dismiss notifications, <code>CRON_SECRET</code> reminders, and <code>userDataRegistry</code> completeness tests.
          </p>
        </div>
      </div>
      <div className="card pad">
        <h2 style={{ fontSize: 16, marginBottom: 8 }}>AI &amp; Data Privacy</h2>
        <AiDataNotice />
      </div>
    </div>
  );
}
