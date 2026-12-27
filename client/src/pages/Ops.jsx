import { useEffect, useState } from "react";
import { Activity, Flag, RefreshCw, Mail } from "lucide-react";
import { api, errMsg } from "../api";
import { Banner, Page, Skeleton } from "../components/ui";
import { ThemedSwitch } from "../components/ThemedSwitch";

export default function Ops() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [mailMsg, setMailMsg] = useState("");
  const [mailBusy, setMailBusy] = useState(false);

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await api.get("/api/ops");
      setData(res.data);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const toggleFlag = async (name, enabled) => {
    try {
      const res = await api.patch("/api/ops/flags", { name, enabled });
      setData((prev) => ({ ...prev, flags: res.data.flags }));
    } catch (e) {
      setError(errMsg(e));
    }
  };

  if (loading) return <Page><Skeleton rows={5} /></Page>;
  if (error) return <Page><Banner kind="error">{error}</Banner></Page>;
  if (!data) return null;

  return (
    <Page>
    <div className="stack">
      <div className="card pad" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <div>
          <h2 style={{ margin: 0, display: "flex", alignItems: "center", gap: 8, fontSize: 18 }}>
            <Activity size={18} /> Owner Ops Dashboard
          </h2>
          <p className="muted" style={{ margin: "4px 0 0", fontSize: 13 }}>
            Active provider: {data.providerHealth.activeProvider} ({data.providerHealth.activeModel})
          </p>
        </div>
        <button type="button" className="btn ghost sm" onClick={load}>
          <RefreshCw size={14} /> Refresh
        </button>
      </div>

      <div className="stats-grid">
        <div className="card stat-card">
          <small className="muted">24h AI Calls</small>
          <strong style={{ fontSize: 22 }}>{data.latency24h.count}</strong>
          <small className="muted">Error rate: {data.latency24h.errorRate}%</small>
        </div>
        <div className="card stat-card">
          <small className="muted">Latency p50 / p95</small>
          <strong style={{ fontSize: 22 }}>{data.latency24h.p50Ms}ms / {data.latency24h.p95Ms}ms</strong>
        </div>
        <div className="card stat-card">
          <small className="muted">Collections</small>
          <strong style={{ fontSize: 16 }}>
            {data.collections.users} users · {data.collections.quizzes} quizzes · {data.collections.flashcards} cards
          </strong>
        </div>
        <div className="card stat-card">
          <small className="muted">Cache / Rate Limits</small>
          <strong style={{ fontSize: 16 }}>
            {data.cache?.mode === "redis" ? "Upstash Redis" : "Mongo Fallback"}
          </strong>
          <small className="muted">
            {data.cache?.latencyMs != null ? `${data.cache.latencyMs}ms ping · ` : ""}
            {data.cache?.ok ? "healthy" : "degraded"}
          </small>
        </div>
        <div className="card stat-card">
          <small className="muted">Email (Resend)</small>
          <strong style={{ fontSize: 16 }}>{data.mail?.provider || "disabled"}</strong>
          <small className="muted">
            {data.mail?.configured ? `from: ${data.mail.fromDomain || "configured"}` : "not configured"}
          </small>
          <button
            type="button"
            className="btn ghost sm"
            style={{ marginTop: 8, alignSelf: "flex-start" }}
            disabled={mailBusy || !data.mail?.configured}
            onClick={async () => {
              setMailBusy(true);
              setMailMsg("");
              try {
                const res = await api.post("/api/ops/mail/test", {});
                setMailMsg(`Test email sent (id: ${res.data.id || "ok"})`);
              } catch (e) {
                setMailMsg(errMsg(e, "Failed to send test email."));
              } finally {
                setMailBusy(false);
              }
            }}
          >
            <Mail size={13} /> {mailBusy ? "Sending…" : "Send test email"}
          </button>
          {mailMsg && <small className="muted" style={{ marginTop: 4 }}>{mailMsg}</small>}
        </div>
        <div className="card stat-card">
          <small className="muted">Media Storage</small>
          <strong style={{ fontSize: 16 }}>
            {data.media?.mode === "cloudinary" ? "Cloudinary" : "Inline Fallback"}
          </strong>
          <small className="muted">{data.media?.configured ? "signed direct upload" : "keys unset"}</small>
        </div>
        <div className="card stat-card">
          <small className="muted">Web Push (VAPID)</small>
          <strong style={{ fontSize: 22 }}>{data.push?.subscriptions ?? 0}</strong>
          <small className="muted">{data.push?.configured ? "active VAPID keys" : "keys not configured"}</small>
        </div>
      </div>

      <section className="card pad">
        <div className="row wrap" style={{ justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 10 }}>
          <h3 style={{ margin: 0, fontSize: 16 }}>Retention &amp; Storage Preview</h3>
          <span className="tag amber">READ-ONLY DRY-RUN</span>
        </div>
        <p className="muted" style={{ fontSize: 12.5, marginTop: 0 }}>
          Preview only — zero automatic deletions are executed until verified email delivery is enabled. Admins and demo accounts are exempt.
        </p>
        <div className="grid g3" style={{ gap: 10 }}>
          <div style={{ padding: 12, border: "1px solid var(--border)", borderRadius: 10 }}>
            <small className="muted">60d inactive (warn)</small>
            <div style={{ fontSize: 20, fontWeight: 700 }}>{data.retentionDryRun?.warn60Days ?? 0}</div>
          </div>
          <div style={{ padding: 12, border: "1px solid var(--border)", borderRadius: 10 }}>
            <small className="muted">90d inactive (delete)</small>
            <div style={{ fontSize: 20, fontWeight: 700 }}>{data.retentionDryRun?.delete90Days ?? 0}</div>
          </div>
          <div style={{ padding: 12, border: "1px solid var(--border)", borderRadius: 10 }}>
            <small className="muted">Unused media &gt;30d</small>
            <div style={{ fontSize: 20, fontWeight: 700 }}>{data.mediaUnusedPreview?.count ?? 0}</div>
          </div>
        </div>
        {data.fallbackOrder && (
          <p className="muted" style={{ fontSize: 12, margin: "12px 0 0" }}>
            AI failover order — Tutor: <code>{data.fallbackOrder.tutor}</code> · Quiz: <code>{data.fallbackOrder.quiz}</code> · Notes: <code>{data.fallbackOrder.notes}</code>
          </p>
        )}
      </section>

      <section className="card pad">
        <h3 style={{ margin: "0 0 12px", display: "flex", alignItems: "center", gap: 8, fontSize: 16 }}>
          <Flag size={16} /> Feature Flags
        </h3>
        <div style={{ display: "grid", gap: 8 }}>
          {Object.entries(data.flags || {}).map(([name, val]) => (
            <div key={name} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 10px", border: "1px solid var(--border)", borderRadius: 8 }}>
              <span>{name}</span>
              <ThemedSwitch
                ariaLabel={`Toggle ${name}`}
                checked={Boolean(val)}
                onChange={(next) => toggleFlag(name, next)}
              />
            </div>
          ))}
        </div>
      </section>
    </div>
    </Page>
  );
}
