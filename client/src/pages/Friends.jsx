import { useEffect, useState, useCallback, useRef } from "react";
import {
  Users, Trophy, Award, UserPlus, Flame, Bell, Target,
  ShieldAlert, Ban, Trash2, Check, X, Copy, Sparkles, ShieldCheck,
} from "lucide-react";
import { api, errMsg } from "../api";
import { useAuth } from "../context/AuthContext";
import { Page, Card, Section, Banner, Skeleton, timeAgo } from "../components/ui";
import { ThemedSelect } from "../components/SearchableSelect";
import { ThemedSwitch } from "../components/ThemedSwitch";
import { TabPanelMotion } from "../components/TabPanelMotion";
import { TextField } from "../components/TextField";

const TABS = [
  { id: "friends", label: "Friends & Streaks", icon: Users },
  { id: "leaderboard", label: "Leaderboard", icon: Trophy },
  { id: "rewards", label: "Badges & XP", icon: Award },
];

export default function Friends() {
  const { user, refreshUser } = useAuth();
  const [activeTab, setActiveTab] = useState("friends");
  const tabRefs = useRef([]);

  const [friendsData, setFriendsData] = useState(null);
  const [gamification, setGamification] = useState(null);
  const [lbScope, setLbScope] = useState("friends");
  const [leaderboard, setLeaderboard] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Forms
  const [identifier, setIdentifier] = useState("");
  const [sendingReq, setSendingReq] = useState(false);
  const [goalTitle, setGoalTitle] = useState("");
  const [goalTarget, setGoalTarget] = useState(5);
  const [copiedCode, setCopiedCode] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [fRes, gRes] = await Promise.all([
        api.get("/api/friends"),
        api.get("/api/gamification/me"),
      ]);
      setFriendsData(fRes.data);
      setGamification(gRes.data);
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadLeaderboard = useCallback(async (scope) => {
    try {
      const { data } = await api.get(`/api/gamification/leaderboard?scope=${scope}`);
      setLeaderboard(data.rows || []);
    } catch (err) {
      setError(errMsg(err));
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (activeTab === "leaderboard") {
      loadLeaderboard(lbScope);
    }
  }, [activeTab, lbScope, loadLeaderboard]);

  function onTabKeyDown(e, index) {
    let next = null;
    if (e.key === "ArrowRight") next = (index + 1) % TABS.length;
    else if (e.key === "ArrowLeft") next = (index - 1 + TABS.length) % TABS.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = TABS.length - 1;
    if (next !== null) {
      e.preventDefault();
      setActiveTab(TABS[next].id);
      tabRefs.current[next]?.focus();
    }
  }

  async function handleSendRequest(e) {
    e.preventDefault();
    if (!identifier.trim()) return;
    setSendingReq(true);
    setError("");
    setNotice("");
    try {
      await api.post("/api/friends/request", { identifier: identifier.trim() });
      setIdentifier("");
      setNotice("Friend request sent!");
      await loadAll();
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setSendingReq(false);
    }
  }

  async function handleAccept(id) {
    await api.post(`/api/friends/accept/${id}`);
    await loadAll();
  }

  async function handleDecline(id) {
    await api.post(`/api/friends/decline/${id}`);
    await loadAll();
  }

  async function handleRemove(id) {
    await api.delete(`/api/friends/${id}`);
    await loadAll();
  }

  async function handleBlock(userId) {
    await api.post(`/api/friends/block/${userId}`);
    setNotice("User blocked.");
    await loadAll();
  }

  async function handleReport(userId) {
    const reason = window.prompt("Why are you reporting this user? (min 3 chars)");
    if (!reason || reason.trim().length < 3) return;
    try {
      await api.post(`/api/friends/report/${userId}`, { reason: reason.trim() });
      setNotice("Report submitted.");
    } catch (err) {
      setError(errMsg(err));
    }
  }

  async function handleNudge(friendId) {
    setError("");
    setNotice("");
    try {
      await api.post("/api/friends/nudge", { friendId });
      setNotice("Friendly study nudge sent!");
    } catch (err) {
      setError(errMsg(err));
    }
  }

  async function handleCreateSharedGoal(e) {
    e.preventDefault();
    if (!goalTitle.trim()) return;
    const friendIds = (friendsData?.friends || []).map((f) => f.userId);
    try {
      await api.post("/api/friends/shared-goals", {
        title: goalTitle.trim(),
        targetCount: Number(goalTarget) || 5,
        friendIds,
      });
      setGoalTitle("");
      setNotice("Shared goal created!");
      await loadAll();
    } catch (err) {
      setError(errMsg(err));
    }
  }

  async function handleIncrementGoal(goalId) {
    await api.post(`/api/friends/shared-goals/${goalId}/progress`);
    await loadAll();
  }

  async function handleUpdateSettings(patch) {
    setError("");
    try {
      await api.put("/api/gamification/settings", patch);
      await Promise.all([loadAll(), refreshUser?.()]);
      if (activeTab === "leaderboard") await loadLeaderboard(lbScope);
    } catch (err) {
      setError(errMsg(err));
    }
  }

  async function handleUseRestDay() {
    setError("");
    setNotice("");
    try {
      const { data } = await api.post("/api/gamification/rest-day");
      setNotice(data.message);
      await loadAll();
    } catch (err) {
      setError(errMsg(err));
    }
  }

  function copyInviteCode() {
    if (!friendsData?.inviteCode) return;
    navigator.clipboard?.writeText(friendsData.inviteCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  }

  const focusMode = Boolean(gamification?.gamification?.focusMode);

  return (
    <Page>
      {error && <Banner kind="error">{error}</Banner>}
      {notice && <Banner kind="success">{notice}</Banner>}

      <div className="learning-tabs-bar" role="tablist" aria-label="Friends and Gamification">
        {TABS.map((t, idx) => {
          const Icon = t.icon;
          const selected = activeTab === t.id;
          return (
            <button
              key={t.id}
              ref={(el) => { tabRefs.current[idx] = el; }}
              type="button"
              role="tab"
              id={`tab-${t.id}`}
              aria-selected={selected}
              tabIndex={selected ? 0 : -1}
              className="learning-tab"
              onClick={() => setActiveTab(t.id)}
              onKeyDown={(e) => onTabKeyDown(e, idx)}
            >
              <Icon size={16} />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="learning-grid">
          <Skeleton h={120} />
          <Skeleton h={220} />
        </div>
      ) : (
        <TabPanelMotion activeKey={activeTab} labelledBy={`tab-${activeTab}`}>
          {/* ---------------------------------------- TAB 1: FRIENDS & STREAKS */}
          {activeTab === "friends" && (
            <div className="stack" style={{ gap: 16 }}>
              <Card>
                <div className="row" style={{ justifyContent: "space-between", flexWrap: "wrap", gap: 12 }}>
                  <div>
                    <div className="muted" style={{ fontSize: 12 }}>Your Invite Code</div>
                    <div className="row wrap" style={{ gap: 8, marginTop: 6 }}>
                      <code className="invite-code-pill">
                        {friendsData?.inviteCode || "—"}
                      </code>
                      <button type="button" className="btn ghost sm" onClick={copyInviteCode}>
                        <Copy size={14} /> {copiedCode ? "Copied" : "Copy"}
                      </button>
                    </div>
                  </div>

                  <form onSubmit={handleSendRequest} className="row" style={{ gap: 8, flex: 1, minWidth: 240, maxWidth: 440 }}>
                    <TextField
                      type="text"
                      className="input"
                      placeholder="Add by username, invite code, or email"
                      aria-label="Friend username, invite code, or email"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      style={{ flex: 1 }}
                    />
                    <button type="submit" className="btn primary" disabled={sendingReq}>
                      <UserPlus size={15} /> {sendingReq ? "Sending…" : "Add"}
                    </button>
                  </form>
                </div>
              </Card>

              {friendsData?.nudges?.length > 0 && (
                <Card>
                  <Section title="Recent Nudges" sub="Friendly reminders from your study circle">
                    <div className="stack" style={{ gap: 8 }}>
                      {friendsData.nudges.map((n) => (
                        <div key={n.id} className="row" style={{ justifyContent: "space-between", fontSize: 13 }}>
                          <span>
                            <Bell size={13} style={{ verticalAlign: "middle", marginRight: 6 }} />
                            <strong>@{n.fromUsername}</strong>: {n.message}
                          </span>
                          <span className="muted">{timeAgo(n.createdAt)}</span>
                        </div>
                      ))}
                    </div>
                  </Section>
                </Card>
              )}

              {friendsData?.incoming?.length > 0 && (
                <Card>
                  <Section title="Pending Requests">
                    <div className="stack" style={{ gap: 8 }}>
                      {friendsData.incoming.map((r) => (
                        <div key={r.friendshipId} className="action-tile">
                          <span><strong>{r.name}</strong> (@{r.username})</span>
                          <div className="row" style={{ gap: 6 }}>
                            <button type="button" className="btn primary sm" onClick={() => handleAccept(r.friendshipId)}>
                              <Check size={14} /> Accept
                            </button>
                            <button type="button" className="btn ghost sm" onClick={() => handleDecline(r.friendshipId)}>
                              <X size={14} /> Decline
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </Section>
                </Card>
              )}

              <div className="learning-two-col">
                <Card>
                  <Section title="Your Friends" sub="Own streaks, Duo Streaks, and quick nudges">
                    {!friendsData?.friends?.length ? (
                      <p className="muted">No friends added yet. Share your invite code above!</p>
                    ) : (
                      <div className="stack" style={{ gap: 10 }}>
                        {friendsData.friends.map((f) => (
                          <div key={f.userId} className="action-tile" style={{ flexWrap: "wrap" }}>
                            <div className="row" style={{ gap: 10 }}>
                              <span
                                className={`avatar-dot frame-${f.frame || "none"}`}
                                style={{ background: f.avatarColor }}
                              >
                                {(f.name || "L")[0].toUpperCase()}
                              </span>
                              <div>
                                <div style={{ fontWeight: 600, fontSize: 14 }}>
                                  {f.name} <span className="muted">@{f.username}</span>
                                  {f.title && <span className="badge" style={{ marginLeft: 6 }}>{f.title}</span>}
                                </div>
                                <div className="muted" style={{ fontSize: 12 }}>
                                  <Flame size={12} style={{ verticalAlign: "middle" }} /> {f.streak}d streak ·{" "}
                                  <strong>{f.duoStreak}d Duo</strong>
                                  {f.duoWaiting && " (waiting for you today)"}
                                  {!focusMode && ` · Lvl ${f.level} · ${f.weeklyXp} XP`}
                                </div>
                              </div>
                            </div>
                            <div className="row" style={{ gap: 6 }}>
                              <button type="button" className="btn ghost sm" title="Send nudge" onClick={() => handleNudge(f.userId)}>
                                <Bell size={13} /> Nudge
                              </button>
                              <button type="button" className="btn ghost sm" title="Report" onClick={() => handleReport(f.userId)}>
                                <ShieldAlert size={13} />
                              </button>
                              <button type="button" className="btn ghost sm" title="Block" onClick={() => handleBlock(f.userId)}>
                                <Ban size={13} />
                              </button>
                              <button type="button" className="btn ghost sm" title="Remove" onClick={() => handleRemove(f.friendshipId)}>
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </Section>
                </Card>

                <div className="stack" style={{ gap: 16 }}>
                  <Card>
                    <Section title="Shared Goals" sub="Study targets shared with your friends">
                      <form onSubmit={handleCreateSharedGoal} className="row wrap" style={{ gap: 8, marginBottom: 12 }}>
                        <TextField
                          type="text"
                          className="input"
                          placeholder="e.g. Complete 5 quizzes this week"
                          value={goalTitle}
                          onChange={(e) => setGoalTitle(e.target.value)}
                          style={{ flex: "1 1 180px", minWidth: 150 }}
                        />
                        <TextField
                          type="number"
                          className="input weight-num-input"
                          min="1"
                          max="100"
                          aria-label="Target count"
                          value={goalTarget}
                          onChange={(e) => setGoalTarget(e.target.value)}
                          style={{ width: 64 }}
                        />
                        <button type="submit" className="btn primary sm">Add</button>
                      </form>
                      {!friendsData?.sharedGoals?.length ? (
                        <p className="muted" style={{ fontSize: 13 }}>No shared goals yet.</p>
                      ) : (
                        <div className="stack" style={{ gap: 8 }}>
                          {friendsData.sharedGoals.map((g) => {
                            const total = Object.values(g.progressMap || {}).reduce((s, v) => s + (Number(v) || 0), 0);
                            return (
                              <div key={g._id} className="action-tile">
                                <div>
                                  <div style={{ fontWeight: 600, fontSize: 13 }}>
                                    <Target size={13} style={{ verticalAlign: "middle", marginRight: 4 }} />
                                    {g.title}
                                  </div>
                                  <div className="muted" style={{ fontSize: 12 }}>
                                    {total} / {g.targetCount} {g.completed ? "· Completed!" : ""}
                                  </div>
                                </div>
                                {!g.completed && (
                                  <button type="button" className="btn ghost sm" onClick={() => handleIncrementGoal(g._id)}>
                                    +1
                                  </button>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </Section>
                  </Card>

                  <Card>
                    <Section title="Friends Activity Feed">
                      {!friendsData?.activityFeed?.length ? (
                        <p className="muted" style={{ fontSize: 13 }}>No recent friend activity yet.</p>
                      ) : (
                        <div className="stack" style={{ gap: 8 }}>
                          {friendsData.activityFeed.map((a) => (
                            <div key={a.id} className="row" style={{ justifyContent: "space-between", fontSize: 13 }}>
                              <span>
                                <strong>@{a.username}</strong> {a.type.replace("_", " ")} ({a.subjectId})
                              </span>
                              <span className="muted">{timeAgo(a.ts)}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </Section>
                  </Card>
                </div>
              </div>
            </div>
          )}

          {/* -------------------------------------------- TAB 2: LEADERBOARD */}
          {activeTab === "leaderboard" && (
            <Card>
              <Section
                title="Weekly Leaderboard"
                sub={`ISO Week ${gamification?.weekKey || ""} (UTC) · username, avatar & level only`}
                action={
                  <div className="row" style={{ gap: 8 }}>
                    <button
                      type="button"
                      className={`btn sm ${lbScope === "friends" ? "primary" : "ghost"}`}
                      onClick={() => setLbScope("friends")}
                    >
                      Friends
                    </button>
                    <button
                      type="button"
                      className={`btn sm ${lbScope === "global" ? "primary" : "ghost"}`}
                      onClick={() => setLbScope("global")}
                    >
                      Global Top 20 (Opt-in)
                    </button>
                  </div>
                }
              >
                {lbScope === "global" && (
                  <div className="row" style={{ justifyContent: "space-between", marginBottom: 12, fontSize: 13 }}>
                    <span className="muted">
                      Global Top 20 is opt-in only. Demo accounts are excluded.
                    </span>
                    <button
                      type="button"
                      className="btn ghost sm"
                      onClick={() =>
                        handleUpdateSettings({
                          globalLeaderboardOptIn: !gamification?.gamification?.globalLeaderboardOptIn,
                        })
                      }
                    >
                      {gamification?.gamification?.globalLeaderboardOptIn ? "Opt out" : "Opt in"}
                    </button>
                  </div>
                )}

                {leaderboard.length === 0 ? (
                  <p className="muted">No entries on this board yet for this week.</p>
                ) : (
                  <div className="stack" style={{ gap: 8 }}>
                    {leaderboard.map((row) => (
                      <div
                        key={row.userId}
                        className="action-tile"
                        style={row.isMe ? { borderColor: "var(--brand)", background: "var(--brand-soft)" } : undefined}
                      >
                        <div className="row" style={{ gap: 10 }}>
                          <strong style={{ width: 26 }}>#{row.rank}</strong>
                          <span
                            className={`avatar-dot frame-${row.frame || "none"}`}
                            style={{ background: row.avatarColor }}
                          >
                            {(row.username || "L")[0].toUpperCase()}
                          </span>
                          <div>
                            <div style={{ fontWeight: 600, fontSize: 14 }}>
                              @{row.username} {row.isMe && "(You)"}
                              {row.title && <span className="badge" style={{ marginLeft: 6 }}>{row.title}</span>}
                            </div>
                            <div className="muted" style={{ fontSize: 12 }}>Level {row.level}</div>
                          </div>
                        </div>
                        <strong>{row.weeklyXp} XP</strong>
                      </div>
                    ))}
                  </div>
                )}
              </Section>
            </Card>
          )}

          {/* -------------------------------------------- TAB 3: BADGES & XP */}
          {activeTab === "rewards" && gamification && (
            <div className="stack" style={{ gap: 16 }}>
                <div className="learning-two-col">
                  <Card>
                    <Section title={`Level ${gamification.level}`} sub={`${gamification.xp} total XP · ${gamification.weeklyXp} XP this week`}>
                      <div className="mastery-track" style={{ height: 12, marginBottom: 8 }}>
                        <div
                          className="mastery-fill"
                          style={{ width: `${gamification.progressPct}%`, background: "var(--brand)" }}
                        />
                      </div>
                      <div className="row" style={{ justifyContent: "space-between", fontSize: 12 }} >
                        <span className="muted">{gamification.progressPct}% to Level {gamification.level + 1}</span>
                        <span className="muted">Next level at {gamification.nextLevelXp} XP</span>
                      </div>

                      <div className="row" style={{ justifyContent: "space-between", marginTop: 16, flexWrap: "wrap", gap: 8 }}>
                        <div style={{ fontSize: 13 }}>
                          <ShieldCheck size={14} style={{ verticalAlign: "middle", marginRight: 4 }} />
                          Weekly Streak Freeze:{" "}
                          <strong>{gamification.streakFreeze.available} available</strong>
                        </div>
                        <button
                          type="button"
                          className="btn ghost sm"
                          disabled={gamification.streakFreeze.available < 1}
                          onClick={handleUseRestDay}
                        >
                          Use Rest-Day Token
                        </button>
                      </div>
                    </Section>
                  </Card>

                  <Card>
                    <Section title="Cosmetic Rewards & Preferences" sub="Unlocked automatically as you level up">
                      <div className="stack" style={{ gap: 10 }}>
                        <div className="field" style={{ marginBottom: 0 }}>
                          <label htmlFor="cosmetic-title">Title</label>
                          <ThemedSelect
                            id="cosmetic-title"
                            value={gamification.gamification.activeTitle}
                            onChange={(val) => handleUpdateSettings({ activeTitle: val })}
                            options={gamification.unlockedTitles.map((t) => ({ value: t.id, label: t.label }))}
                          />
                        </div>

                        <div className="field" style={{ marginBottom: 0 }}>
                          <label htmlFor="cosmetic-frame">Avatar Frame</label>
                          <ThemedSelect
                            id="cosmetic-frame"
                            value={gamification.gamification.activeFrame}
                            onChange={(val) => handleUpdateSettings({ activeFrame: val })}
                            options={gamification.unlockedFrames.map((f) => ({ value: f.id, label: f.label }))}
                          />
                        </div>

                        <div className="toggle-row">
                          <span>Focus mode (hide XP &amp; leaderboard badges across the app)</span>
                          <ThemedSwitch
                            ariaLabel="Focus mode"
                            checked={focusMode}
                            onChange={(next) => handleUpdateSettings({ focusMode: next })}
                          />
                        </div>
                      </div>
                    </Section>
                  </Card>
                </div>

                <Card>
                  <Section
                    title="Badges"
                    sub={`${gamification.badges.filter((b) => b.earned).length} of ${gamification.badges.length} unlocked`}
                  >
                    <div className="badges-grid">
                      {gamification.badges.map((b) => (
                        <div key={b.id} className={`badge-card ${b.earned ? "earned" : "locked"}`}>
                          <div className="row" style={{ justifyContent: "space-between", marginBottom: 4 }}>
                            <Sparkles size={15} style={{ color: b.earned ? "var(--brand)" : "var(--muted)" }} />
                            <span className="badge">{b.tier}</span>
                          </div>
                          <div style={{ fontWeight: 600, fontSize: 13 }}>{b.name}</div>
                          <div className="muted" style={{ fontSize: 12 }}>{b.description}</div>
                        </div>
                      ))}
                    </div>
                  </Section>
                </Card>
              </div>
          )}
        </TabPanelMotion>
      )}
    </Page>
  );
}
