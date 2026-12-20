import { useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Send, Square, RotateCcw, Copy, Check, Lightbulb, Plus, Trash2, MessageSquare,
  Mic, MicOff, Volume2, VolumeX, Headphones,
} from "lucide-react";
import { api, apiUrl, errMsg } from "../api";
import { useAuth } from "../context/AuthContext";
import { useModels } from "../context/ModelsContext";
import { useOnlineStatus } from "../hooks/useOnlineStatus";
import { useCatalog } from "../hooks/useCatalog";
import { useVoiceInput } from "../hooks/useVoiceInput";
import { useSpeech } from "../hooks/useSpeech";
import { ModelPicker } from "../components/ModelPicker";
import { ThemedSelect, TopicRecommenderCombobox } from "../components/SearchableSelect";
import { Page, Card, Banner, Markdown, Typing, Empty, timeAgo, ResourceList } from "../components/ui";

const STARTERS = [
  "Explain recursion with a simple example",
  "Difference between a stack and a queue",
  "Why do we need Big-O notation?",
  "When should I use a LEFT JOIN instead of INNER JOIN?",
];

export default function Tutor() {
  const { user } = useAuth();
  const { getSelection } = useModels();
  const online = useOnlineStatus();
  const [messages, setMessages] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [sessionId, setSessionId] = useState(null);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [filterSubject, setFilterSubject] = useState("");
  const [filterTopic, setFilterTopic] = useState("");
  const [filterTopicId, setFilterTopicId] = useState("");
  const [engineSummary, setEngineSummary] = useState(null);
  const [engineLoading, setEngineLoading] = useState(false);
  const [engineError, setEngineError] = useState("");
  const { catalog, loading: catalogLoading, error: catalogError } = useCatalog();
  const [copiedIdx, setCopiedIdx] = useState(-1);
  const [handsFree, setHandsFree] = useState(false);

  const scroller = useRef(null);
  const inputRef = useRef(null);
  const abortRef = useRef(null);
  const lastSpokenIdxRef = useRef(-1);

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
      setMessages(data.messages.map((m) => ({ role: m.role, content: m.content, resources: m.resources })));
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

  return (
    <Page>
      <div className="grid split-narrow">
        {/* ------------------------------------------------- history */}
        <Card>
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
        <Card style={{ display: "flex", flexDirection: "column", height: "calc(100dvh - 136px)", minHeight: 460 }}>
          {error && <Banner kind="error">{error}</Banner>}
          {voice.error && <Banner kind="warn">{voice.error}</Banner>}
          {speech.noVoiceWarning && <Banner kind="info">{speech.noVoiceWarning}</Banner>}

          <div ref={scroller} style={{ flex: 1, overflowY: "auto", padding: "2px 2px 12px" }}>
            {messages.length === 0 ? (
              <div style={{ display: "grid", placeItems: "center", height: "100%" }}>
                <Empty icon={Lightbulb} title="What would you like to understand?">
                  Ask in your own words. Explanations are tuned to your year, your subjects
                  and the topics you&apos;ve been scoring badly on.
                </Empty>
                <div className="row wrap" style={{ gap: 8, justifyContent: "center", maxWidth: 560, marginTop: -18 }}>
                  {STARTERS.map((s) => (
                    <button key={s} className="chip" onClick={() => ask(s)} disabled={!online}>{s}</button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="stack" style={{ gap: 14 }}>
                <AnimatePresence initial={false}>
                  {messages.map((m, i) => {
                    const isLastAssistant = m.role === "assistant" && i === messages.length - 1;
                    const isOfftopic = m.source === "offtopic";
                    return (
                      <motion.div
                        key={i}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.25 }}
                        className="row"
                        style={{
                          alignItems: "flex-start", gap: 10, maxWidth: 820,
                          flexDirection: m.role === "user" ? "row-reverse" : "row",
                          marginLeft: m.role === "user" ? "auto" : 0,
                        }}
                      >
                        <span style={{
                          width: 28, height: 28, borderRadius: 9, flex: "none",
                          display: "grid", placeItems: "center", fontSize: 10.5, fontWeight: 700,
                          background: m.role === "user" ? "var(--brand)" : isOfftopic ? "var(--muted)" : "var(--navy)",
                          color: "#fff",
                        }}>
                          {m.role === "user" ? (user?.name?.[0] || "S").toUpperCase() : "AI"}
                        </span>

                        <div style={{
                          padding: "12px 14px", borderRadius: 12,
                          background: m.role === "user" ? "var(--brand)" : "var(--surface-2)",
                          color: m.role === "user" ? "#fff" : "var(--text)",
                          border: m.role === "user" ? "none" : `1px solid ${isOfftopic ? "var(--border)" : "var(--line)"}`,
                          borderTopRightRadius: m.role === "user" ? 4 : 12,
                          borderTopLeftRadius: m.role === "user" ? 12 : 4,
                          minWidth: 0,
                        }}>
                          {m.role === "user" ? (
                            <span style={{ fontSize: 13.5 }}>{m.content}</span>
                          ) : m.streaming && !m.content ? (
                            <Typing />
                          ) : (
                            <>
                              <Markdown>{m.content}</Markdown>
                              {!isOfftopic && <ResourceList resources={m.resources} />}
                              {!m.streaming && m.content && (
                                <div className="row wrap" style={{ gap: 8, marginTop: 10, paddingTop: 8, borderTop: "1px solid var(--border)", justifyContent: "space-between", alignItems: "center" }}>
                                  <span className="muted" style={{ fontSize: 11 }}>
                                    {m.model ? `answered by ${m.model}` : ""}
                                  </span>
                                  <div className="row" style={{ gap: 4 }}>
                                    {speech.supported && (
                                      <button
                                        type="button"
                                        className="icon-btn"
                                        style={{ width: 26, height: 26 }}
                                        onClick={() => (speech.speaking ? speech.stop() : speech.speak(m.content))}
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
                                      onClick={() => copyMessage(m.content, i)}
                                      title="Copy answer"
                                      aria-label="Copy answer"
                                    >
                                      {copiedIdx === i ? <Check size={12} /> : <Copy size={12} />}
                                    </button>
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
                      </motion.div>
                    );
                  })}
                </AnimatePresence>
              </div>
            )}
          </div>

          <div className="row wrap" style={{ gap: 8, paddingTop: 10, marginTop: 4, alignItems: "center" }}>
            <ModelPicker feature="tutor" />
            <div style={{ minWidth: 145, maxWidth: 185, flex: "0 1 165px" }}>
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
              <div style={{ width: 88, flex: "none" }}>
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
            <div className="row" style={{ gap: 8, padding: "6px 0", fontSize: 12, color: "var(--brand)" }}>
              <span className="badge">Listening… {voice.elapsedSec}s</span>
              <div className="mastery-track" style={{ flex: 1, maxWidth: 160 }}>
                <div className="mastery-fill" style={{ width: `${voice.level}%`, background: "var(--brand)" }} />
              </div>
              <button type="button" className="btn ghost sm" onClick={voice.cancel}>Cancel</button>
            </div>
          )}

          <form
            onSubmit={(e) => { e.preventDefault(); ask(input); }}
            className="row"
            style={{ gap: 9, paddingTop: 10, borderTop: "1px solid var(--line)" }}
          >
            <button
              type="button"
              className={`btn ${voice.recording ? "danger" : "ghost"}`}
              disabled={!online || busy || voice.transcribing}
              onClick={() => {
                speech.stop(); // barge-in
                if (voice.recording) voice.stop();
                else voice.start();
              }}
              title={!online ? "Needs internet" : voice.recording ? "Stop recording" : "Voice input (Groq Whisper)"}
              aria-label={voice.recording ? "Stop recording" : "Start voice input"}
            >
              {voice.recording ? <MicOff size={16} /> : <Mic size={16} />}
            </button>
            <textarea
              ref={inputRef}
              className="input"
              rows={1}
              style={{ resize: "none", minHeight: 42, maxHeight: 140, lineHeight: 1.45, paddingTop: 9, paddingBottom: 9 }}
              value={input}
              onChange={(e) => {
                setInput(e.target.value);
                e.target.style.height = "auto";
                e.target.style.height = `${Math.min(140, e.target.scrollHeight)}px`;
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
                  ? "Type or speak your question… (Shift+Enter for new line)"
                  : "Needs internet to ask the tutor"
              }
              aria-label="Your question"
              disabled={busy || !online}
            />
            {busy ? (
              <button className="btn danger" type="button" onClick={stopStreaming} aria-label="Stop generating" title="Stop">
                <Square size={15} />
              </button>
            ) : (
              <button className="btn" type="submit" disabled={!input.trim() || !online} aria-label="Send" title={!online ? "Needs internet" : "Send"}>
                <Send size={16} />
              </button>
            )}
          </form>
        </Card>
      </div>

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
