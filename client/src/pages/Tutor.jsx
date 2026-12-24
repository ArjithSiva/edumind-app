import { useLocation } from "react-router-dom";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { m, AnimatePresence } from "motion/react";
import {
  Send, Square, RotateCcw, Pin, ThumbsUp, ThumbsDown, Copy, Check, Lightbulb, Plus, Trash2, MessageSquare,
  Mic, MicOff, Volume2, VolumeX, Headphones, SlidersHorizontal, X,
} from "lucide-react";
import { api, apiUrl, errMsg } from "../api";
import { AskGroupButton } from "../components/AskGroupButton";
import { useAuth } from "../context/AuthContext";
import { useModels } from "../context/ModelsContext";
import { useOnlineStatus } from "../hooks/useOnlineStatus";
import { useCatalog } from "../hooks/useCatalog";
import { useVoiceInput } from "../hooks/useVoiceInput";
import { useSpeech } from "../hooks/useSpeech";
import { ModelPicker } from "../components/ModelPicker";
import { ThemedSelect, TopicRecommenderCombobox } from "../components/SearchableSelect";
import { Page, Card, Banner, Markdown, Typing, timeAgo, ResourceList } from "../components/ui";
import { describeRef } from "@edumind/shared/catalog";

const STARTERS = [
  "Explain recursion with a simple example",
  "Difference between a stack and a queue",
  "Why do we need Big-O notation?",
  "When should I use a LEFT JOIN instead of INNER JOIN?",
];

export default function Tutor() {
  const { user } = useAuth();
  const { state: navState } = useLocation();
  const linked = describeRef(navState?.topic, navState?.subject);
  const { getSelection } = useModels();
  const online = useOnlineStatus();
  const [messages, setMessages] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [sessionId, setSessionId] = useState(null);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [filterSubject, setFilterSubject] = useState(linked.subject);
  const [filterTopic, setFilterTopic] = useState(linked.topic);
  const [filterTopicId, setFilterTopicId] = useState(navState?.topic || "");
  const [engineSummary, setEngineSummary] = useState(null);
  const [engineLoading, setEngineLoading] = useState(false);
  const [engineError, setEngineError] = useState("");
  const { catalog, loading: catalogLoading, error: catalogError } = useCatalog();
  const [copiedIdx, setCopiedIdx] = useState(-1);
  const [handsFree, setHandsFree] = useState(false);
  const [mobileChatsOpen, setMobileChatsOpen] = useState(false);
  const [mobileScopeOpen, setMobileScopeOpen] = useState(false);

  const scroller = useRef(null);
  const inputRef = useRef(null);
  const abortRef = useRef(null);
  const lastSpokenIdxRef = useRef(-1);

  // Grow the prompt box with its text; scroll only once it reaches the cap.
  // Runs for typing, voice input and the clear after sending alike.
  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    const border = el.offsetHeight - el.clientHeight;
    const needed = el.scrollHeight + border;
    el.style.height = `${Math.min(needed, 120)}px`;
    el.style.overflowY = needed > 120 ? "auto" : "hidden";
  }, [input]);

  const speech = useSpeech({ lang: user?.language || "en" });
  const voice = useVoiceInput({
    silenceStop: handsFree,
    lang: user?.language || "en",
    onTranscript: (text) => {
      if (handsFree) {
        ask(text);
      } else {
        setInput((prev) => (prev ? `${prev} ${text}` : text));
        inputRef.current?.focus();
      }
    },
  });

  // Hands-free: auto-speak new completed assistant messages, then re-listen
  useEffect(() => {
    if (!handsFree || busy) return;
    const lastIdx = messages.length - 1;
    const last = messages[lastIdx];
    if (last && last.role === "assistant" && !last.streaming && last.content && lastSpokenIdxRef.current !== lastIdx) {
      lastSpokenIdxRef.current = lastIdx;
      speech.speak(last.content, {
        onEnd: () => {
          if (handsFree && online) voice.start();
        },
      });
    }
  }, [handsFree, busy, messages, online]);

  const loadSessions = () =>
    api.get("/api/tutor/sessions").then(({ data }) => setSessions(data.sessions)).catch(() => {});

  useEffect(() => {
    loadSessions();
    setEngineLoading(true);
    setEngineError("");
    api
      .get("/api/engine/summary")
      .then(({ data }) => setEngineSummary(data))
      .catch(() => setEngineError("Couldn't load weak-topic suggestions right now."))
      .finally(() => setEngineLoading(false));
  }, []);

  const subjectOptions = useMemo(() => {
    const base = [{ value: "", label: "Any subject" }];
    for (const s of user?.subjects || []) {
      base.push({ value: s, label: s });
    }
    return base;
  }, [user?.subjects]);

  const catalogTopicsForSubject = useMemo(() => {
    const streams = catalog?.streams || [];
    const subLower = filterSubject.trim().toLowerCase();
    const out = [];
    const seen = new Set();
    for (const st of streams) {
      for (const prog of st.programmes || []) {
        for (const subj of prog.subjects || []) {
          const match = !subLower
            ? (user?.subjects || []).some((us) => us.toLowerCase() === subj.name.toLowerCase() || us.toLowerCase() === subj.id.toLowerCase())
            : subj.name.toLowerCase() === subLower || subj.id.toLowerCase() === subLower;
          if (!match) continue;
          for (const t of subj.topics || []) {
            if (seen.has(t.id)) continue;
            seen.add(t.id);
            out.push({ id: t.id, label: t.name, hint: subj.name });
          }
        }
      }
    }
    return out;
  }, [catalog, filterSubject, user?.subjects]);

  const recommendedTopics = useMemo(() => {
    const weak = engineSummary?.weakTopics || [];
    const subLower = filterSubject.trim().toLowerCase();
    const catalogLabelById = new Map();
    for (const st of catalog?.streams || []) {
      for (const prog of st.programmes || []) {
        for (const subj of prog.subjects || []) {
          for (const t of subj.topics || []) {
            catalogLabelById.set(String(t.id).toLowerCase(), t.name);
          }
        }
      }
    }
    return weak
      .filter((t) => {
        if (!subLower) return true;
        return (
          String(t.subjectId || "").toLowerCase() === subLower ||
          String(t.subjectId || "").toLowerCase().includes(subLower.split(" ")[0])
        );
      })
      .slice(0, 6)
      .map((t) => {
        const mapped = catalogLabelById.get(String(t.topicId || "").toLowerCase());
        const pretty = mapped || String(t.topicId || "")
          .replace(/^custom:/, "")
          .replace(/[-_]+/g, " ")
          .replace(/\b\w/g, (c) => c.toUpperCase());
        return {
          id: t.topicId,
          label: pretty || t.topicId,
          hint: `${t.attempts || 0} attempt${t.attempts === 1 ? "" : "s"} · needs review`,
          scorePct: typeof t.smoothedPct === "number" ? t.smoothedPct : undefined,
        };
      });
  }, [engineSummary, filterSubject, catalog]);

  useEffect(() => {
    if (user?.subjects?.length) setFilterSubject((s) => s || user.subjects[0]);
  }, [user]);

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" });
  }, [messages, busy]);

  // Stop any in-flight stream when leaving the page.
  useEffect(() => () => abortRef.current?.abort(), []);

  async function openSession(id) {
    abortRef.current?.abort(); // don't let a streaming answer bleed into the chat being opened
    setError("");
    try {
      const { data } = await api.get(`/api/tutor/sessions/${id}`);
      setMessages(data.messages.map((msg) => ({ id: msg._id, feedback: msg.feedback || "", role: msg.role, content: msg.content, resources: msg.resources })));
      setSessionId(id);
    } catch (err) {
      setError(errMsg(err));
    }
  }

  function newChat() {
    abortRef.current?.abort();
    setMessages([]);
    setSessionId(null);
    setError("");
    setBusy(false);
    inputRef.current?.focus();
  }

  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const deleteDialogRef = useRef(null);

  function askDeleteSession(id, e) {
    e.stopPropagation();
    setConfirmDeleteId(id);
    deleteDialogRef.current?.showModal();
  }

  async function confirmDeleteSession() {
    const id = confirmDeleteId;
    deleteDialogRef.current?.close();
    setConfirmDeleteId(null);
    if (!id) return;
    try {
      await api.delete(`/api/tutor/sessions/${id}`);
      if (id === sessionId) newChat();
      loadSessions();
    } catch (err) {
      setError(errMsg(err));
    }
  }

  async function togglePin(session, e) {
    e.stopPropagation();
    try {
      await api.patch(`/api/tutor/sessions/${session.sessionId}/meta`, { pinned: !session.pinned });
      await loadSessions();
    } catch (err) {
      setError(errMsg(err, "Couldn't pin that chat."));
    }
  }

  async function rate(msg, value) {
    const next = msg.feedback === value ? "" : value;
    const set = (feedback) => setMessages((prev) => prev.map((x) => (x.id === msg.id ? { ...x, feedback } : x)));
    set(next);
    try {
      await api.post(`/api/tutor/messages/${msg.id}/feedback`, { feedback: next });
    } catch (err) {
      set(msg.feedback || "");
      setError(errMsg(err, "Couldn't save your feedback."));
    }
  }

  function pinButton(s, size) {
    const act = (e) => togglePin(s, e);
    return (
      <span role="button" tabIndex={0} onClick={act}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), act(e))}
        aria-pressed={s.pinned} aria-label={s.pinned ? "Unpin chat" : "Pin chat"} title={s.pinned ? "Unpin chat" : "Pin chat"}
        style={{ color: s.pinned ? "var(--brand)" : "var(--muted)", display: "grid", placeItems: "center", padding: 4 }}>
        <Pin size={size} fill={s.pinned ? "currentColor" : "none"} />
      </span>
    );
  }

  function stopStreaming() {
    abortRef.current?.abort();
    setBusy(false);
  }

  async function copyMessage(text, idx) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIdx(idx);
      setTimeout(() => setCopiedIdx(-1), 1500);
    } catch { /* ignore */ }
  }

  async function ask(question, { isRegenerate = false } = {}) {
    const q = question.trim();
    if (!q || busy || !online) return;

    setError("");
    if (!isRegenerate) setInput("");
    setMessages((m) => [
      ...m,
      ...(isRegenerate ? [] : [{ role: "user", content: q }]),
      { role: "assistant", content: "", resources: [], streaming: true },
    ]);
    setBusy(true);

    const controller = new AbortController();
    abortRef.current = controller;

    const sel = getSelection("tutor");
    let tz = "UTC";
    try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"; } catch { /* ignore */ }

    const headers = {
      "Content-Type": "application/json",
      "X-Timezone": tz,
      ...(sel?.provider ? { "X-AI-Provider": sel.provider } : {}),
      ...(sel?.model ? { "X-AI-Model": sel.model } : {}),
    };

    try {
      const res = await fetch(apiUrl("/api/tutor/ask/stream"), {
        method: "POST",
        credentials: "include",
        headers,
        body: JSON.stringify({
          question: q,
          sessionId: sessionId || undefined,
          subject: filterSubject || undefined,
          topic: filterTopic.trim() || undefined,
          topicId: filterTopicId || undefined,
        }),
        signal: controller.signal,
      });

      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.message || `Request failed (${res.status})`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let currentEvent = "message";
      let sawDone = false;

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          const trimmed = line.trim();
          if (trimmed.startsWith("event:")) {
            currentEvent = trimmed.slice(6).trim();
          } else if (trimmed.startsWith("data:")) {
            const payload = JSON.parse(trimmed.slice(5).trim());
            if (currentEvent === "meta") {
              if (payload.sessionId) setSessionId(payload.sessionId);
              setMessages((prev) => {
                const copy = [...prev];
                const last = copy[copy.length - 1];
                if (last?.role === "assistant") {
                  copy[copy.length - 1] = { ...last, provider: payload.provider, model: payload.model };
                }
                return copy;
              });
            } else if (currentEvent === "delta") {
              setMessages((prev) => {
                const copy = [...prev];
                const last = copy[copy.length - 1];
                if (last?.role === "assistant") {
                  copy[copy.length - 1] = { ...last, content: (last.content || "") + payload.text };
                }
                return copy;
              });
            } else if (currentEvent === "done") {
              sawDone = true;
              setMessages((prev) => {
                const copy = [...prev];
                const last = copy[copy.length - 1];
                if (last?.role === "assistant") {
                  copy[copy.length - 1] = {
                    ...last,
                    id: payload.messageId,
                    content: last.content.replace(/^\[\[OFFTOPIC\]\]\s*/i, ""),
                    source: payload.source,
                    provider: payload.provider || last.provider,
                    model: payload.model || last.model,
                    resources: payload.resources || [],
                    streaming: false,
                  };
                }
                return copy;
              });
              loadSessions();
            } else if (currentEvent === "error") {
              throw new Error(payload.message || "AI provider unavailable");
            }
          }
        }
      }

      if (!sawDone) {
        // The connection ended before the server finished (e.g. a function timeout).
        setMessages((prev) => {
          const copy = [...prev];
          const last = copy[copy.length - 1];
          if (last?.role === "assistant") copy[copy.length - 1] = { ...last, streaming: false };
          return copy;
        });
        setError("The answer was interrupted. Press Regenerate to try again.");
      }
    } catch (err) {
      if (err.name === "AbortError") {
        setMessages((prev) => {
          const copy = [...prev];
          const last = copy[copy.length - 1];
          if (last?.role === "assistant") {
            copy[copy.length - 1] = { ...last, streaming: false };
          }
          return copy;
        });
      } else {
        setError(err.message || "The tutor didn't answer. Try again.");
        setMessages((m) => (isRegenerate ? m.slice(0, -1) : m.slice(0, -2)));
        if (!isRegenerate) setInput(q);
      }
    } finally {
      abortRef.current = null;
      setBusy(false);
      inputRef.current?.focus();
    }
  }

  function regenerateLast() {
    const lastUser = [...messages].reverse().find((m) => m.role === "user");
    if (!lastUser || busy) return;
    setMessages((m) => (m[m.length - 1]?.role === "assistant" ? m.slice(0, -1) : m));
    ask(lastUser.content, { isRegenerate: true });
  }

  useEffect(() => {
    if (!mobileChatsOpen && !mobileScopeOpen) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") {
        setMobileChatsOpen(false);
        setMobileScopeOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mobileChatsOpen, mobileScopeOpen]);

  const activeSessionTitle = sessions.find((s) => s.sessionId === sessionId)?.title || "New chat";
  const scopeLabel = [filterSubject || "All subjects", filterTopic.trim()].filter(Boolean).join(" · ");

  return (
    <Page className="tutor-page">
      <div className="tutor-shell">
        {/* ------------------------------------------------- desktop history */}
        <Card className="tutor-history-desktop">
          <button className="btn full" onClick={newChat} style={{ marginBottom: 14 }}>
            <Plus size={15} /> New chat
          </button>

          <p className="sec-sub" style={{ marginBottom: 10 }}>Past conversations</p>

          {sessions.length === 0 ? (
            <p className="muted" style={{ fontSize: 12.5 }}>
              Nothing yet. Ask your first question and it&apos;ll be saved here.
            </p>
          ) : (
            <div className="stack" style={{ gap: 4 }}>
              {sessions.map((s) => (
                <button
                  key={s.sessionId}
                  onClick={() => openSession(s.sessionId)}
                  className="row"
                  style={{
                    padding: "9px 10px", borderRadius: 9, textAlign: "left", width: "100%",
                    background: s.sessionId === sessionId ? "var(--brand-soft)" : "transparent",
                    color: s.sessionId === sessionId ? "var(--brand)" : "var(--text)",
                  }}
                >
                  <MessageSquare size={14} style={{ flex: "none", opacity: 0.7 }} />
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span style={{
                      display: "block", fontSize: 12.5, fontWeight: 500,
                      whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis",
                    }}>{s.title}</span>
                    <small className="muted" style={{ fontSize: 11 }}>{timeAgo(s.updatedAt)}</small>
                  </span>
                  {pinButton(s, 13)}
                  <span
                    role="button"
                    tabIndex={0}
                    onClick={(e) => askDeleteSession(s.sessionId, e)}
                    onKeyDown={(e) => e.key === "Enter" && askDeleteSession(s.sessionId, e)}
                    style={{ color: "var(--muted)", display: "grid", placeItems: "center", padding: 2 }}
                    title="Delete chat"
                  >
                    <Trash2 size={13} />
                  </span>
                </button>
              ))}
            </div>
          )}
        </Card>

        {/* ---------------------------------------------------- chat */}
        <Card className="tutor-chat-card" pad={false}>
          <div className="tutor-mobile-bar">
            <button
              type="button"
              className="tutor-bar-pill"
              onClick={() => setMobileChatsOpen(true)}
              aria-label="Open previous chats"
            >
              <MessageSquare size={14} />
              <span>{sessions.length || 0}</span>
            </button>
            <span className="tutor-bar-title">{activeSessionTitle}</span>
            <div className="row" style={{ gap: 8, flex: "none" }}>
              <button
                type="button"
                className={`icon-btn tutor-bar-icon ${handsFree ? "is-active" : ""}`}
                onClick={() => {
                  const next = !handsFree;
                  setHandsFree(next);
                  if (!next) {
                    voice.cancel();
                    speech.stop();
                  }
                }}
                title="Toggle hands-free voice mode"
                aria-label={handsFree ? "Disable hands-free voice" : "Enable hands-free voice"}
              >
                <Headphones size={15} />
              </button>
              <button
                type="button"
                className="icon-btn tutor-bar-icon"
                onClick={newChat}
                title="New chat"
                aria-label="Start new chat"
              >
                <Plus size={16} />
              </button>
            </div>
          </div>

          <div className="tutor-chat-inner">
          {error && <Banner kind="error">{error}</Banner>}
          {voice.error && <Banner kind="warn">{voice.error}</Banner>}
          {speech.noVoiceWarning && <Banner kind="info">{speech.noVoiceWarning}</Banner>}

          <div ref={scroller} className="tutor-messages">
            {messages.length === 0 ? (
              <div className="tutor-empty">
                <div className="tutor-empty-icon">
                  <Lightbulb size={22} />
                </div>
                <h2>What would you like to understand?</h2>
                <p className="muted">
                  Ask in your own words — tuned to your year, subjects, and weak topics.
                </p>
                <div className="tutor-starters">
                  {STARTERS.map((s) => (
                    <button key={s} className="tutor-starter-chip" onClick={() => ask(s)} disabled={!online}>{s}</button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="stack tutor-msg-list" style={{ gap: 14 }}>
                <AnimatePresence initial={false}>
                  {messages.map((msg, i) => {
                    const isLastAssistant = msg.role === "assistant" && i === messages.length - 1;
                    const isOfftopic = msg.source === "offtopic";
                    return (
                      <m.div
                        key={i}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.25 }}
                        className={`row tutor-msg ${msg.role === "user" ? "is-user" : "is-assistant"}`}
                        style={{
                          alignItems: "flex-start", gap: 10, maxWidth: "min(820px, 100%)",
                          flexDirection: msg.role === "user" ? "row-reverse" : "row",
                          marginLeft: msg.role === "user" ? "auto" : 0,
                        }}
                      >
                        <span style={{
                          width: 28, height: 28, borderRadius: 9, flex: "none",
                          display: "grid", placeItems: "center", fontSize: 10.5, fontWeight: 700,
                          background: msg.role === "user" ? "var(--brand)" : isOfftopic ? "var(--muted)" : "var(--navy)",
                          color: "#fff",
                        }}>
                          {msg.role === "user" ? (user?.name?.[0] || "S").toUpperCase() : "AI"}
                        </span>

                        <div
                          className="tutor-bubble"
                          style={{
                            padding: "12px 14px", borderRadius: 12,
                            background: msg.role === "user" ? "var(--brand)" : "var(--surface-2)",
                            color: msg.role === "user" ? "#fff" : "var(--text)",
                            border: msg.role === "user" ? "none" : `1px solid ${isOfftopic ? "var(--border)" : "var(--line)"}`,
                            borderTopRightRadius: msg.role === "user" ? 4 : 12,
                            borderTopLeftRadius: msg.role === "user" ? 12 : 4,
                            minWidth: 0,
                            maxWidth: "100%",
                          }}
                        >
                          {msg.role === "user" ? (
                            <span style={{ fontSize: 13.5 }}>{msg.content}</span>
                          ) : msg.streaming && !msg.content ? (
                            <Typing />
                          ) : (
                            <>
                              <Markdown>{msg.content}</Markdown>
                              {!isOfftopic && <ResourceList resources={msg.resources} />}
                              {!msg.streaming && msg.content && (
                                <div className="row wrap tutor-msg-actions" style={{ gap: 8, marginTop: 10, paddingTop: 8, borderTop: "1px solid var(--border)", justifyContent: "space-between", alignItems: "center" }}>
                                  <span className="muted tutor-msg-model" style={{ fontSize: 11 }}>
                                    {msg.model ? `answered by ${msg.model}` : ""}
                                  </span>
                                  <div className="row tutor-msg-btns" style={{ gap: 4 }}>
                                    {speech.supported && (
                                      <button
                                        type="button"
                                        className="icon-btn"
                                        style={{ width: 26, height: 26 }}
                                        onClick={() => (speech.speaking ? speech.stop() : speech.speak(msg.content))}
                                        title={speech.speaking ? "Stop reading" : "Read aloud"}
                                        aria-label={speech.speaking ? "Stop reading" : "Read aloud"}
                                      >
                                        {speech.speaking ? <VolumeX size={12} /> : <Volume2 size={12} />}
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      className="icon-btn"
                                      style={{ width: 26, height: 26 }}
                                      onClick={() => copyMessage(msg.content, i)}
                                      title="Copy answer"
                                      aria-label="Copy answer"
                                    >
                                      {copiedIdx === i ? <Check size={12} /> : <Copy size={12} />}
                                    </button>
                                    {msg.id && [["up", ThumbsUp, "Good answer"], ["down", ThumbsDown, "Bad answer"]].map(([value, Icon, label]) => (
                                      <button key={value} type="button" className="icon-btn"
                                        style={{ width: 26, height: 26, color: msg.feedback === value ? "var(--brand)" : undefined }}
                                        onClick={() => rate(msg, value)} aria-pressed={msg.feedback === value}
                                        aria-label={label} title={label}>
                                        <Icon size={12} fill={msg.feedback === value ? "currentColor" : "none"} />
                                      </button>
                                    ))}
                                    {msg.content && (
                                      <AskGroupButton
                                        title={`Tutor answer: ${msg.content.slice(0, 90)}`}
                                        body={msg.content.slice(0, 1800)}
                                        kind="resource"
                                        label="Group"
                                      />
                                    )}
                                    {isLastAssistant && (
                                      <button
                                        type="button"
                                        className="icon-btn"
                                        style={{ width: 26, height: 26 }}
                                        onClick={regenerateLast}
                                        disabled={!online}
                                        title="Regenerate answer"
                                        aria-label="Regenerate answer"
                                      >
                                        <RotateCcw size={12} />
                                      </button>
                                    )}
                                  </div>
                                </div>
                              )}
                            </>
                          )}
                        </div>
                      </m.div>
                    );
                  })}
                </AnimatePresence>
              </div>
            )}
          </div>

          <div className="tutor-composer">
            {/* Mobile compact context chip strip */}
            <div className="tutor-mobile-context">
              <button
                type="button"
                className="tutor-scope-chip"
                onClick={() => setMobileScopeOpen(true)}
              >
                <SlidersHorizontal size={12} />
                <span className="tutor-scope-chip-text">{scopeLabel}</span>
              </button>
              {filterTopic.trim() && (
                <button
                  type="button"
                  className="tutor-clear-chip"
                  aria-label="Clear topic filter"
                  onClick={() => {
                    setFilterTopic("");
                    setFilterTopicId("");
                  }}
                >
                  <X size={12} />
                </button>
              )}
              <ModelPicker feature="tutor" placement="up" />
              <div className="tutor-mobile-ctx-actions">
                <button
                  type="button"
                  className="icon-btn tutor-ctx-icon-btn"
                  onClick={() => setMobileChatsOpen(true)}
                  aria-label="Open previous chats"
                  title="Previous chats"
                >
                  <MessageSquare size={15} />
                </button>
                <button
                  type="button"
                  className="icon-btn tutor-ctx-icon-btn"
                  onClick={newChat}
                  aria-label="Start new chat"
                  title="New chat"
                >
                  <Plus size={16} />
                </button>
              </div>
            </div>

            {/* Desktop scope & model row */}
            <div className="tutor-scope-row tutor-desktop-scope">
              <ModelPicker feature="tutor" placement="up" />
              <div className="tutor-subject-wrap">
                <ThemedSelect
                  ariaLabel="Scope to subject"
                  value={filterSubject}
                  onChange={(val) => {
                    setFilterSubject(val);
                    setFilterTopicId("");
                  }}
                  options={subjectOptions}
                  placeholder="Any subject"
                  placement="up"
                  compact
                />
              </div>
              <TopicRecommenderCombobox
                id="tutor-topic-combobox"
                value={filterTopic}
                onSelectTopic={({ topic, topicId }) => {
                  setFilterTopic(topic);
                  setFilterTopicId(topicId || "");
                }}
                recommended={recommendedTopics}
                catalogTopics={catalogTopicsForSubject}
                loading={engineLoading || catalogLoading}
                error={engineError || catalogError}
                subjectLabel={filterSubject}
                placement="up"
              />
              <button
                type="button"
                className={`btn sm ${handsFree ? "primary" : "ghost"}`}
                onClick={() => {
                  const next = !handsFree;
                  setHandsFree(next);
                  if (!next) {
                    voice.cancel();
                    speech.stop();
                  }
                }}
                title="Toggle hands-free voice mode"
              >
                <Headphones size={13} /> {handsFree ? "Hands-free ON" : "Hands-free"}
              </button>
              {speech.supported && (
                <div style={{ width: 84, flex: "none" }}>
                  <ThemedSelect
                    ariaLabel="Speech speed"
                    value={String(speech.rate)}
                    onChange={(val) => speech.setRate(val)}
                    options={[
                      { value: "0.75", label: "0.75×" },
                      { value: "1", label: "1.0×" },
                      { value: "1.25", label: "1.25×" },
                      { value: "1.5", label: "1.5×" },
                    ]}
                    placement="up"
                    compact
                  />
                </div>
              )}
            </div>

            {voice.recording && (
              <div className="row" style={{ gap: 8, padding: "2px 0", fontSize: 12, color: "var(--brand)" }}>
                <span className="badge">Listening… {voice.elapsedSec}s</span>
                <div className="mastery-track" style={{ flex: 1, maxWidth: 160 }}>
                  <div className="mastery-fill" style={{ width: `${voice.level}%`, background: "var(--brand)" }} />
                </div>
                <button type="button" className="btn ghost sm" onClick={voice.cancel}>Cancel</button>
              </div>
            )}

            <form
              onSubmit={(e) => { e.preventDefault(); ask(input); }}
              className="tutor-input-row"
            >
              <button
                type="button"
                className={`tutor-circle-btn tutor-mobile-voice-btn ${handsFree ? "is-active" : ""}`}
                onClick={() => {
                  const next = !handsFree;
                  setHandsFree(next);
                  if (!next) {
                    voice.cancel();
                    speech.stop();
                  }
                }}
                title="Toggle hands-free voice mode"
                aria-label={handsFree ? "Disable hands-free voice" : "Enable hands-free voice"}
              >
                <Headphones size={16} />
              </button>
              <button
                type="button"
                className={`tutor-circle-btn ${voice.recording ? "is-danger" : ""}`}
                disabled={!online || busy || voice.transcribing}
                onClick={() => {
                  speech.stop(); // barge-in
                  if (voice.recording) voice.stop();
                  else voice.start();
                }}
                title={!online ? "Needs internet" : voice.recording ? "Stop recording" : "Voice input (Groq Whisper)"}
                aria-label={voice.recording ? "Stop recording" : "Start voice input"}
              >
                {voice.recording ? <MicOff size={17} /> : <Mic size={17} />}
              </button>
              <textarea
                ref={inputRef}
                className="tutor-textarea"
                rows={1}
                value={input}
                onChange={(e) => {
                  setInput(e.target.value);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    if (e.nativeEvent?.isComposing || e.nativeEvent?.keyCode === 229) return;
                    if (input.trim() && !busy && online) ask(input);
                  }
                }}
                placeholder={
                  voice.transcribing
                    ? "Transcribing voice…"
                    : online
                    ? "Ask your tutor…"
                    : "Needs internet"
                }
                aria-label="Your question"
                disabled={busy || !online}
              />
              {busy ? (
                <button className="tutor-circle-btn is-danger" type="button" onClick={stopStreaming} aria-label="Stop generating" title="Stop">
                  <Square size={15} />
                </button>
              ) : (
                <button className="tutor-circle-btn is-primary" type="submit" disabled={!input.trim() || !online} aria-label="Send" title={!online ? "Needs internet" : "Send"}>
                  <Send size={16} />
                </button>
              )}
            </form>
          </div>
          </div>
        </Card>
      </div>

      {/* Mobile Tutor Scope Bottom Sheet */}
      <AnimatePresence>
        {mobileScopeOpen && (
          <>
            <m.div
              className="tutor-chats-scrim"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileScopeOpen(false)}
            />
            <m.div
              className="tutor-chats-sheet"
              role="dialog"
              aria-modal="true"
              aria-label="Tutor scope and settings"
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", stiffness: 360, damping: 34 }}
            >
              <div className="row" style={{ justifyContent: "space-between", marginBottom: 14 }}>
                <strong style={{ fontSize: 15 }}>Tutor Scope &amp; Voice</strong>
                <button type="button" className="btn ghost sm" onClick={() => setMobileScopeOpen(false)}>Done</button>
              </div>
              <div className="stack" style={{ gap: 14 }}>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label>Subject</label>
                  <ThemedSelect
                    ariaLabel="Scope to subject"
                    value={filterSubject}
                    onChange={(val) => {
                      setFilterSubject(val);
                      setFilterTopicId("");
                    }}
                    options={subjectOptions}
                    placeholder="Any subject"
                    placement="down"
                  />
                </div>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label htmlFor="tutor-mobile-topic">Topic</label>
                  <TopicRecommenderCombobox
                    id="tutor-mobile-topic"
                    value={filterTopic}
                    onSelectTopic={({ topic, topicId }) => {
                      setFilterTopic(topic);
                      setFilterTopicId(topicId || "");
                    }}
                    recommended={recommendedTopics}
                    catalogTopics={catalogTopicsForSubject}
                    loading={engineLoading || catalogLoading}
                    error={engineError || catalogError}
                    subjectLabel={filterSubject}
                    placement="down"
                  />
                </div>
                {speech.supported && (
                  <div className="field" style={{ marginBottom: 0 }}>
                    <label>Speech speed</label>
                    <ThemedSelect
                      ariaLabel="Speech speed"
                      value={String(speech.rate)}
                      onChange={(val) => speech.setRate(val)}
                      options={[
                        { value: "0.75", label: "0.75×" },
                        { value: "1", label: "1.0×" },
                        { value: "1.25", label: "1.25×" },
                        { value: "1.5", label: "1.5×" },
                      ]}
                      placement="down"
                    />
                  </div>
                )}
              </div>
            </m.div>
          </>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {mobileChatsOpen && (
          <>
            <m.div
              className="tutor-chats-scrim"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileChatsOpen(false)}
            />
            <m.div
              className="tutor-chats-sheet"
              role="dialog"
              aria-modal="true"
              aria-label="Previous chats"
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", stiffness: 360, damping: 34 }}
            >
              <div className="row" style={{ justifyContent: "space-between", marginBottom: 12 }}>
                <strong style={{ fontSize: 15 }}>Previous chats</strong>
                <button type="button" className="btn ghost sm" onClick={() => setMobileChatsOpen(false)}>Close</button>
              </div>
              <button
                type="button"
                className="btn full"
                style={{ marginBottom: 12 }}
                onClick={() => {
                  newChat();
                  setMobileChatsOpen(false);
                }}
              >
                <Plus size={15} /> New chat
              </button>
              <div className="stack" style={{ gap: 6, overflowY: "auto", maxHeight: "50dvh" }}>
                {sessions.length === 0 ? (
                  <p className="muted" style={{ fontSize: 13, margin: 0 }}>No saved conversations yet.</p>
                ) : (
                  sessions.map((s) => (
                    <button
                      key={s.sessionId}
                      type="button"
                      onClick={() => {
                        openSession(s.sessionId);
                        setMobileChatsOpen(false);
                      }}
                      className="row"
                      style={{
                        padding: "10px 12px", borderRadius: 10, textAlign: "left", width: "100%",
                        background: s.sessionId === sessionId ? "var(--brand-soft)" : "var(--surface-2)",
                        border: "1px solid var(--line)",
                        color: s.sessionId === sessionId ? "var(--brand)" : "var(--text)",
                      }}
                    >
                      <MessageSquare size={14} style={{ flex: "none" }} />
                      <span style={{ flex: 1, minWidth: 0 }}>
                        <span style={{ display: "block", fontSize: 13, fontWeight: 500, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                          {s.title}
                        </span>
                        <small className="muted" style={{ fontSize: 11 }}>{timeAgo(s.updatedAt)}</small>
                      </span>
                      {pinButton(s, 14)}
                      <span
                        role="button"
                        tabIndex={0}
                        onClick={(e) => askDeleteSession(s.sessionId, e)}
                        onKeyDown={(e) => e.key === "Enter" && askDeleteSession(s.sessionId, e)}
                        style={{ color: "var(--muted)", display: "grid", placeItems: "center", padding: 4 }}
                        title="Delete chat"
                      >
                        <Trash2 size={14} />
                      </span>
                    </button>
                  ))
                )}
              </div>
            </m.div>
          </>
        )}
      </AnimatePresence>

      <dialog ref={deleteDialogRef} className="cmd-dialog" aria-labelledby="del-chat-title" onClose={() => { if (deleteDialogRef.current) deleteDialogRef.current.returnValue = ""; }}>
        <div style={{ padding: 20 }}>
          <h1 id="del-chat-title" style={{ fontSize: 17, margin: "0 0 8px" }}>Delete this conversation?</h1>
          <p className="muted" style={{ fontSize: 13, margin: "0 0 18px" }}>
            This will permanently remove all messages in this chat session.
          </p>
          <div className="row" style={{ justifyContent: "flex-end", gap: 8 }}>
            <button type="button" className="btn ghost sm" autoFocus onClick={() => deleteDialogRef.current?.close()}>Cancel</button>
            <button type="button" className="btn danger sm" onClick={confirmDeleteSession}>Delete</button>
          </div>
        </div>
      </dialog>
    </Page>
  );
}
