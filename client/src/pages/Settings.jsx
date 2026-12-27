import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Sun, Moon, LogOut, Check, Zap, AlertTriangle, Loader2, Download, Trash2, ArrowRight } from "lucide-react";
import { api, errMsg } from "../api";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import { useModels } from "../context/ModelsContext";
import { AppUpdateButton } from "../components/AppUpdateButton";
import { usePwaInstall } from "../hooks/usePwaInstall";
import { useCatalog } from "../hooks/useCatalog";
import { Page, Card, Banner, PasswordInput } from "../components/ui";
import { ModelPicker } from "../components/ModelPicker";
import { ThemedSelect } from "../components/SearchableSelect";
import { ThemedSwitch } from "../components/ThemedSwitch";
import { AiDataNotice } from "../components/AiDataNotice";
import { FeatureTour } from "../components/FeatureTour";
import { TextField } from "../components/TextField";
import {
  isPushSupported,
  isIosBrowserNotStandalone,
  getCurrentPushSubscription,
  subscribeDevicePush,
  unsubscribeDevicePush,
} from "../lib/webPush";

const STYLES = [
  { id: "hands-on", label: "Hands-on" },
  { id: "visual", label: "Visual" },
  { id: "reading", label: "Reading" },
  { id: "mixed", label: "Mixed" },
];

const AVATAR_COLORS = ["#2f5bea", "#7a46e0", "#059669", "#d97706", "#dc2626", "#0891b2"];

export default function Settings() {
  const { user, updateProfile, logout, logoutAll, setUser } = useAuth();
  const { theme, setTheme } = useTheme();
  const { getSelection, refreshModels, loading: modelsLoading, notice, dismissNotice, testModel } = useModels();
  const pwa = usePwaInstall();
  const { catalog } = useCatalog();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    name: "", username: "", avatarColor: "#2f5bea", stream: "engineering", programme: "",
    department: "", year: 1, dailyTargetMinutes: 60, learningStyle: "mixed", timezone: "UTC",
  });
  const [subjects, setSubjects] = useState([]);
  const [customSubject, setCustomSubject] = useState("");
  const [saved, setSaved] = useState(false);
  const [profileError, setProfileError] = useState("");
  const [a11yError, setA11yError] = useState("");
  const [shareError, setShareError] = useState("");
  const [aiError, setAiError] = useState("");
  const [busy, setBusy] = useState(false);
  const [health, setHealth] = useState(null);
  const [liveCheck, setLiveCheck] = useState(null);
  const [allChecks, setAllChecks] = useState(null);
  const [allChecking, setAllChecking] = useState(false);

  // Account security state
  const [pwForm, setPwForm] = useState({ currentPassword: "", newPassword: "", confirm: "" });
  const [pwMsg, setPwMsg] = useState("");
  const [pwError, setPwError] = useState("");
  const [emailForm, setEmailForm] = useState({ newEmail: "", password: "" });
  const [emailMsg, setEmailMsg] = useState("");
  const [emailError, setEmailError] = useState("");
  const [dangerError, setDangerError] = useState("");
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [verifyMsg, setVerifyMsg] = useState("");
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [emailPrefsError, setEmailPrefsError] = useState("");
  const [pushState, setPushState] = useState({
    loading: true,
    configured: false,
    publicKey: null,
    subscribed: false,
    permission: "default",
    busy: false,
    msg: "",
    error: "",
  });
  const [tourOpen, setTourOpen] = useState(false);
  const [confirmDeleteEmail, setConfirmDeleteEmail] = useState("");
  const [accountBusy, setAccountBusy] = useState(false);
  const deleteDialogRef = useRef(null);

  const selected = getSelection("default");
  const effectiveProvider = selected?.provider || health?.aiProvider || "groq";
  const effectiveModel = selected?.model || health?.aiModel || "";

  async function testLiveConnection() {
    setLiveCheck("checking");
    try {
      const data = await testModel(effectiveProvider, effectiveModel);
      setLiveCheck(data);
    } catch (err) {
      setLiveCheck({ ok: false, error: errMsg(err, "Couldn't reach the connection test itself.") });
    }
  }

  async function testAllProviders() {
    setAllChecking(true);
    try {
      const { data } = await api.post("/api/health/ai-check/all");
      setAllChecks(data.providers || []);
    } catch (err) {
      setAiError(errMsg(err, "Couldn't test all providers."));
    } finally {
      setAllChecking(false);
    }
  }

  useEffect(() => {
    if (!user) return;
    setForm({
      name: user.name || "",
      username: user.username || "",
      avatarColor: user.avatarColor || "#2f5bea",
      stream: user.stream || "engineering",
      programme: user.programme || "",
      department: user.department || "",
      year: user.year || 1,
      dailyTargetMinutes: user.dailyTargetMinutes || 60,
      learningStyle: user.learningStyle || "mixed",
      timezone: user.timezone || "UTC",
    });
    setSubjects(user.subjects || []);
  }, [user]);

  useEffect(() => {
    api.get("/api/health").then(({ data }) => setHealth(data)).catch(() => setHealth({ status: "unreachable" }));
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!isPushSupported()) {
        if (!cancelled) {
          setPushState((s) => ({ ...s, loading: false, permission: "unsupported" }));
        }
        return;
      }
      try {
        const [{ data: cfg }, sub] = await Promise.all([
          api.get("/api/notifications/push/config"),
          getCurrentPushSubscription(),
        ]);
        if (!cancelled) {
          setPushState((s) => ({
            ...s,
            loading: false,
            configured: Boolean(cfg?.configured),
            publicKey: cfg?.publicKey || null,
            subscribed: Boolean(sub),
            permission: window.Notification?.permission || "default",
          }));
        }
      } catch {
        if (!cancelled) setPushState((s) => ({ ...s, loading: false }));
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const toggleSubject = (s) =>
    setSubjects((cur) => (cur.includes(s) ? cur.filter((x) => x !== s) : [...cur, s]));

  async function save(e) {
    e.preventDefault();
    if (!subjects.length) return setProfileError("Keep at least one subject — your plan is built from these.");
    setBusy(true);
    setProfileError("");
    try {
      const payload = {
        ...form,
        year: Number(form.year),
        dailyTargetMinutes: Number(form.dailyTargetMinutes),
        subjects,
      };
      if (!payload.username) delete payload.username;
      if (user?.isDemo) {
        delete payload.name;
        delete payload.username;
        delete payload.avatarColor;
      }
      await updateProfile(payload);
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    } catch (err) {
      setProfileError(errMsg(err, "Couldn't save your changes."));
    } finally {
      setBusy(false);
    }
  }

  async function changePassword(e) {
    e.preventDefault();
    setPwError("");
    setPwMsg("");
    if (pwForm.newPassword.length < 8) return setPwError("New password must be at least 8 characters.");
    if (pwForm.newPassword !== pwForm.confirm) return setPwError("New passwords do not match.");
    setAccountBusy(true);
    try {
      const { data } = await api.put("/api/auth/password", {
        currentPassword: pwForm.currentPassword,
        newPassword: pwForm.newPassword,
      });
      setPwForm({ currentPassword: "", newPassword: "", confirm: "" });
      setPwMsg(data.message || "Password updated.");
    } catch (err) {
      setPwError(errMsg(err, "Couldn't update password."));
    } finally {
      setAccountBusy(false);
    }
  }

  async function changeEmail(e) {
    e.preventDefault();
    setEmailError("");
    setEmailMsg("");
    setAccountBusy(true);
    try {
      const { data } = await api.put("/api/auth/email", emailForm);
      setUser(data.user);
      setEmailForm({ newEmail: "", password: "" });
      setEmailMsg(data.message || "Email updated.");
    } catch (err) {
      setEmailError(errMsg(err, "Couldn't update email."));
    } finally {
      setAccountBusy(false);
    }
  }

  async function exportData() {
    setDangerError("");
    try {
      const { data } = await api.get("/api/auth/export");
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `edumind-export-${user?._id || "data"}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setDangerError(errMsg(err, "Couldn't export your data."));
    }
  }

  async function handleDeleteAccount(e) {
    e.preventDefault();
    setDangerError("");
    setAccountBusy(true);
    try {
      await api.delete("/api/auth/me", { data: { confirmEmail: confirmDeleteEmail.trim() } });
      deleteDialogRef.current?.close();
      await logout();
      navigate("/login", { replace: true });
    } catch (err) {
      setDangerError(errMsg(err, "Couldn't delete account."));
    } finally {
      setAccountBusy(false);
    }
  }

  return (
    <Page>
      {notice && (
        <Banner kind="info">
          <div className="row" style={{ justifyContent: "space-between", width: "100%" }}>
            <span>{notice}</span>
            <button type="button" className="link-btn" onClick={dismissNotice}>Dismiss</button>
          </div>
        </Banner>
      )}
      {saved && <Banner kind="success">Profile saved. New quizzes and plans will use these settings.</Banner>}

      <div className="grid split">
        <div className="stack">
        <Card>
          <h3 className="sec-title">Learning profile</h3>
          <p className="sec-sub">
            These shape every explanation, quiz and study block EduMind generates.
          </p>
          {user?.isDemo && (
            <Banner kind="info">
              Demo account profile details (name, username, and avatar) are locked to defaults so every visitor gets a clean showcase. Sign up for a free account to customize your profile.
            </Banner>
          )}
          {profileError && <Banner kind="error">{profileError}</Banner>}

          <form onSubmit={save}>
            <div className="field">
              <label htmlFor="sname">Name</label>
              <TextField id="sname" autoComplete="name" value={form.name} onChange={set("name")} disabled={Boolean(user?.isDemo)} />
            </div>

            <div className="grid g2" style={{ gap: 12 }}>
              <div className="field">
                <label htmlFor="susername">Username (for friends)</label>
                <TextField id="susername" value={form.username} placeholder="e.g. arjith_07"
                  spellCheck={false} onChange={set("username")} disabled={Boolean(user?.isDemo)} />
              </div>
              <div className="field">
                <label htmlFor="stz">Timezone</label>
                <TextField id="stz" value={form.timezone} placeholder="Asia/Kolkata"
                  spellCheck={false} onChange={set("timezone")} />
              </div>
            </div>

            <div className="field">
              <label>Profile photo</label>
              <div className="row wrap" style={{ gap: 12 }}>
                <span className="avatar" style={{ width: 46, height: 46, fontSize: 16, background: form.avatarColor || "#2f5bea" }}>
                  {user?.avatarUrl ? (
                    <img src={user.avatarUrl} alt={user.name || "Avatar"} />
                  ) : (
                    (user?.name || "S").split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase()
                  )}
                </span>
                <label className="btn outline sm" style={{ cursor: avatarBusy || user?.isDemo ? "not-allowed" : "pointer", opacity: user?.isDemo ? 0.55 : 1 }}>
                  {avatarBusy ? "Uploading…" : "Upload photo"}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    style={{ display: "none" }}
                    disabled={avatarBusy || Boolean(user?.isDemo)}
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = "";
                      if (!file) return;
                      if (file.size > 2 * 1024 * 1024) {
                        return setProfileError("Photo must be under 2 MB.");
                      }
                      setAvatarBusy(true);
                      setProfileError("");
                      try {
                        const { data: sig } = await api.post("/api/media/sign", { purpose: "avatar" });
                        const fd = new FormData();
                        fd.append("file", file);
                        fd.append("api_key", sig.apiKey);
                        fd.append("timestamp", String(sig.timestamp));
                        fd.append("signature", sig.signature);
                        fd.append("folder", sig.folder);
                        const upRes = await fetch(`https://api.cloudinary.com/v1_1/${sig.cloudName}/image/upload`, {
                          method: "POST",
                          body: fd,
                        });
                        const upData = await upRes.json();
                        if (!upRes.ok) throw new Error(upData?.error?.message || "Upload failed");
                        const { data: attached } = await api.post("/api/media/avatar", {
                          publicId: upData.public_id,
                          bytes: upData.bytes || file.size,
                        });
                        setUser({ ...user, avatarUrl: attached.avatarUrl, avatarPublicId: attached.avatarPublicId });
                      } catch (err) {
                        setProfileError(errMsg(err, "Could not upload profile photo."));
                      } finally {
                        setAvatarBusy(false);
                      }
                    }}
                  />
                </label>
                {user?.avatarUrl && (
                  <button
                    type="button"
                    className="btn ghost sm"
                    disabled={avatarBusy}
                    onClick={async () => {
                      setAvatarBusy(true);
                      setProfileError("");
                      try {
                        await api.delete("/api/media/avatar");
                        setUser({ ...user, avatarUrl: "", avatarPublicId: "" });
                      } catch (err) {
                        setProfileError(errMsg(err, "Could not remove photo."));
                      } finally {
                        setAvatarBusy(false);
                      }
                    }}
                  >
                    Remove photo
                  </button>
                )}
              </div>
              <span className="hint">Optional JPG, PNG, or WebP up to 2 MB (Cloudinary signed upload).</span>
            </div>

            <div className="field">
              <label>Avatar colour</label>
              <div className="row wrap" style={{ gap: 8 }}>
                {AVATAR_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    disabled={Boolean(user?.isDemo)}
                    onClick={() => setForm((f) => ({ ...f, avatarColor: c }))}
                    aria-label={`Avatar colour ${c}`}
                    style={{
                      width: 26, height: 26, borderRadius: "50%", background: c,
                      border: form.avatarColor === c ? "2px solid var(--text)" : "2px solid transparent",
                      cursor: user?.isDemo ? "not-allowed" : "pointer",
                      opacity: user?.isDemo ? 0.55 : 1,
                    }}
                  />
                ))}
              </div>
            </div>

            <div className="grid g2" style={{ gap: 12 }}>
              <div className="field">
                <label htmlFor="sdept">Course / Focus</label>
                <TextField id="sdept" value={form.department} onChange={set("department")} />
              </div>
              <div className="field">
                <label htmlFor="syear">
                  {catalog?.streams?.find((s) => s.id === form.stream)?.yearLabel || "Year / Class"}
                </label>
                <ThemedSelect
                  id="syear"
                  value={form.year}
                  onChange={(val) => setForm((f) => ({ ...f, year: val }))}
                  options={
                    catalog?.streams?.find((s) => s.id === form.stream)?.yearOptions || [
                      { value: 1, label: "Year 1" },
                      { value: 2, label: "Year 2" },
                      { value: 3, label: "Year 3" },
                      { value: 4, label: "Year 4" },
                      { value: 9, label: "Class 9" },
                      { value: 10, label: "Class 10" },
                      { value: 11, label: "Class 11" },
                      { value: 12, label: "Class 12" },
                    ]
                  }
                />
              </div>
            </div>

            <div className="field">
              <label>Subjects</label>
              <div className="row wrap" style={{ gap: 8, marginBottom: 10 }}>
                {[...new Set([
                  ...((catalog?.streams?.find((s) => s.id === form.stream)?.programmes?.find((p) => p.id === form.programme)?.subjects || []).map((s) => s.name)),
                  ...subjects,
                ])].map((s) => (
                  <button key={s} type="button" className={`chip ${subjects.includes(s) ? "on" : ""}`}
                    style={{ minHeight: 34 }}
                    onClick={() => toggleSubject(s)}>{s}</button>
                ))}
              </div>
              <div className="combo-action-row">
                <TextField
                  className="input"
                  style={{ flex: 1, minWidth: 0 }}
                  value={customSubject}
                  onChange={(e) => setCustomSubject(e.target.value)}
                  placeholder="Add your own subject…"
                  maxLength={60}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      const clean = customSubject.trim().slice(0, 60);
                      if (clean && !subjects.includes(clean) && subjects.length < 12) setSubjects((c) => [...c, clean]);
                      setCustomSubject("");
                    }
                  }}
                />
                <button
                  type="button"
                  className="btn combo-add-btn"
                  disabled={!customSubject.trim() || subjects.length >= 12}
                  onClick={() => {
                    const clean = customSubject.trim().slice(0, 60);
                    if (clean && !subjects.includes(clean) && subjects.length < 12) setSubjects((c) => [...c, clean]);
                    setCustomSubject("");
                  }}
                >
                  + Add
                </button>
              </div>
            </div>

            <div className="field">
              <label>How you learn best</label>
              <div className="row wrap" style={{ gap: 7 }}>
                {STYLES.map((s) => (
                  <button key={s.id} type="button"
                    className={`chip ${form.learningStyle === s.id ? "on" : ""}`}
                    onClick={() => setForm((f) => ({ ...f, learningStyle: s.id }))}>{s.label}</button>
                ))}
              </div>
            </div>

            <div className="field">
              <label htmlFor="starget">Daily study target</label>
              <ThemedSelect
                id="starget"
                value={form.dailyTargetMinutes}
                onChange={(val) => setForm((f) => ({ ...f, dailyTargetMinutes: val }))}
                options={[30, 45, 60, 90, 120].map((mins) => ({ value: mins, label: `${mins} minutes` }))}
              />
              <span className="hint">Used when EduMind sizes your daily study blocks.</span>
            </div>

            <button className="btn" type="submit" disabled={busy}>
              {busy ? <><span className="spinner" /> Saving…</> : saved ? <><Check size={15} /> Saved</> : "Save changes"}
            </button>
          </form>
        </Card>

        <Card>
          <h3 className="sec-title">Appearance</h3>
          <p className="sec-sub">Dark mode follows your system setting until you pick one</p>
          <div className="row" style={{ gap: 9 }}>
            <button className={`chip ${theme === "light" ? "on" : ""}`} onClick={() => setTheme("light")}>
              <Sun size={13} style={{ verticalAlign: "-2px", marginRight: 5 }} /> Light
            </button>
            <button className={`chip ${theme === "dark" ? "on" : ""}`} onClick={() => setTheme("dark")}>
              <Moon size={13} style={{ verticalAlign: "-2px", marginRight: 5 }} /> Dark
            </button>
          </div>
        </Card>

        <Card>
          <h3 className="sec-title">Accessibility Modes</h3>
          <p className="sec-sub">Tailor typography, contrast, and motion across the app</p>
          {a11yError && <Banner kind="error">{a11yError}</Banner>}
          <div className="stack" style={{ gap: 10 }}>
            {[
              { key: "dyslexiaFont", label: "Dyslexia-friendly spacing" },
              { key: "highContrast", label: "High contrast borders" },
              { key: "reducedMotion", label: "Reduced motion" },
            ].map((item) => (
              <div key={item.key} className="toggle-row">
                <span>{item.label}</span>
                <ThemedSwitch
                  ariaLabel={item.label}
                  checked={Boolean(user?.accessibility?.[item.key])}
                  onChange={async (nextVal) => {
                    const prevUser = user;
                    setA11yError("");
                    setUser({
                      ...user,
                      accessibility: { ...(user?.accessibility || {}), [item.key]: nextVal },
                    });
                    try {
                      const { data } = await api.put("/api/auth/me", { accessibility: { [item.key]: nextVal } });
                      setUser(data.user);
                    } catch (err) {
                      setUser(prevUser);
                      setA11yError(errMsg(err));
                    }
                  }}
                />
              </div>
            ))}
            <div className="toggle-row" style={{ cursor: "default" }}>
              <span>Text size</span>
              <div className="row" style={{ gap: 6 }}>
                {["sm", "md", "lg"].map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    className={`chip ${(user?.accessibility?.textSize || "md") === sz ? "on" : ""}`}
                    style={{ minHeight: 32, padding: "4px 12px" }}
                    onClick={async () => {
                      const prevUser = user;
                      setA11yError("");
                      setUser({
                        ...user,
                        accessibility: { ...(user?.accessibility || {}), textSize: sz },
                      });
                      try {
                        const { data } = await api.put("/api/auth/me", { accessibility: { textSize: sz } });
                        setUser(data.user);
                      } catch (err) {
                        setUser(prevUser);
                        setA11yError(errMsg(err));
                      }
                    }}
                  >
                    {sz.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </Card>

        <Card>
          <h3 className="sec-title">Shareable Progress Card</h3>
          <p className="sec-sub">Opt-in public link showing only your name, avatar, streak, and level</p>
          {shareError && <Banner kind="error">{shareError}</Banner>}
          <div className="row wrap" style={{ gap: 8 }}>
            <button
              type="button"
              className={`btn sm ${user?.shareCard?.enabled ? "outline" : "primary"}`}
              onClick={async () => {
                setShareError("");
                try {
                  const { data } = await api.post("/api/share/toggle", { enabled: !user?.shareCard?.enabled });
                  setUser({ ...user, shareCard: data });
                } catch (err) { setShareError(errMsg(err)); }
              }}
            >
              {user?.shareCard?.enabled ? "Disable link" : "Enable public link"}
            </button>
            {user?.shareCard?.enabled && user?.shareCard?.slug && (
              <button
                type="button"
                className="btn ghost sm"
                onClick={() => navigator.clipboard?.writeText(`${window.location.origin}/share/${user.shareCard.slug}`)}
              >
                Copy link
              </button>
            )}
          </div>
        </Card>

        <Card>
          <h3 className="sec-title">Notifications &amp; Email</h3>
          <p className="sec-sub">Control device push alerts and optional emails sent via Resend</p>

          <div className="stack" style={{ gap: 8, paddingBottom: 14, marginBottom: 14, borderBottom: "1px solid var(--border)" }}>
            {pushState.error && <Banner kind="error">{pushState.error}</Banner>}
            {pushState.msg && <Banner kind="success">{pushState.msg}</Banner>}
            <div className="toggle-row" style={{ cursor: user?.isDemo || pushState.busy || !pushState.configured || !isPushSupported() ? "default" : "pointer" }}>
              <span>Push notifications on this device</span>
                <ThemedSwitch
                  ariaLabel="Push notifications on this device"
                  checked={pushState.subscribed}
                  disabled={Boolean(user?.isDemo) || pushState.loading || pushState.busy || !isPushSupported() || !pushState.configured || pushState.permission === "denied"}
                  onChange={async (wantOn) => {
                    setPushState((s) => ({ ...s, busy: true, msg: "", error: "" }));
                  try {
                    if (wantOn) {
                      await subscribeDevicePush(pushState.publicKey);
                      setPushState((s) => ({
                        ...s,
                        busy: false,
                        subscribed: true,
                        permission: window.Notification?.permission || "granted",
                        msg: "Device notifications enabled.",
                      }));
                    } else {
                      await unsubscribeDevicePush();
                      setPushState((s) => ({
                        ...s,
                        busy: false,
                        subscribed: false,
                        msg: "Device notifications turned off for this device.",
                      }));
                    }
                  } catch (err) {
                    setPushState((s) => ({
                      ...s,
                      busy: false,
                      permission: window.Notification?.permission || s.permission,
                      error: errMsg(err, "Could not update push notifications."),
                    }));
                  }
                }}
              />
            </div>

            {user?.isDemo ? (
              <span className="hint">Create your own account to enable push notifications on this device.</span>
            ) : !isPushSupported() ? (
              <span className="hint">
                {isIosBrowserNotStandalone()
                  ? "On iOS, tap Share → Add to Home Screen to enable push notifications."
                  : "This browser does not support Web Push notifications."}
              </span>
            ) : !pushState.loading && !pushState.configured ? (
              <span className="hint">Push notifications are not configured on this server yet (VAPID keys missing).</span>
            ) : pushState.permission === "denied" ? (
              <span className="hint">Notifications are blocked in your browser or OS settings. Allow them for this site to enable alerts.</span>
            ) : pushState.subscribed ? (
              <div className="row" style={{ gap: 8 }}>
                <button
                  type="button"
                  className="btn outline sm"
                  disabled={pushState.busy}
                  onClick={async () => {
                    setPushState((s) => ({ ...s, busy: true, msg: "", error: "" }));
                    try {
                      const { data } = await api.post("/api/notifications/push/test");
                      setPushState((s) => ({
                        ...s,
                        busy: false,
                        msg: data.sent > 0 ? `Test notification sent to ${data.sent} device(s).` : "No active subscriptions received the test notification.",
                      }));
                    } catch (err) {
                      setPushState((s) => ({
                        ...s,
                        busy: false,
                        error: errMsg(err, "Could not send test notification."),
                      }));
                    }
                  }}
                >
                  {pushState.busy ? "Sending…" : "Send test push"}
                </button>
              </div>
            ) : (
              <span className="hint">Get OS-level alerts for study task reminders, nudges, and updates even when the app is closed.</span>
            )}
          </div>

          {emailPrefsError && <Banner kind="error">{emailPrefsError}</Banner>}
          <div className="stack" style={{ gap: 10 }}>
            {[
              { key: "weeklyReport", label: "Weekly learning report emails" },
              { key: "nudges", label: "Friend nudge digests" },
              { key: "securityAlerts", label: "Password & security alerts" },
            ].map((pref) => (
              <div key={pref.key} className="row" style={{ justifyContent: "space-between", cursor: "pointer" }}>
                <span>{pref.label}</span>
                <ThemedSwitch
                  ariaLabel={pref.label}
                  checked={Boolean(user?.emailPrefs?.[pref.key] ?? (pref.key !== "nudges"))}
                  onChange={async (nextVal) => {
                    setEmailPrefsError("");
                    try {
                      const { data } = await api.put("/api/auth/me", {
                        emailPrefs: { [pref.key]: nextVal },
                      });
                      setUser(data.user);
                    } catch (err) {
                      setEmailPrefsError(errMsg(err, "Could not update email preferences."));
                    }
                  }}
                />
              </div>
            ))}
          </div>
        </Card>
        </div>

        <div className="stack">

          <Card>
            <h3 className="sec-title">Server</h3>
            <p className="sec-sub">Useful when something isn't loading</p>
            {aiError && <Banner kind="error">{aiError}</Banner>}
            {!health ? (
              <span className="muted" style={{ fontSize: 13 }}>Checking…</span>
            ) : (
              <>
                <Row label="API status" value={
                  <span className={`tag ${health.status === "ok" ? "green" : "red"}`}>
                    {health.status === "ok" ? "Connected" : "Unreachable"}
                  </span>
                } />
                {health.status === "ok" && (
                  <>
                    <Row label="Default provider" value={<span className="tag blue">{effectiveProvider}</span>} />
                    <Row label="Model" value={<code style={{ fontSize: 12 }}>{selected ? effectiveModel : "Auto (task-routed)"}</code>} />
                    <Row label="API key" value={
                      <span className={`tag ${health.aiConfigured ? "green" : "amber"}`}>
                        {health.aiConfigured ? "Present" : "Missing"}
                      </span>
                    } />
                  </>
                )}
              </>
            )}

            <div style={{ marginTop: 14, paddingTop: 14, borderTop: "1px solid var(--border)" }}>
              <div className="row wrap" style={{ justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 8 }}>
                <span className="muted" style={{ fontSize: 12.5 }}>Global default model</span>
                <button
                  type="button"
                  className="link-btn"
                  onClick={async () => {
                    setAiError("");
                    try { await refreshModels(); } catch (err) { setAiError(errMsg(err, "Couldn't refresh model catalog.")); }
                  }}
                  disabled={modelsLoading}
                >
                  {modelsLoading ? "Refreshing…" : "Refresh catalog"}
                </button>
              </div>
              <ModelPicker feature="default" align="left" fullWidth />
            </div>

            <div style={{ marginTop: 14, paddingTop: 14, borderTop: "1px solid var(--border)" }}>
              <div className="row" style={{ justifyContent: "space-between", alignItems: "center" }}>
                <span className="muted" style={{ fontSize: 11.5, lineHeight: 1.5, maxWidth: 200 }}>
                  Live-tests {effectiveModel || "the active model"}.
                </span>
                <button type="button" className="btn ghost" style={{ fontSize: 12.5, padding: "6px 10px" }}
                  disabled={liveCheck === "checking"} onClick={testLiveConnection}>
                  {liveCheck === "checking"
                    ? <><Loader2 size={13} className="spin" /> Testing…</>
                    : <><Zap size={13} /> Test live connection</>}
                </button>
              </div>
              {liveCheck && liveCheck !== "checking" && (
                <div style={{ marginTop: 10 }}>
                  <span className={`tag ${liveCheck.ok ? "green" : "red"}`}>
                    {liveCheck.ok ? <><Check size={11} /> Live request succeeded</> : <><AlertTriangle size={11} /> Live request failed</>}
                  </span>
                  {liveCheck.ok ? (
                    <p className="muted" style={{ fontSize: 11.5, marginTop: 8, marginBottom: 0, lineHeight: 1.6 }}>
                      {liveCheck.model} replied in {liveCheck.latencyMs}ms
                      {liveCheck.cached ? " (cached result — click again to force a fresh call)" : ""}.
                    </p>
                  ) : (
                    <p className="muted" style={{ fontSize: 11.5, marginTop: 8, marginBottom: 0, lineHeight: 1.6, wordBreak: "break-word" }}>
                      Reason: <code style={{ fontSize: 11 }}>{liveCheck.error}</code>
                      {liveCheck.cached ? " (cached — click again to re-test)" : ""}
                    </p>
                  )}
                </div>
              )}
              <div style={{ marginTop: 10 }}>
                <button
                  type="button"
                  className="btn outline sm"
                  disabled={allChecking}
                  onClick={testAllProviders}
                >
                  {allChecking ? <><Loader2 size={13} className="spin" /> Testing all…</> : "Test all providers"}
                </button>
                {allChecks && (
                  <div className="stack" style={{ gap: 6, marginTop: 10 }}>
                    {allChecks.map((p) => (
                      <div key={p.id} className="row wrap" style={{ justifyContent: "space-between", fontSize: 12, padding: "6px 10px", borderRadius: 8, border: "1px solid var(--line)", background: "var(--surface-2)" }}>
                        <span style={{ fontWeight: 600, textTransform: "capitalize" }}>{p.id}</span>
                        <span className={`tag ${p.status === "ok" ? "green" : p.status === "failing" ? "red" : ""}`}>
                          {p.status}{p.latencyMs != null ? ` · ${p.latencyMs}ms` : ""}
                        </span>
                        {p.error && (
                          <code style={{ flexBasis: "100%", fontSize: 11, marginTop: 6, wordBreak: "break-word" }}>
                            {p.error.match(/"message":\s*"([^"]+)"/)?.[1] || p.error}
                          </code>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </Card>

          <Card>
            <h3 className="sec-title">App &amp; Install</h3>
            <p className="sec-sub">Install EduMind AI on your phone or desktop for offline read-only access</p>
            <div style={{ marginBottom: 10 }}><AppUpdateButton className="btn outline full" /></div>
            {pwa.isStandalone ? (
              <span className="tag green">Installed (standalone mode)</span>
            ) : pwa.canInstallPrompt ? (
              <button type="button" className="btn full" onClick={pwa.promptInstall}>
                Install EduMind AI
              </button>
            ) : pwa.isIosSafari ? (
              <p className="muted" style={{ fontSize: 12.5, lineHeight: 1.6, margin: 0 }}>
                In Safari, tap the <strong>Share</strong> button and choose <strong>Add to Home Screen</strong>.
                (iOS installed apps keep their own storage, so you&apos;ll sign in once inside the app.)
              </p>
            ) : (
              <p className="muted" style={{ fontSize: 12.5, lineHeight: 1.6, margin: 0 }}>
                Use your browser&apos;s address-bar or menu &ldquo;Install app&rdquo; option when available.
              </p>
            )}
            <div style={{ marginTop: 12, paddingTop: 10, borderTop: "1px solid var(--border)" }}>
              <Row label="Version" value={<code style={{ fontSize: 12 }}>v1.0.0</code>} />
            </div>
          </Card>

          <Card>
            <h3 className="sec-title">AI &amp; Data Privacy</h3>
            <p className="sec-sub">How EduMind processes your prompts, voice, and uploads</p>
            <AiDataNotice />
            <div style={{ marginTop: 12 }}>
              <button type="button" className="btn outline sm" onClick={() => setTourOpen(true)}>
                Replay Feature Tour
              </button>
            </div>
          </Card>

          <Card>
            <h3 className="sec-title">About EduMind AI</h3>
            <p className="sec-sub">Architecture Case Study — EduMind AI: Built to Scale on Free-Tier Seams</p>
            <p className="muted" style={{ fontSize: 13, lineHeight: 1.55, margin: "0 0 12px" }}>
              Explore the MERN + PWA architecture behind EduMind AI: multi-provider AI routing with failover, deterministic learning analytics, and zero-cost serverless seams.
            </p>
            <Link to="/about" className="btn outline sm">
              Open Case Study <ArrowRight size={14} />
            </Link>
          </Card>

          <Card>
            <h3 className="sec-title">Account &amp; Security</h3>
            <div className="row wrap" style={{ justifyContent: "space-between", gap: 8, marginBottom: 12 }}>
              <span className="muted" style={{ fontSize: 13 }}>{user?.email}</span>
              {user?.emailVerifiedAt ? (
                <span className="tag green">Verified</span>
              ) : (
                <div className="row" style={{ gap: 8 }}>
                  <span className="tag amber">Unverified</span>
                  <button
                    type="button"
                    className="link-btn"
                    disabled={verifyBusy}
                    onClick={async () => {
                      setVerifyBusy(true);
                      setVerifyMsg("");
                      try {
                        const { data } = await api.post("/api/auth/verify-email/send");
                        setVerifyMsg(data.message || "Verification email sent.");
                      } catch (err) {
                        setVerifyMsg(errMsg(err, "Could not send verification email."));
                      } finally {
                        setVerifyBusy(false);
                      }
                    }}
                  >
                    {verifyBusy ? "Sending…" : "Verify email"}
                  </button>
                </div>
              )}
            </div>
            {verifyMsg && <Banner kind={verifyMsg.toLowerCase().includes("sent") ? "success" : "warn"}>{verifyMsg}</Banner>}

            {pwError && <Banner kind="error">{pwError}</Banner>}
            {pwMsg && <Banner kind="success">{pwMsg}</Banner>}
            <form onSubmit={changePassword} className="stack" style={{ gap: 8, marginBottom: 14 }}>
              <div className="field" style={{ marginBottom: 0 }}>
                <label htmlFor="curpw">Current password</label>
                <PasswordInput id="curpw" autoComplete="current-password"
                  value={pwForm.currentPassword}
                  onChange={(e) => setPwForm((f) => ({ ...f, currentPassword: e.target.value }))} required />
              </div>
              <div className="grid g2" style={{ gap: 8 }}>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label htmlFor="newpw">New password (8+ chars)</label>
                  <PasswordInput id="newpw" autoComplete="new-password" minLength={8}
                    value={pwForm.newPassword}
                    onChange={(e) => setPwForm((f) => ({ ...f, newPassword: e.target.value }))} required />
                </div>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label htmlFor="confpw">Confirm new password</label>
                  <PasswordInput id="confpw" autoComplete="new-password" minLength={8}
                    value={pwForm.confirm}
                    onChange={(e) => setPwForm((f) => ({ ...f, confirm: e.target.value }))} required />
                </div>
              </div>
              <button className="btn outline sm" type="submit" disabled={accountBusy}>
                Update password
              </button>
            </form>

            {emailError && <Banner kind="error">{emailError}</Banner>}
            {emailMsg && <Banner kind="success">{emailMsg}</Banner>}
            <form onSubmit={changeEmail} className="stack" style={{ gap: 8, marginBottom: 14, paddingTop: 12, borderTop: "1px solid var(--border)" }}>
              <div className="grid g2" style={{ gap: 8 }}>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label htmlFor="newemail">New email</label>
                  <TextField id="newemail" type="email" autoComplete="email"
                    value={emailForm.newEmail}
                    onChange={(e) => setEmailForm((f) => ({ ...f, newEmail: e.target.value }))} required />
                </div>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label htmlFor="emailpw">Confirm password</label>
                  <PasswordInput id="emailpw" autoComplete="current-password"
                    value={emailForm.password}
                    onChange={(e) => setEmailForm((f) => ({ ...f, password: e.target.value }))} required />
                </div>
              </div>
              <button className="btn outline sm" type="submit" disabled={accountBusy}>
                Change email
              </button>
            </form>

            {dangerError && <Banner kind="error">{dangerError}</Banner>}
            <div className="stack" style={{ gap: 8, paddingTop: 12, borderTop: "1px solid var(--border)" }}>
              <button type="button" className="btn outline full" onClick={exportData}>
                <Download size={14} /> Export my data (JSON)
              </button>
              <button type="button" className="btn outline full" onClick={async () => { await logoutAll(); navigate("/login"); }}>
                <LogOut size={14} /> Sign out of all devices
              </button>
              <button type="button" className="btn danger full" onClick={async () => { await logout(); navigate("/login"); }}>
                <LogOut size={14} /> Sign out
              </button>
              <button
                type="button"
                className="link-btn"
                style={{ color: "var(--red)", marginTop: 4 }}
                onClick={() => { setDangerError(""); setConfirmDeleteEmail(""); deleteDialogRef.current?.showModal(); }}
              >
                <Trash2 size={13} /> Delete my account
              </button>
            </div>
          </Card>

          <dialog ref={deleteDialogRef} style={{ border: "1px solid var(--line-strong)", borderRadius: 14, padding: 20, maxWidth: 420, background: "var(--surface)", color: "var(--text)" }}>
            <h3 style={{ marginTop: 0 }}>Delete account</h3>
            {dangerError && <Banner kind="error">{dangerError}</Banner>}
            <p className="muted" style={{ fontSize: 13, lineHeight: 1.55 }}>
              This permanently deletes your profile, chats, quiz attempts, goals, tasks, and assignments.
              Old community posts are anonymised. Type <strong>{user?.email}</strong> to confirm.
            </p>
            <form onSubmit={handleDeleteAccount} className="stack" style={{ gap: 10 }}>
              <TextField
                className="input"
                type="email"
                placeholder={user?.email}
                value={confirmDeleteEmail}
                onChange={(e) => setConfirmDeleteEmail(e.target.value)}
                required
              />
              <div className="row" style={{ gap: 8, justifyContent: "flex-end" }}>
                <button type="button" className="btn outline" onClick={() => deleteDialogRef.current?.close()}>
                  Cancel
                </button>
                <button type="submit" className="btn danger" disabled={accountBusy || confirmDeleteEmail.trim().toLowerCase() !== (user?.email || "").toLowerCase()}>
                  {accountBusy ? "Deleting…" : "Permanently delete"}
                </button>
              </div>
            </form>
          </dialog>
        </div>
      </div>
      <FeatureTour user={user} forceOpen={tourOpen} onClose={() => setTourOpen(false)} />
    </Page>
  );
}

function Row({ label, value }) {
  return (
    <div className="row" style={{ justifyContent: "space-between", padding: "8px 0", fontSize: 13 }}>
      <span className="muted">{label}</span>
      {value}
    </div>
  );
}
