import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { Flame, Award } from "lucide-react";
import { api, errMsg } from "../api";
import { Banner, Skeleton } from "../components/ui";

export default function ShareCard() {
  const { slug } = useParams();
  const [card, setCard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      try {
        const { data } = await api.get(`/api/share/public/${encodeURIComponent(slug)}`);
        setCard(data);
      } catch (e) {
        setError(errMsg(e));
      } finally {
        setLoading(false);
      }
    })();
  }, [slug]);

  if (loading) return <div style={{ maxWidth: 460, margin: "48px auto", padding: 16 }}><Skeleton rows={3} /></div>;
  if (error) return <div style={{ maxWidth: 460, margin: "48px auto", padding: 16 }}><Banner kind="error">{error}</Banner></div>;
  if (!card) return null;

  const initials = (card.name || "S").split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase();

  return (
    <div style={{ maxWidth: 440, margin: "48px auto", padding: 16 }}>
      <div className="card" style={{ textAlign: "center", padding: 28 }}>
        <div
          className="avatar"
          style={{ width: 64, height: 64, fontSize: 22, margin: "0 auto 12px", background: card.avatarColor || "#2f5bea" }}
        >
          {initials}
        </div>
        <h1 style={{ margin: "0 0 4px", fontSize: 22 }}>{card.name}</h1>
        <p className="muted" style={{ margin: "0 0 20px", fontSize: 13 }}>EduMind AI Learner</p>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          <div className="card pad" style={{ background: "var(--bg-subtle)" }}>
            <Flame size={18} style={{ color: "#f97316" }} />
            <div style={{ fontSize: 22, fontWeight: 800 }}>{card.streak}d</div>
            <small className="muted">Current Streak (Best {card.longestStreak}d)</small>
          </div>
          <div className="card pad" style={{ background: "var(--bg-subtle)" }}>
            <Award size={18} style={{ color: "var(--brand)" }} />
            <div style={{ fontSize: 22, fontWeight: 800 }}>Lvl {card.level}</div>
            <small className="muted">Learning Level</small>
          </div>
        </div>

        <div style={{ marginTop: 20 }}>
          <Link to="/login" className="btn ghost sm">Explore EduMind AI</Link>
        </div>
      </div>
    </div>
  );
}
