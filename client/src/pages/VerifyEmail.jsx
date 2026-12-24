import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { MailCheck } from "lucide-react";
import { api, errMsg } from "../api";
import { Banner, Skeleton } from "../components/ui";

export default function VerifyEmail() {
  const [params] = useSearchParams();
  const token = params.get("token") || "";
  const [status, setStatus] = useState(token ? "loading" : "error");
  const [message, setMessage] = useState(token ? "" : "Missing verification token.");

  useEffect(() => {
    if (!token) return;
    api
      .post("/api/auth/verify-email/confirm", { token })
      .then(({ data }) => {
        setStatus("success");
        setMessage(data.message || "Email verified successfully.");
      })
      .catch((err) => {
        setStatus("error");
        setMessage(errMsg(err, "That verification link is invalid or has expired."));
      });
  }, [token]);

  return (
    <div className="auth-panel" style={{ minHeight: "100dvh" }}>
      <div className="auth-form card pad" style={{ textAlign: "center" }}>
        <span className="ring" style={{ marginBottom: 12 }}>
          <MailCheck size={22} />
        </span>
        <h1 style={{ fontSize: 20, marginBottom: 10 }}>Email Verification</h1>
        {status === "loading" && <Skeleton rows={2} />}
        {status === "success" && <Banner kind="success">{message}</Banner>}
        {status === "error" && <Banner kind="error">{message}</Banner>}
        <p style={{ marginTop: 16 }}>
          <Link to="/" className="btn ghost sm">Go to EduMind AI</Link>
        </p>
      </div>
    </div>
  );
}
