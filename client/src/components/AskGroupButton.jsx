import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Users, Send, X } from "lucide-react";
import { api, errMsg } from "../api";
import { useAuth } from "../context/AuthContext";
import { Banner } from "./ui";

export function AskGroupButton({ title, body, kind = "question", label = "Ask group", className = "btn ghost sm" }) {
  const { user } = useAuth();
  const isDemo = Boolean(user?.isDemo);
  const dialogRef = useRef(null);
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(false);
  const [postingId, setPostingId] = useState("");
  const [error, setError] = useState("");
  const [sentTo, setSentTo] = useState("");

  const openModal = async () => {
    setError("");
    setSentTo("");
    dialogRef.current?.showModal();
    setLoading(true);
    try {
      const { data } = await api.get("/api/groups");
      setGroups(data.groups || data.items || []);
    } catch (e) {
      setError(errMsg(e, "Could not load your study groups."));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return undefined;
    const onCancel = () => { setError(""); setSentTo(""); };
    dlg.addEventListener("close", onCancel);
    return () => dlg.removeEventListener("close", onCancel);
  }, []);

  const handlePost = async (group) => {
    if (!group?._id || postingId) return;
    setPostingId(group._id);
    setError("");
    try {
      await api.post(`/api/groups/${group._id}/posts`, {
        kind,
        title: String(title || "Study question").slice(0, 140),
        body: String(body || title || "Can someone help explain this?").slice(0, 2000),
      });
      setSentTo(group.name || "your group");
    } catch (e) {
      setError(errMsg(e, "Could not share to this group."));
    } finally {
      setPostingId("");
    }
  };

  if (isDemo) return null;

  return (
    <>
      <button type="button" className={className} onClick={openModal} title="Share to a study group">
        <Users size={13} /> {label}
      </button>
      <dialog
        ref={dialogRef}
        style={{
          border: "1px solid var(--line-strong)",
          borderRadius: 14,
          padding: 20,
          width: "min(420px, calc(100vw - 28px))",
          background: "var(--surface)",
          color: "var(--text)",
        }}
      >
        <div className="row" style={{ justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
          <h3 style={{ margin: 0, fontSize: 16 }}>Ask my study group</h3>
          <button type="button" className="icon-btn" aria-label="Close" onClick={() => dialogRef.current?.close()}>
            <X size={15} />
          </button>
        </div>
        {error && <Banner kind="error">{error}</Banner>}
        {sentTo ? (
          <div className="stack" style={{ gap: 10 }}>
            <Banner kind="success">Shared to {sentTo}.</Banner>
            <div className="row" style={{ justifyContent: "flex-end", gap: 8 }}>
              <Link to="/me?tab=groups" className="btn outline sm" onClick={() => dialogRef.current?.close()}>
                Open groups
              </Link>
              <button type="button" className="btn primary sm" onClick={() => dialogRef.current?.close()}>
                Done
              </button>
            </div>
          </div>
        ) : loading ? (
          <p className="muted" style={{ fontSize: 13 }}>Loading your groups…</p>
        ) : groups.length === 0 ? (
          <div className="stack" style={{ gap: 10 }}>
            <p className="muted" style={{ fontSize: 13, margin: 0 }}>
              You haven&apos;t joined a study group yet. Create or join one to share questions in one tap.
            </p>
            <Link to="/me?tab=groups" className="btn primary sm" onClick={() => dialogRef.current?.close()}>
              Go to Study Groups
            </Link>
          </div>
        ) : (
          <div className="stack" style={{ gap: 8 }}>
            <p className="muted" style={{ fontSize: 12.5, margin: 0, overflowWrap: "anywhere" }}>
              {String(title || "").slice(0, 120)}
            </p>
            {groups.map((g) => (
              <div
                key={g._id}
                className="row"
                style={{
                  justifyContent: "space-between",
                  padding: "10px 12px",
                  border: "1px solid var(--border)",
                  borderRadius: 10,
                  gap: 10,
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 600, fontSize: 13.5 }}>{g.name}</div>
                  {g.subjectId && <small className="muted">{g.subjectId}</small>}
                </div>
                <button
                  type="button"
                  className="btn primary sm"
                  disabled={Boolean(postingId)}
                  onClick={() => handlePost(g)}
                >
                  <Send size={12} /> {postingId === g._id ? "Posting…" : "Post"}
                </button>
              </div>
            ))}
          </div>
        )}
      </dialog>
    </>
  );
}
