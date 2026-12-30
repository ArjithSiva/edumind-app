import { lazy, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Settings, Info, Activity, Download, LogOut, Flame, Compass, Share2, Copy, BarChart3, FileBarChart, Brain } from "lucide-react";
import { api, errMsg } from "../api";
import HubLayout from "../components/HubLayout";
import { TabPanelMotion } from "../components/TabPanelMotion";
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
  { id: "overview", label: "Progress", icon: BarChart3, panel: Progress },
  { id: "report", label: "Weekly report", icon: FileBarChart, panel: WeeklyReport },
  { id: "path", label: "Learning path", icon: Brain, panel: Learning },
];

function Insights() {
  const [params, setParams] = useSearchParams();
  const tabRefs = useRef([]);
  const index = Math.max(0, VIEWS.findIndex((v) => v.id === params.get("view")));
  const activeView = VIEWS[index];
  const Panel = activeView.panel;

  const selectView = (id) => {
    const next = new URLSearchParams(params);
    next.set("view", id);
    setParams(next, { replace: true });
  };

  const onTabKeyDown = (e, idx) => {
    let next = null;
    if (e.key === "ArrowRight") next = (idx + 1) % VIEWS.length;
    else if (e.key === "ArrowLeft") next = (idx - 1 + VIEWS.length) % VIEWS.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = VIEWS.length - 1;
    if (next !== null) {
      e.preventDefault();
      selectView(VIEWS[next].id);
      tabRefs.current[next]?.focus();
    }
  };

  return (
    <>
      <div className="learning-tabs-bar insights-tabs-bar" role="tablist" aria-label="Insights views">
        {VIEWS.map((v, idx) => {
          const Icon = v.icon;
          const selected = idx === index;
          return (
            <button
              key={v.id}
              ref={(el) => { tabRefs.current[idx] = el; }}
              type="button"
              role="tab"
              id={`insights-tab-${v.id}`}
              aria-selected={selected}
              tabIndex={selected ? 0 : -1}
              className="learning-tab"
              onClick={() => selectView(v.id)}
              onKeyDown={(e) => onTabKeyDown(e, idx)}
            >
              <Icon size={16} />
              <span>{v.label}</span>
            </button>
          );
        })}
      </div>
      <TabPanelMotion activeKey={`insights-${activeView.id}`} labelledBy={`insights-tab-${activeView.id}`}>
        <Panel embedded />
      </TabPanelMotion>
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

      <div className="card pad no-print me-share-card">
        <div className="me-share-copy">
          <div className="me-share-title">
            <Share2 size={14} /> Progress Share Card
          </div>
          <small className="me-share-sub">
            {shareUrl ? "Public read-only link active (name, avatar, streak & level only)." : "Share your streak and level with a clean public link."}
          </small>
          {shareMsg && <small className="me-share-msg">{shareMsg}</small>}
        </div>
        <div className="row wrap me-share-actions">
          {shareUrl && (
            <>
              <button type="button" className="btn sm me-share-btn-secondary" onClick={copyShare}>
                <Copy size={13} /> Copy / Share
              </button>
              <Link to={`/share/${user.shareCard.slug}`} className="btn sm me-share-btn-primary">
                Preview
              </Link>
            </>
          )}
          <button
            type="button"
            className={`btn sm ${shareUrl ? "me-share-btn-secondary" : "me-share-btn-primary"}`}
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
