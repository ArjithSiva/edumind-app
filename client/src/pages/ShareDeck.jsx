import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Layers, Download, ArrowLeft } from "lucide-react";
import { api, errMsg } from "../api";
import { useAuth } from "../context/AuthContext";
import { Banner, Card, Skeleton } from "../components/ui";

export default function ShareDeck() {
  const { slug } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [deck, setDeck] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [cloning, setCloning] = useState(false);
  const [cloneMsg, setCloneMsg] = useState("");

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const { data } = await api.get(`/api/share/deck/${encodeURIComponent(slug)}`);
        if (active) setDeck(data);
      } catch (e) {
        if (active) setError(errMsg(e, "Shared flashcard deck not found."));
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [slug]);

  const handleClone = async () => {
    if (!user) {
      navigate("/login", { state: { from: `/share/deck/${slug}` } });
      return;
    }
    setCloning(true);
    setError("");
    setCloneMsg("");
    try {
      const { data } = await api.post(`/api/share/deck/${encodeURIComponent(slug)}/clone`);
      setCloneMsg(data.cloned > 0 ? `Added ${data.cloned} card(s) to your Library.` : "All cards from this deck are already in your Library.");
    } catch (e) {
      setError(errMsg(e, "Could not clone this deck."));
    } finally {
      setCloning(false);
    }
  };

  if (loading) return <div style={{ maxWidth: 680, margin: "40px auto", padding: "0 16px" }}><Skeleton rows={5} /></div>;

  return (
    <div style={{ maxWidth: 680, margin: "32px auto", padding: "0 16px", display: "grid", gap: 16 }}>
      <Link to={user ? "/library?tab=flashcards" : "/"} className="link-btn" style={{ width: "fit-content" }}>
        <ArrowLeft size={14} /> {user ? "Back to Flashcards" : "EduMind AI"}
      </Link>

      {error && <Banner kind="error">{error}</Banner>}
      {cloneMsg && <Banner kind="success">{cloneMsg}</Banner>}

      {deck && (
        <Card>
          <div className="row wrap" style={{ justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
            <div>
              <h1 style={{ margin: 0, fontSize: 22, display: "flex", alignItems: "center", gap: 8 }}>
                <Layers size={20} /> {deck.title}
              </h1>
              <p className="muted" style={{ margin: "6px 0 0", fontSize: 13 }}>
                Shared by {deck.ownerName} · {deck.cardCount} cards · {deck.topicId}
              </p>
            </div>
            <button
              type="button"
              className="btn primary sm"
              disabled={cloning || Boolean(user?.isDemo)}
              onClick={handleClone}
              title={user?.isDemo ? "Create your own account to clone decks" : "Clone to my Library"}
            >
              <Download size={14} /> {cloning ? "Cloning…" : user ? "Clone to my Library" : "Sign in to clone"}
            </button>
          </div>

          <div className="stack" style={{ gap: 10, marginTop: 18 }}>
            {(deck.cards || []).map((c, idx) => (
              <div
                key={idx}
                style={{
                  padding: "12px 14px",
                  borderRadius: 10,
                  border: "1px solid var(--border)",
                  background: "var(--surface-2)",
                  display: "grid",
                  gap: 6,
                }}
              >
                <div style={{ fontWeight: 600, fontSize: 14 }}>{c.front}</div>
                <div className="muted" style={{ fontSize: 13 }}>{c.back}</div>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
