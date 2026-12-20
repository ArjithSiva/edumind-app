import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { KeyRound } from "lucide-react";
import { api, errMsg } from "../api";
import { Banner } from "../components/ui";

export default function ResetPassword() {
  const [params] = useSearchParams();
  const token = params.get("token") || "";
  const [newPassword, setNewPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  async function submit(e) {
    e.preventDefault();
    setError("");
    setMsg("");
    if (newPassword.length < 8) return setError("Password must be at least 8 characters.");
    if (newPassword !== confirm) return setError("Passwords do not match.");
    setBusy(true);
    try {
      const { data } = await api.post("/api/auth/reset-password", { token, newPassword });
      setMsg(data.message || "Password reset successfully.");
      setNewPassword("");
      setConfirm("");
    } catch (err) {
      setError(errMsg(err, "That reset link is invalid or expired."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-panel" style={{ minHeight: "100dvh" }}>
      <form className="auth-form card pad" onSubmit={submit}>
        <div className="row" style={{ gap: 10, marginBottom: 14 }}>
          <span className="ring" style={{ margin: 0, width: 40, height: 40, borderRadius: 12 }}>
            <KeyRound size={18} />
          </span>
          <div>
            <h1 style={{ fontSize: 20, margin: 0 }}>Set a new password</h1>
            <p className="muted" style={{ margin: 0, fontSize: 12.5 }}>Choose a strong password (8+ characters).</p>
          </div>
        </div>

        {!token && <Banner kind="error">Missing reset token. Request a new password reset link from the login page.</Banner>}
        {error && <Banner kind="error">{error}</Banner>}
        {msg && <Banner kind="success">{msg}</Banner>}

        {token && !msg && (
          <>
            <div className="field">
              <label htmlFor="rp-new">New password</label>
              <input id="rp-new" type="password" autoComplete="new-password" minLength={8}
                value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required />
            </div>
            <div className="field">
              <label htmlFor="rp-conf">Confirm new password</label>
              <input id="rp-conf" type="password" autoComplete="new-password" minLength={8}
                value={confirm} onChange={(e) => setConfirm(e.target.value)} required />
            </div>
            <button className="btn full" type="submit" disabled={busy}>
              {busy ? "Resetting…" : "Reset password"}
            </button>
          </>
        )}

        <p className="muted" style={{ textAlign: "center", marginTop: 16, fontSize: 13 }}>
          <Link to="/login">Back to sign in</Link>
        </p>
      </form>
    </div>
  );
}
