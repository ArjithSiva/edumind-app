import { useEffect, useState, useCallback, useRef } from "react";
import {
  Users, Search, Plus, LogIn, LogOut, Pin, Flag, Trash2, MessageSquare, Send,
} from "lucide-react";
import { api, errMsg } from "../api";
import { useAuth } from "../context/AuthContext";
import { Page, Card, Section, Banner, Skeleton, Markdown, timeAgo } from "../components/ui";
import { ThemedSelect } from "../components/SearchableSelect";
import { ThemedSwitch } from "../components/ThemedSwitch";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { TabPanelMotion } from "../components/TabPanelMotion";
import { TextField } from "../components/TextField";

const TABS = [
  { id: "groups", label: "My Groups & Board", icon: Users },
  { id: "matching", label: "Find Study Partners", icon: Search },
];

export default function Groups() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState("groups");
  const tabRefs = useRef([]);

  const [groups, setGroups] = useState([]);
  const [activeGroupId, setActiveGroupId] = useState("");
  const [board, setBoard] = useState(null);
  const [profile, setProfile] = useState(null);
  const [matches, setMatches] = useState([]);
  const [optedIn, setOptedIn] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Forms
  const [joinCode, setJoinCode] = useState("");
  const [groupName, setGroupName] = useState("");
  const [groupSubject, setGroupSubject] = useState(user?.subjects?.[0] || "General");
  const [postTitle, setPostTitle] = useState("");
  const [postBody, setPostBody] = useState("");
  const [postKind, setPostKind] = useState("question");
  const [replyDrafts, setReplyDrafts] = useState({});

  const loadGroups = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const { data } = await api.get("/api/groups");
      setGroups(data.groups || []);
      setProfile(data.profile);
      if (!activeGroupId && data.groups?.length) {
        setActiveGroupId(data.groups[0]._id);
      }
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setLoading(false);
    }
  }, [activeGroupId]);

  const loadBoard = useCallback(async (gid) => {
    if (!gid) return;
    try {
      const { data } = await api.get(`/api/groups/${gid}/board`);
      setBoard(data);
    } catch (err) {
      if (err?.response?.status !== 304) setError(errMsg(err));
    }
  }, []);

  const loadMatches = useCallback(async () => {
    try {
      const { data } = await api.get("/api/groups/matches");
      setMatches(data.matches || []);
      setOptedIn(Boolean(data.optedIn));
    } catch (err) {
      setError(errMsg(err));
    }
  }, []);

  useEffect(() => {
    loadGroups();
  }, []);

  // Polling with ETag every 20s while visible (6B.5)
  useEffect(() => {
    if (!activeGroupId || activeTab !== "groups") return;
    loadBoard(activeGroupId);
    const id = setInterval(() => {
      if (document.visibilityState === "visible") loadBoard(activeGroupId);
    }, 20000);
    return () => clearInterval(id);
  }, [activeGroupId, activeTab, loadBoard]);

  useEffect(() => {
    if (activeTab === "matching") loadMatches();
  }, [activeTab, loadMatches]);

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

  async function handleCreateGroup(e) {
    e.preventDefault();
    if (!groupName.trim()) return;
    setError("");
    try {
      const { data } = await api.post("/api/groups", {
        name: groupName.trim(),
        subjectId: groupSubject,
      });
      setGroupName("");
      setActiveGroupId(data.group._id);
      await loadGroups();
    } catch (err) {
      setError(errMsg(err));
    }
  }

  async function handleJoinGroup(e) {
    e.preventDefault();
    if (!joinCode.trim()) return;
    setError("");
    try {
      const { data } = await api.post("/api/groups/join", { inviteCode: joinCode.trim() });
      setJoinCode("");
      setActiveGroupId(data.group._id);
      await loadGroups();
    } catch (err) {
      setError(errMsg(err));
    }
  }

  async function handleLeaveGroup() {
    if (!activeGroupId) return;
    await api.post(`/api/groups/${activeGroupId}/leave`);
    setActiveGroupId("");
    setBoard(null);
    await loadGroups();
  }

  async function handleDeleteGroup() {
    setConfirmDelete(false);
    try {
      await api.delete(`/api/groups/${activeGroupId}`);
      setActiveGroupId("");
      setBoard(null);
      await loadGroups();
      setNotice("Group deleted.");
    } catch (err) {
      setError(errMsg(err, "Couldn't delete the group."));
    }
  }

  async function handleCreatePost(e) {
    e.preventDefault();
    if (!postTitle.trim() || !postBody.trim()) return;
    try {
      await api.post(`/api/groups/${activeGroupId}/posts`, {
        kind: postKind,
        title: postTitle.trim(),
        body: postBody.trim(),
      });
      setPostTitle("");
      setPostBody("");
      await loadBoard(activeGroupId);
    } catch (err) {
      setError(errMsg(err));
    }
  }

  async function handleReply(postId) {
    const body = (replyDrafts[postId] || "").trim();
    if (!body) return;
    await api.post(`/api/groups/${activeGroupId}/posts/${postId}/replies`, { body });
    setReplyDrafts((d) => ({ ...d, [postId]: "" }));
    await loadBoard(activeGroupId);
  }

  async function handlePin(postId) {
    await api.post(`/api/groups/${activeGroupId}/posts/${postId}/pin`);
    await loadBoard(activeGroupId);
  }

  async function handleReport(postId) {
    await api.post(`/api/groups/${activeGroupId}/posts/${postId}/report`);
    setNotice("Post hidden and flagged for review.");
    await loadBoard(activeGroupId);
  }

  async function handleDeletePost(postId) {
    await api.delete(`/api/groups/${activeGroupId}/posts/${postId}`);
    await loadBoard(activeGroupId);
  }

  async function handleSaveProfile(e) {
    e.preventDefault();
    setError("");
    try {
      const { data } = await api.put("/api/groups/profile", profile);
      setProfile(data.profile);
      setNotice("Study partner profile updated.");
      await loadMatches();
    } catch (err) {
      setError(errMsg(err));
    }
  }

  return (
    <Page>
      {error && <Banner kind="error">{error}</Banner>}
      {notice && <Banner kind="success">{notice}</Banner>}

      <div className="learning-tabs-bar" role="tablist" aria-label="Study Groups">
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

      <TabPanelMotion activeKey={activeTab} labelledBy={`tab-${activeTab}`}>
      {/* -------------------------------------------------- TAB 1: GROUPS */}
      {activeTab === "groups" && (
        loading ? (
          <Skeleton h={200} />
        ) : (
          <div className="learning-two-col">
            <div className="stack" style={{ gap: 16 }}>
              <Card>
                <Section title="Create or Join a Group">
                  <form onSubmit={handleCreateGroup} className="row wrap" style={{ gap: 8, marginBottom: 10 }}>
                    <TextField
                      type="text"
                      className="input"
                      placeholder="New group name"
                      value={groupName}
                      onChange={(e) => setGroupName(e.target.value)}
                      style={{ flex: "1 1 160px", minWidth: 140 }}
                    />
                    <div style={{ flex: "0 1 165px", minWidth: 130 }}>
                      <ThemedSelect
                        ariaLabel="Group subject"
                        value={groupSubject}
                        onChange={(val) => setGroupSubject(val)}
                        options={(user?.subjects?.length ? user.subjects : ["General"]).map((s) => ({ value: s, label: s }))}
                      />
                    </div>
                    <button type="submit" className="btn primary sm" style={{ height: 40 }}>
                      <Plus size={14} /> Create
                    </button>
                  </form>
                  <form onSubmit={handleJoinGroup} className="row wrap" style={{ gap: 8 }}>
                    <TextField
                      type="text"
                      className="input"
                      placeholder="Enter invite code (e.g. GRP-A1B2C3)"
                      value={joinCode}
                      onChange={(e) => setJoinCode(e.target.value)}
                      style={{ flex: "1 1 180px", minWidth: 150 }}
                    />
                    <button type="submit" className="btn ghost sm" style={{ height: 40 }}>
                      <LogIn size={14} /> Join
                    </button>
                  </form>
                </Section>
              </Card>

              <Card>
                <Section title="Your Study Groups">
                  {groups.length === 0 ? (
                    <p className="muted" style={{ fontSize: 13 }}>
                      You aren't in any study groups yet. Create one or join by invite code!
                    </p>
                  ) : (
                    <div className="stack" style={{ gap: 8 }}>
                      {groups.map((g) => (
                        <button
                          key={g._id}
                          type="button"
                          className="action-tile"
                          style={
                            activeGroupId === g._id
                              ? { borderColor: "var(--brand)", background: "var(--brand-soft)", textAlign: "left" }
                              : { textAlign: "left" }
                          }
                          onClick={() => setActiveGroupId(g._id)}
                        >
                          <div>
                            <div style={{ fontWeight: 600, fontSize: 14 }}>{g.name}</div>
                            <div className="muted" style={{ fontSize: 12 }}>
                              {g.subjectId} · Invite: <strong>{g.inviteCode}</strong>
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </Section>
              </Card>

              {board?.members?.length > 0 && (
                <Card>
                  <Section title="Group Weekly XP">
                    <div className="stack" style={{ gap: 6 }}>
                      {board.members.map((member) => (
                        <div key={member.userId} className="row" style={{ justifyContent: "space-between", fontSize: 13 }}>
                          <span>@{member.username} ({member.role}) · Lvl {member.level}</span>
                          <strong>{member.weeklyXp} XP</strong>
                        </div>
                      ))}
                    </div>
                  </Section>
                </Card>
              )}
            </div>

            <ConfirmDialog open={confirmDelete} title="Delete this group?"
              text="The group, its posts and replies are removed for every member."
              onConfirm={handleDeleteGroup} onClose={() => setConfirmDelete(false)} />

            {/* Group Board */}
            <Card>
              {!board?.group ? (
                <p className="muted">Select a group to view its async study board.</p>
              ) : (
                <Section
                  title={board.group.name}
                  sub={`Invite code: ${board.group.inviteCode} · Polls every 20s`}
                  action={
                    <span className="row" style={{ gap: 6 }}>
                      <button type="button" className="btn ghost sm" onClick={handleLeaveGroup}>
                        <LogOut size={13} /> Leave
                      </button>
                      {board.myRole === "owner" && (
                        <button type="button" className="icon-btn" style={{ width: 30, height: 30 }}
                          onClick={() => setConfirmDelete(true)} aria-label="Delete group" title="Delete group">
                          <Trash2 size={13} />
                        </button>
                      )}
                    </span>
                  }
                >
                  <form onSubmit={handleCreatePost} className="stack" style={{ gap: 8, marginBottom: 16 }}>
                    <div className="row" style={{ gap: 8 }}>
                      <div style={{ width: 132, flex: "none" }}>
                        <ThemedSelect
                          ariaLabel="Post kind"
                          value={postKind}
                          onChange={(val) => setPostKind(val)}
                          options={[
                            { value: "question", label: "Question" },
                            { value: "note", label: "Note" },
                            { value: "resource", label: "Resource" },
                          ]}
                        />
                      </div>
                      <TextField
                        type="text"
                        placeholder="Post title"
                        value={postTitle}
                        onChange={(e) => setPostTitle(e.target.value)}
                        style={{ flex: 1 }}
                      />
                    </div>
                    <textarea
                      className="input"
                      rows={3}
                      placeholder="Write a question, summary, or study tip (markdown supported)…"
                      value={postBody}
                      onChange={(e) => setPostBody(e.target.value)}
                      style={{ fontSize: 15 }}
                    />
                    <button type="submit" className="btn primary sm">Post to Board</button>
                  </form>

                  <div className="stack" style={{ gap: 12 }}>
                    {(board.posts || []).map((p) => (
                      <div key={p._id} className="action-tile" style={{ flexDirection: "column", alignItems: "stretch" }}>
                        <div className="row" style={{ justifyContent: "space-between", fontSize: 12 }}>
                          <span>
                            {p.pinned && <Pin size={12} style={{ color: "var(--brand)", marginRight: 4 }} />}
                            <strong>@{p.username}</strong> · <span className="badge">{p.kind}</span> · {timeAgo(p.createdAt)}
                          </span>
                          <div className="row" style={{ gap: 4 }}>
                            {board.myRole === "owner" && (
                              <button type="button" className="btn ghost sm" title="Pin" onClick={() => handlePin(p._id)}>
                                <Pin size={12} />
                              </button>
                            )}
                            <button type="button" className="btn ghost sm" title="Report & hide" onClick={() => handleReport(p._id)}>
                              <Flag size={12} />
                            </button>
                            {(board.myRole === "owner" || String(p.userId) === String(user?._id)) && (
                              <button type="button" className="btn ghost sm" title="Delete" onClick={() => handleDeletePost(p._id)}>
                                <Trash2 size={12} />
                              </button>
                            )}
                          </div>
                        </div>
                        <strong style={{ fontSize: 14, marginTop: 4 }}>{p.title}</strong>
                        <div style={{ fontSize: 13 }}><Markdown>{p.body}</Markdown></div>

                        {p.replies?.length > 0 && (
                          <div className="stack" style={{ gap: 4, marginTop: 8, paddingLeft: 10, borderLeft: "2px solid var(--line)" }}>
                            {p.replies.map((r) => (
                              <div key={r._id} style={{ fontSize: 12 }}>
                                <strong>@{r.username}:</strong> {r.body}
                              </div>
                            ))}
                          </div>
                        )}

                        <div className="row" style={{ gap: 6, marginTop: 8 }}>
                          <TextField
                            type="text"
                            placeholder="Write a reply…"
                            value={replyDrafts[p._id] || ""}
                            onChange={(e) => setReplyDrafts((d) => ({ ...d, [p._id]: e.target.value }))}
                            style={{ flex: 1, fontSize: 12 }}
                          />
                          <button type="button" className="btn ghost sm" onClick={() => handleReply(p._id)}>
                            <Send size={12} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </Section>
              )}
            </Card>
          </div>
        )
      )}

      {/* -------------------------------------------------- TAB 2: MATCHING */}
      {activeTab === "matching" && (
        <div className="learning-two-col">
          <Card>
            <Section title="Your Partner Profile" sub="Opt-in only (default OFF) · shows username, avatar & level only">
              {profile && (
                <form onSubmit={handleSaveProfile} className="stack" style={{ gap: 10 }}>
                  <div className="toggle-row">
                    <span>Opt in to Study Partner Matching</span>
                    <ThemedSwitch
                      ariaLabel="Opt in to Study Partner Matching"
                      checked={Boolean(profile.lookingForGroup)}
                      onChange={(next) => setProfile((p) => ({ ...p, lookingForGroup: next }))}
                    />
                  </div>

                  <div className="field" style={{ marginBottom: 0 }}>
                    <label htmlFor="sp-goal">Exam / Goal</label>
                    <TextField
                      id="sp-goal"
                      className="input"
                      type="text"
                      value={profile.examOrGoal || ""}
                      onChange={(e) => setProfile((p) => ({ ...p, examOrGoal: e.target.value }))}
                    />
                  </div>

                  <div className="field" style={{ marginBottom: 0 }}>
                    <label htmlFor="sp-level">Current Level</label>
                    <ThemedSelect
                      id="sp-level"
                      value={String(profile.level || 2)}
                      onChange={(val) => setProfile((p) => ({ ...p, level: Number(val) }))}
                      options={[
                        { value: "1", label: "1 — Beginner" },
                        { value: "2", label: "2 — Intermediate" },
                        { value: "3", label: "3 — Advanced" },
                      ]}
                    />
                  </div>

                  <button type="submit" className="btn primary sm">Save Profile &amp; Find Matches</button>
                </form>
              )}
            </Section>
          </Card>

          <Card>
            <Section title="Top 5 Study Partner Matches" sub="Scored by subject overlap, goal, level proximity & availability">
              {!optedIn ? (
                <p className="muted" style={{ fontSize: 13 }}>
                  Enable &ldquo;Opt in to Study Partner Matching&rdquo; on the left to see ranked matches.
                </p>
              ) : matches.length === 0 ? (
                <div className="empty-state" style={{ padding: "16px 0" }}>
                  <MessageSquare size={24} style={{ color: "var(--muted)" }} />
                  <h4>No matching partners found yet</h4>
                  <p className="muted" style={{ fontSize: 13 }}>
                    Try creating a study group and sharing the invite code with your friends!
                  </p>
                  <button type="button" className="btn primary sm" onClick={() => setActiveTab("groups")}>
                    Create a Group
                  </button>
                </div>
              ) : (
                <div className="stack" style={{ gap: 10 }}>
                  {matches.map((match) => (
                    <div key={match.userId} className="action-tile" style={{ flexDirection: "column", alignItems: "stretch" }}>
                      <div className="row" style={{ justifyContent: "space-between" }}>
                        <strong>
                          @{match.username} {match.isDemo && <span className="badge">Sample learner</span>}
                        </strong>
                        <strong style={{ color: "var(--brand)" }}>{match.score}% match</strong>
                      </div>
                      <div className="muted" style={{ fontSize: 12 }}>
                        Goal: {match.examOrGoal} · Subject overlap {match.breakdown.subjectOverlapPct}% · Level proximity {match.breakdown.levelProximityPct}%
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Section>
          </Card>
        </div>
      )}
      </TabPanelMotion>
    </Page>
  );
}
