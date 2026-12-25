import { useEffect, useState } from "react";
import { Layers, Plus, RotateCw, Trash2, CheckCircle2, Sparkles, Share2 } from "lucide-react";
import { api, errMsg } from "../api";
import { useAuth } from "../context/AuthContext";
import { Banner, Empty, Page, Skeleton } from "../components/ui";
import { ReadAloudButton } from "../components/ReadAloudButton";
import { TextField } from "../components/TextField";
import {
  saveOfflineSnapshot,
  loadOfflineSnapshot,
  queueOfflineReview,
  syncOfflineReviews,
} from "../lib/offlineStore";

const RATINGS = [
  { label: "Again", quality: 1, tone: "danger" },
  { label: "Hard", quality: 3, tone: "ghost" },
  { label: "Good", quality: 4, tone: "primary" },
  { label: "Easy", quality: 5, tone: "ghost" },
];

const FALLBACK_SUGGESTIONS = [
  { topic: "SQL Joins", reason: "Popular starter", source: "fallback" },
  { topic: "Binary Search Trees", reason: "Popular starter", source: "fallback" },
  { topic: "Big-O & Recursion", reason: "Popular starter", source: "fallback" },
  { topic: "HTTP & REST", reason: "Popular starter", source: "fallback" },
  { topic: "Operating System Threads", reason: "Popular starter", source: "fallback" },
  { topic: "Normalization (3NF)", reason: "Popular starter", source: "fallback" },
];

function truncateChipLabel(text, max = 38) {
  const s = String(text || "").trim();
  return s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s;
}

export default function Flashcards() {
  const { user } = useAuth();
  const isDemo = Boolean(user?.isDemo);
  const [due, setDue] = useState([]);
  const [all, setAll] = useState([]);
  const [nextCursor, setNextCursor] = useState(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [flipped, setFlipped] = useState(false);
  const [front, setFront] = useState("");
  const [back, setBack] = useState("");
  const [topicId, setTopicId] = useState("general");
  const [saving, setSaving] = useState(false);
  const [aiTopic, setAiTopic] = useState("");
  const [aiBusy, setAiBusy] = useState(false);
  const [aiPreview, setAiPreview] = useState(null); // { topicId, cards }
  const [suggestions, setSuggestions] = useState(FALLBACK_SUGGESTIONS);
  const [suggesting, setSuggesting] = useState(false);
  const [suggestReason, setSuggestReason] = useState("");
  const [shareBusy, setShareBusy] = useState(false);

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const [dueRes, allRes] = await Promise.all([
        api.get("/api/flashcards/due"),
        api.get("/api/flashcards?limit=40"),
      ]);
      setDue(dueRes.data.cards || []);
      setAll(allRes.data.items || []);
      setNextCursor(allRes.data.nextCursor || null);
      setFlipped(false);
      void saveOfflineSnapshot("flashcards", {
        due: dueRes.data.cards || [],
        all: allRes.data.items || [],
      });
    } catch (e) {
      const cached = await loadOfflineSnapshot("flashcards");
      if (cached) {
        setDue(cached.due || []);
        setAll(cached.all || []);
        setNotice("Offline mode — showing your cached flashcards.");
      } else {
        setError(errMsg(e));
      }
    } finally {
      setLoading(false);
    }
  };

  const loadMore = async () => {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    setError("");
    try {
      const { data } = await api.get(`/api/flashcards?limit=40&cursor=${encodeURIComponent(nextCursor)}`);
      const incoming = data.items || [];
      setAll((prev) => {
        const seen = new Set(prev.map((c) => c._id));
        return [...prev, ...incoming.filter((c) => !seen.has(c._id))];
      });
      setNextCursor(data.nextCursor || null);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setLoadingMore(false);
    }
  };

  useEffect(() => {
    load();
    api.get("/api/flashcards/suggestions")
      .then(({ data }) => {
        if (Array.isArray(data?.suggestions) && data.suggestions.length > 0) {
          setSuggestions(data.suggestions);
        }
      })
      .catch(() => {});
    const onOnline = async () => {
      const synced = await syncOfflineReviews(api);
      if (synced > 0) {
        setNotice(`Synced ${synced} offline flashcard review(s).`);
        load();
      }
    };
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, []);

  const current = due[0];

  const handleReview = async (quality) => {
    if (!current) return;
    if (!navigator.onLine) {
      await queueOfflineReview({ cardId: current._id, quality });
      setDue((prev) => prev.slice(1));
      setFlipped(false);
      setNotice("Saved review offline — it will sync when you reconnect.");
      return;
    }
    try {
      await api.post(`/api/flashcards/${current._id}/review`, { quality });
      setDue((prev) => prev.slice(1));
      setFlipped(false);
      load();
    } catch (e) {
      setError(errMsg(e));
    }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!front.trim() || !back.trim()) return;
    setSaving(true);
    setError("");
    try {
      await api.post("/api/flashcards", { front: front.trim(), back: back.trim(), topicId: topicId.trim() || "general" });
      setFront("");
      setBack("");
      await load();
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    try {
      await api.delete(`/api/flashcards/${id}`);
      await load();
    } catch (e) {
      setError(errMsg(e));
    }
  };

  const generateForTopic = async (topicValue) => {
    const clean = String(topicValue || "").trim();
    if (clean.length < 2 || aiBusy) return;
    setAiBusy(true);
    setError("");
    setNotice("");
    try {
      const { data } = await api.post("/api/flashcards/generate", { topic: clean, count: 6 });
      setAiPreview({ topicId: data.topicId || "general", cards: data.cards || [] });
    } catch (err) {
      setError(errMsg(err, "Could not generate flashcards."));
    } finally {
      setAiBusy(false);
    }
  };

  const handleGenerateAi = async (e) => {
    e.preventDefault();
    await generateForTopic(aiTopic);
  };

  const handleSuggestTopic = async () => {
    if (suggesting || aiBusy) return;
    setSuggesting(true);
    setSuggestReason("");
    setError("");
    try {
      const { data } = await api.get("/api/flashcards/suggestions?ai=1");
      if (Array.isArray(data?.suggestions) && data.suggestions.length > 0) {
        setSuggestions(data.suggestions);
      }
      if (data?.pick?.topic) {
        setAiTopic(data.pick.topic);
        setSuggestReason(data.pick.reason || "Recommended based on your study history.");
      }
    } catch (err) {
      setError(errMsg(err, "Could not suggest a flashcard topic."));
    } finally {
      setSuggesting(false);
    }
  };

  const handleSaveAiPreview = async () => {
    if (!aiPreview?.cards?.length || saving || isDemo) return;
    setSaving(true);
    setError("");
    try {
      const { data } = await api.post("/api/flashcards/bulk", {
        topicId: aiPreview.topicId,
        cards: aiPreview.cards,
      });
      setNotice(`Saved ${data.saved} AI-generated flashcards to your deck.`);
      setAiPreview(null);
      setAiTopic("");
      await load();
    } catch (err) {
      setError(errMsg(err, "Could not save generated cards."));
    } finally {
      setSaving(false);
    }
  };

  const handleShareDeck = async () => {
    if (!all.length || shareBusy || isDemo) return;
    setShareBusy(true);
    setError("");
    setNotice("");
    try {
      const { data } = await api.post("/api/share/deck", { title: "My EduMind Flashcard Deck" });
      const url = `${window.location.origin}/share/deck/${data.slug}`;
      await navigator.clipboard?.writeText(url).catch(() => {});
      setNotice(`Shareable deck link ready: ${url}`);
    } catch (err) {
      setError(errMsg(err, "Could not create shareable deck link."));
    } finally {
      setShareBusy(false);
    }
  };

  if (loading) return <Page><Skeleton rows={5} /></Page>;

  return (
    <Page>
    <div className="stack">
      {error && <Banner kind="error">{error}</Banner>}
      {notice && <Banner kind="success">{notice}</Banner>}

      <section className="card pad">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <h2 style={{ margin: 0, display: "flex", alignItems: "center", gap: 8, fontSize: 18 }}>
            <Layers size={18} /> Due for Review ({due.length})
          </h2>
          {current && <ReadAloudButton text={flipped ? current.back : current.front} />}
        </div>

        {!current ? (
          <div style={{ padding: "20px 0", display: "flex", alignItems: "center", gap: 10 }}>
            <CheckCircle2 size={20} style={{ color: "var(--green, #16a34a)" }} />
            <span>All caught up! No flashcards due right now.</span>
          </div>
        ) : (
          <div style={{ marginTop: 14, display: "grid", gap: 12 }}>
            <div
              className="card"
              style={{
                background: "var(--bg-subtle)",
                minHeight: 140,
                display: "grid",
                placeItems: "center",
                textAlign: "center",
                padding: 20,
              }}
            >
              <div>
                <div className="muted" style={{ fontSize: 11, textTransform: "uppercase", marginBottom: 6 }}>
                  {flipped ? "Answer" : "Prompt"} · {current.topicId || "general"}
                </div>
                <div style={{ fontSize: 17, fontWeight: 600 }}>
                  {flipped ? current.back : current.front}
                </div>
              </div>
            </div>

            {!flipped ? (
              <button type="button" className="btn primary" onClick={() => setFlipped(true)}>
                <RotateCw size={14} /> Show Answer
              </button>
            ) : (
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {RATINGS.map((r) => (
                  <button key={r.label} type="button" className={`btn ${r.tone}`} onClick={() => handleReview(r.quality)}>
                    {r.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      <section className="card pad">
        <h3 style={{ margin: "0 0 12px", display: "flex", alignItems: "center", gap: 8, fontSize: 16 }}>
          <Plus size={16} /> Add Flashcard
        </h3>
        <form onSubmit={handleCreate} className="fc-form">
          <TextField
            className="input"
            placeholder="Front (question or term)"
            value={front}
            onChange={(e) => setFront(e.target.value)}
            required
          />
          <textarea
            className="input fc-textarea"
            rows={3}
            placeholder="Back (answer or explanation)"
            value={back}
            onChange={(e) => setBack(e.target.value)}
            required
          />
          <div className="fc-inline-row">
            <div className="fc-topic-field">
              <TextField
                className="input"
                placeholder="Topic tag (e.g. recursion)"
                aria-label="Topic tag"
                value={topicId}
                onChange={(e) => setTopicId(e.target.value)}
              />
            </div>
            <button type="submit" className="btn primary" disabled={saving || isDemo}>
              {saving ? "Saving…" : "Create Card"}
            </button>
          </div>
          {isDemo && (
            <p className="muted" style={{ fontSize: 12, margin: 0 }}>
              Demo mode is read-only for saved decks. Create your own account to save new flashcards.
            </p>
          )}
        </form>
      </section>

      <section className="card pad">
        <div className="fc-suggest-head">
          <h3 style={{ margin: 0, display: "flex", alignItems: "center", gap: 8, fontSize: 16 }}>
            <Sparkles size={16} /> Generate flashcards with AI
          </h3>
          <button type="button" className="link-btn" onClick={handleSuggestTopic} disabled={suggesting || aiBusy}>
            <Sparkles size={11} /> {suggesting ? "Thinking…" : "Suggest flashcards for me"}
          </button>
        </div>
        <form onSubmit={handleGenerateAi} className="fc-inline-row">
          <div className="fc-ai-topic-field">
            <TextField
              className="input"
              placeholder="Topic (e.g. SQL Joins, Binary Search Trees)"
              aria-label="AI flashcard topic"
              value={aiTopic}
              onChange={(e) => setAiTopic(e.target.value)}
              disabled={aiBusy}
            />
          </div>
          <button type="submit" className="btn primary" disabled={aiBusy || aiTopic.trim().length < 2}>
            {aiBusy ? "Generating…" : "Generate"}
          </button>
        </form>
        {suggestReason && (
          <span className="fc-suggest-hint">{suggestReason}</span>
        )}
        <div className="fc-chips" role="group" aria-label="Suggested AI flashcard topics">
          {suggestions.map((s) => (
            <button
              key={`${s.source}:${s.topic}`}
              type="button"
              className={`chip fc-chip${aiTopic.trim().toLowerCase() === s.topic.toLowerCase() ? " on" : ""}`}
              onClick={() => {
                setAiTopic(s.topic);
                setSuggestReason(s.reason || "");
                void generateForTopic(s.topic);
              }}
              disabled={aiBusy}
              title={s.reason ? `${s.topic} — ${s.reason}` : s.topic}
            >
              <span>{truncateChipLabel(s.topic)}</span>
              {s.reason && <span className="fc-chip-reason">· {s.reason}</span>}
            </button>
          ))}
        </div>
        {isDemo && (
          <p className="muted" style={{ fontSize: 12, margin: "8px 0 0" }}>
            Preview AI-generated flashcards here in demo mode. Create your own account to save them to a deck.
          </p>
        )}
        {aiPreview && (
          <div className="stack" style={{ gap: 8, marginTop: 12 }}>
            {aiPreview.cards.map((c, idx) => (
              <div key={idx} className="fc-preview-card">
                <div>
                  <div style={{ fontWeight: 600, fontSize: 13.5 }}>{c.front}</div>
                  <div className="muted" style={{ fontSize: 12.5 }}>{c.back}</div>
                </div>
                <button
                  type="button"
                  className="btn ghost sm"
                  aria-label="Remove card from preview"
                  onClick={() => setAiPreview((p) => ({ ...p, cards: p.cards.filter((_, i) => i !== idx) }))}
                >
                  <Trash2 size={13} />
                </button>
              </div>
            ))}
            <div className="row wrap" style={{ gap: 8, justifyContent: "flex-end", alignItems: "center" }}>
              {isDemo && (
                <small className="muted" style={{ marginRight: "auto", fontSize: 12 }}>
                  Demo preview only — saving requires your own account.
                </small>
              )}
              <button type="button" className="btn ghost sm" onClick={() => setAiPreview(null)}>Discard</button>
              <button
                type="button"
                className="btn primary sm"
                disabled={saving || isDemo || !aiPreview.cards.length}
                onClick={handleSaveAiPreview}
                title={isDemo ? "Create your own account to save flashcards" : undefined}
              >
                {saving ? "Saving…" : `Save ${aiPreview.cards.length} to deck`}
              </button>
            </div>
          </div>
        )}
      </section>

      <section className="card pad">
        <div className="row wrap" style={{ justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 12 }}>
          <h3 style={{ margin: 0, fontSize: 16 }}>Your Deck ({all.length})</h3>
          {all.length > 0 && !isDemo && (
            <button type="button" className="btn outline sm" disabled={shareBusy} onClick={handleShareDeck}>
              <Share2 size={13} /> {shareBusy ? "Creating link…" : "Share Deck"}
            </button>
          )}
        </div>
        {all.length === 0 ? (
          <Empty title="No flashcards yet" body="Add cards above or import them from Smart Notes." />
        ) : (
          <div style={{ display: "grid", gap: 8 }}>
            {all.map((c) => (
              <div key={c._id} className="fc-deck-item">
                <div>
                  <div style={{ fontWeight: 600, fontSize: 14 }}>{c.front}</div>
                  <div className="muted" style={{ fontSize: 12 }}>
                    {c.topicId} · interval {c.interval}d · due {new Date(c.dueAt).toLocaleDateString()}
                  </div>
                </div>
                <button type="button" className="btn ghost sm" onClick={() => handleDelete(c._id)} aria-label="Delete flashcard">
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
            {nextCursor && (
              <div style={{ display: "flex", justifyContent: "center", marginTop: 8 }}>
                <button type="button" className="btn ghost sm" onClick={loadMore} disabled={loadingMore}>
                  {loadingMore ? "Loading…" : "Load more"}
                </button>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
    </Page>
  );
}
