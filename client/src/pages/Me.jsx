import { lazy, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Settings, Info, Activity, Download, LogOut, Flame, Compass, Share2, Copy } from "lucide-react";
import { api, errMsg } from "../api";
import HubLayout from "../components/HubLayout";
import { RubberSegment } from "../components/RubberSegment";
import { AppUpdateButton } from "../components/AppUpdateButton";
import { IosInstallDialog } from "../components/InstallAppButton";
import { usePwaInstall } from "../hooks/usePwaInstall";
import { useAuth } from "../context/AuthContext";
import { HUBS } from "../config/navConfig";

const Progress = lazy(() => import("./Progress"));
const WeeklyReport = lazy(() => import("./WeeklyReport"));
const Learning = lazy(() => import("./Learning"));
const Career = lazy(() => import("./Career"));
const Friends = lazy(() => import("./Friends"));
const Groups = lazy(() => import("./Groups"));

const VIEWS = [
  { id: "overview", label: "Progress", panel: Progress },
  { id: "report", label: "Weekly report", panel: WeeklyReport },
  { id: "path", label: "Learning path", panel: Learning },
];

function Insights() {
  const [params, setParams] = useSearchParams();
  const index = Math.max(0, VIEWS.findIndex((v) => v.id === params.get("view")));
  const Panel = VIEWS[index].panel;
  return (
    <>
      <div className="insights-switch">
        <RubberSegment
          hubId="insights"
          ariaLabel="Insights views"
          tabs={VIEWS}
          activeIndex={index}
          onSelect={(id) => {
            const next = new URLSearchParams(params);
            next.set("view", id);
            setParams(next, { replace: true });
          }}
        />
      </div>
      <Panel embedded />
    </>
  );
}

const PANELS = { insights: Insights, career: Career, friends: Friends, groups: Groups };

export default function Me() {
  const { user, logout, setUser } = useAuth();
  const navigate = useNavigate();
  const pwa = usePwaInstall();
  const [iosOpen, setIosOpen] = useState(false);
  const [shareBusy, setShareBusy] = useState(false);
  const [shareMsg, setShareMsg] = useState("");
  const initials = (user?.name || "S").split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  const shareUrl = user?.shareCard?.enabled && user?.shareCard?.slug
    ? `${window.location.origin}/share/${user.shareCard.slug}`
    : "";

  const toggleShare = async () => {
    if (user?.isDemo || shareBusy) return;
    setShareBusy(true);
    setShareMsg("");
    try {
      const { data } = await api.post("/api/share/toggle", { enabled: !user?.shareCard?.enabled });
      setUser({ ...user, shareCard: data });
      setShareMsg(data.enabled ? "Public progress card enabled." : "Public progress card disabled.");
    } catch (e) {
      setShareMsg(errMsg(e, "Could not update share card."));
    } finally {
      setShareBusy(false);
    }
  };

  const copyShare = async () => {
    if (!shareUrl) return;
    try {
      if (navigator.share) {
        await navigator.share({ title: `${user?.name || "My"} EduMind AI progress`, url: shareUrl });
      } else {
        await navigator.clipboard?.writeText(shareUrl);
        setShareMsg("Share link copied.");
      }
    } catch { /* user cancelled share */ }
  };

  return (
    <div>
      <div className="print-only print-report-meta">
        <strong>EduMind AI — Study Report</strong>
        <span>Printed {new Date().toLocaleDateString()}</span>
      </div>
      <div className="card pad me-head">
        <div className="me-who">
          <span className="avatar" style={user?.avatarColor ? { background: user.avatarColor } : undefined}>
            {user?.avatarUrl ? <img src={user.avatarUrl} alt="" /> : initials}
          </span>
          <div style={{ minWidth: 0 }}>
            <b>{user?.name || "Student"}</b>
            <small className="muted"><Flame size={12} /> {user?.streak || 0} day streak</small>
          </div>
        </div>
        <div className="me-actions">
          <Link to="/settings" className="btn outline sm"><Settings size={14} /> Settings</Link>
          <Link to="/about" className="btn outline sm"><Info size={14} /> About</Link>
          {user?.isAdmin && <Link to="/ops" className="btn outline sm"><Activity size={14} /> Owner Ops</Link>}
          {!pwa.isStandalone && (
            <button type="button" className="btn outline sm" onClick={() => (pwa.canInstallPrompt ? pwa.promptInstall() : setIosOpen(true))}>
              <Download size={14} /> Install app
            </button>
          )}
          <AppUpdateButton />
          <button type="button" className="btn outline sm" onClick={() => window.dispatchEvent(new Event("edumind:replay-tour"))}>
            <Compass size={14} /> Replay tour
          </button>
          <button type="button" className="btn outline sm" onClick={async () => { await logout(); navigate("/login", { replace: true }); }}>
            <LogOut size={14} /> Sign out
          </button>
        </div>
      </div>

      <div
        className="card pad no-print"
        style={{
          marginTop: 12,
          marginBottom: 12,
          background: "linear-gradient(135deg, var(--navy) 0%, var(--brand) 100%)",
          color: "#ffffff",
          borderColor: "transparent",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 12,
          flexWrap: "wrap",
        }}
      >
        <div style={{ minWidth: 0 }}>
          <div style={{ fontWeight: 700, fontSize: 14.5, display: "flex", alignItems: "center", gap: 6 }}>
            <Share2 size={14} /> Progress Share Card
          </div>
          <small style={{ color: "rgba(255,255,255,0.82)", display: "block", marginTop: 2 }}>
            {shareUrl ? "Public read-only link active (name, avatar, streak & level only)." : "Share your streak and level with a clean public link."}
          </small>
          {shareMsg && <small style={{ color: "#ffffff", display: "block", marginTop: 4 }}>{shareMsg}</small>}
        </div>
        <div className="row wrap" style={{ gap: 8 }}>
          {shareUrl && (
            <>
              <button type="button" className="btn sm" style={{ background: "rgba(255,255,255,0.18)", color: "#fff", border: "1px solid rgba(255,255,255,0.28)" }} onClick={copyShare}>
                <Copy size={13} /> Copy / Share
              </button>
              <Link to={`/share/${user.shareCard.slug}`} className="btn sm" style={{ background: "#fff", color: "var(--navy)" }}>
                Preview
              </Link>
            </>
          )}
          <button
            type="button"
            className="btn sm"
            style={{ background: "rgba(255,255,255,0.14)", color: "#fff", border: "1px solid rgba(255,255,255,0.3)" }}
            disabled={shareBusy || Boolean(user?.isDemo)}
            onClick={toggleShare}
            title={user?.isDemo ? "Create your own account to share a progress card" : undefined}
          >
            {user?.shareCard?.enabled ? "Disable" : "Enable link"}
          </button>
        </div>
      </div>

      <HubLayout hub={HUBS.me} panels={PANELS} />
      <IosInstallDialog open={iosOpen} onClose={() => setIosOpen(false)} />
    </div>
  );
}
