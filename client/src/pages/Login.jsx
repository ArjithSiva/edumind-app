import { useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { m } from "motion/react";
import { BookOpen, Target, TrendingUp, Users } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { Banner, PasswordInput } from "../components/ui";
import { InstallAppButton } from "../components/InstallAppButton";
import { api } from "../api";

const POINTS = [
  { icon: Target, title: "A plan that reacts to your scores", body: "Score badly on recursion and it moves to the top of tomorrow's plan. Automatically." },
  { icon: TrendingUp, title: "Progress you can actually read", body: "Subject averages, weak topics and a trend line built from every quiz you've taken." },
  { icon: Users, title: "Never stuck on a doubt", body: "Ask the AI tutor by typing or voice, and study alongside friends in invite-code groups." },
];

export default function Login() {
  const { login, loginDemo, errMsg } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [resetMsg, setResetMsg] = useState("");
  const [resetBusy, setResetBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [demoBusy, setDemoBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await login(email.trim(), password);
      navigate(location.state?.from || "/", { replace: true });
    } catch (err) {
      setError(errMsg(err, "Couldn't sign you in."));
    } finally {
      setBusy(false);
    }
  }

  async function handleDemo() {
    setError("");
    setDemoBusy(true);
    try {
      await loginDemo();
      navigate(location.state?.from || "/", { replace: true });
    } catch (err) {
      setError(errMsg(err, "Couldn't start the demo session."));
    } finally {
      setDemoBusy(false);
    }
  }

  return (
    <div className="auth">
      <aside className="auth-aside">
        <m.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          style={{ position: "relative", zIndex: 1 }}
        >
          <div className="row" style={{ gap: 10, marginBottom: 26 }}>
            <span className="mark" style={{ width: 32, height: 32, borderRadius: 10, background: "rgba(255,255,255,.14)", display: "grid", placeItems: "center" }}>
              <BookOpen size={17} />
            </span>
            <b style={{ fontFamily: "var(--display)", fontSize: 17 }}>EduMind AI</b>
          </div>

          <h2>Learning that adapts to how you actually perform.</h2>
          <p>
            Most study apps give everyone the same plan. EduMind reads your quiz results
            and rebuilds your week around the topics you're getting wrong.
          </p>

          <div className="auth-points">
            {POINTS.map((p, i) => (
              <m.div
                key={p.title}
                className="auth-point"
                initial={{ opacity: 0, x: -12 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.15 + i * 0.09, duration: 0.4 }}
              >
                <span className="dot"><p.icon size={15} /></span>
                <span><b>{p.title}</b><small>{p.body}</small></span>
              </m.div>
            ))}
          </div>
        </m.div>
      </aside>

      <div className="auth-panel">
        <m.form
          className="auth-form"
          onSubmit={submit}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
        >
          <h1>Welcome back</h1>
          <p>Sign in to pick up where you left off.</p>

          {error && <Banner kind="error">{error}</Banner>}
          {resetMsg && <Banner kind="success">{resetMsg}</Banner>}

          <div className="field">
            <label htmlFor="email">Email</label>
            <input id="email" name="email" type="email" value={email} autoComplete="username"
              spellCheck={false} enterKeyHint="next"
              onChange={(e) => setEmail(e.target.value)} required />
          </div>

          <div className="field">
            <div className="row" style={{ justifyContent: "space-between", marginBottom: 6 }}>
              <label htmlFor="password" style={{ margin: 0 }}>Password</label>
              <button
                type="button"
                className="link-btn"
                disabled={resetBusy}
                onClick={async () => {
                  setError("");
                  setResetMsg("");
                  if (!email.trim()) return setError("Enter your email above first, then click Forgot password.");
                  setResetBusy(true);
                  try {
                    const { data } = await api.post("/api/auth/forgot-password", { email: email.trim() });
                    setResetMsg(data.message || "If an account exists, we sent a password reset link.");
                  } catch (err) {
                    setError(errMsg(err, "Could not request password reset."));
                  } finally {
                    setResetBusy(false);
                  }
                }}
              >
                {resetBusy ? "Sending…" : "Forgot password?"}
              </button>
            </div>
            <PasswordInput id="password" name="password" value={password} autoComplete="current-password"
              enterKeyHint="done"
              onChange={(e) => setPassword(e.target.value)} required />
          </div>

          <button className="btn full" type="submit" disabled={busy || demoBusy}>
            {busy ? <><span className="spinner" /> Signing in…</> : "Sign in"}
          </button>

          <div style={{ display: "flex", alignItems: "center", gap: 10, margin: "14px 0" }}>
            <span style={{ flex: 1, height: 1, background: "var(--line)" }} />
            <span className="muted" style={{ fontSize: 12 }}>or</span>
            <span style={{ flex: 1, height: 1, background: "var(--line)" }} />
          </div>

          <button className="btn outline full" type="button" onClick={handleDemo} disabled={busy || demoBusy}>
            {demoBusy ? <><span className="spinner" /> Opening demo…</> : "Try demo account"}
          </button>
          <p className="muted" style={{ textAlign: "center", marginTop: 6, fontSize: 12 }}>
            Explores a seeded sample learner — 100 AI calls/day
          </p>

          <div style={{ marginTop: 12 }}>
            <InstallAppButton variant="ghost" label="Install App" />
          </div>

          <p className="muted" style={{ textAlign: "center", marginTop: 18, fontSize: 13 }}>
            New here? <Link to="/register">Create an account</Link>
          </p>
        </m.form>
      </div>
    </div>
  );
}
