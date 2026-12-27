import { useState } from "react";
import { m } from "motion/react";
import { Target, Plus, Pencil, Trash2 } from "lucide-react";
import { api, errMsg } from "../api";
import { Card, formatDate } from "./ui";
import { ThemedSelect } from "./SearchableSelect";
import { ThemedDatePicker } from "./ThemedDatePicker";
import { ConfirmDialog } from "./ConfirmDialog";
import { TextField } from "./TextField";

const STATUS = {
  "on-track": { label: "On track", cls: "blue" },
  behind: { label: "Behind", cls: "amber" },
  done: { label: "Done", cls: "green" },
};
const BLANK = { title: "", targetDate: "", progress: 0, status: "on-track" };
const ICON = { width: 28, height: 28, border: "none", flex: "none" };

export function PlannerGoals({ goals, onChange, onError }) {
  const [editing, setEditing] = useState(null); // null | "new" | goal id
  const [draft, setDraft] = useState(BLANK);
  const [removing, setRemoving] = useState(null);
  const [busy, setBusy] = useState(false);

  function open(goal) {
    setEditing(goal ? goal._id : "new");
    setDraft(goal
      ? { title: goal.title, targetDate: goal.targetDate?.slice(0, 10) || "", progress: goal.progress, status: goal.status }
      : BLANK);
  }

  async function save(e) {
    e.preventDefault();
    if (!draft.title.trim() || busy) return;
    setBusy(true);
    const body = {
      title: draft.title.trim(),
      targetDate: draft.targetDate || null,
      progress: Math.min(100, Math.max(0, Number(draft.progress) || 0)),
      status: draft.status,
    };
    try {
      if (editing === "new") {
        const { data } = await api.post("/api/planner/goals", body);
        // Create accepts title and date only; progress and status are set by an update.
        if (body.progress || body.status !== "on-track") {
          await api.patch(`/api/planner/goals/${data.goal._id}`, body);
        }
      } else {
        await api.patch(`/api/planner/goals/${editing}`, body);
      }
      setEditing(null);
      await onChange();
    } catch (err) {
      onError(errMsg(err, "Couldn't save that goal."));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    const id = removing;
    setRemoving(null);
    try {
      await api.delete(`/api/planner/goals/${id}`);
      if (editing === id) setEditing(null);
      await onChange();
    } catch (err) {
      onError(errMsg(err, "Couldn't delete that goal."));
    }
  }

  const form = (
    <form onSubmit={save} className="stack" style={{
      gap: 9, padding: 13, border: "1px dashed var(--line-strong)", borderRadius: 10, margin: "10px 0",
    }}>
      <TextField className="input" autoFocus aria-label="Goal" placeholder="What are you working towards?"
        maxLength={160} value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
      <div className="row wrap" style={{ gap: 9 }}>
        <ThemedDatePicker
          ariaLabel="Target date"
          style={{ flex: 1, minWidth: 140 }}
          value={draft.targetDate}
          onChange={(targetDate) => setDraft({ ...draft, targetDate })}
        />
        <TextField className="input" type="number" min={0} max={100} aria-label="Progress percent" style={{ width: 90 }}
          value={draft.progress} onChange={(e) => setDraft({ ...draft, progress: e.target.value })} />
        <div style={{ flex: 1, minWidth: 130 }}>
          <ThemedSelect ariaLabel="Status" value={draft.status}
            onChange={(status) => setDraft({ ...draft, status })}
            options={Object.entries(STATUS).map(([value, s]) => ({ value, label: s.label }))} />
        </div>
      </div>
      <div className="row" style={{ gap: 8, justifyContent: "flex-end" }}>
        <button type="button" className="btn ghost sm" onClick={() => setEditing(null)}>Cancel</button>
        <button type="submit" className="btn sm" disabled={busy || !draft.title.trim()}>Save goal</button>
      </div>
    </form>
  );

  return (
    <Card>
      <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
        <div>
          <h3 className="sec-title">My goals</h3>
          <p className="sec-sub">What you're working towards</p>
        </div>
        <button type="button" className="btn ghost sm" onClick={() => open(null)}><Plus size={14} /> Add</button>
      </div>

      {editing === "new" && form}
      {goals.length === 0 && editing !== "new" && (
        <p className="muted" style={{ fontSize: 13 }}>No goals set yet.</p>
      )}
      {goals.map((g, i) => editing === g._id ? <div key={g._id}>{form}</div> : (
        <div key={g._id} className="row" style={{
          gap: 10, padding: "12px 0", borderBottom: i < goals.length - 1 ? "1px solid var(--line)" : "none",
        }}>
          <span style={{
            width: 32, height: 32, borderRadius: 10, flex: "none", display: "grid",
            placeItems: "center", background: "var(--brand-soft)", color: "var(--brand)",
          }}><Target size={15} /></span>
          <span style={{ flex: 1, minWidth: 0 }}>
            <b style={{ display: "block", fontSize: 13.5, overflowWrap: "anywhere" }}>{g.title}</b>
            <span className={`tag ${STATUS[g.status]?.cls || "blue"}`} style={{ marginRight: 6 }}>{STATUS[g.status]?.label || "On track"}</span>
            <small className="muted" style={{ fontSize: 11.5 }}>
              {g.targetDate ? `Target: ${formatDate(g.targetDate)} · ` : ""}{g.progress}% there
            </small>
            <span style={{ display: "block", height: 5, background: "var(--line)", borderRadius: 999, marginTop: 7, overflow: "hidden" }}>
              <m.span initial={{ width: 0 }} animate={{ width: `${g.progress}%` }}
                transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                style={{ display: "block", height: "100%", borderRadius: 999, background: "var(--brand)" }} />
            </span>
          </span>
          <button type="button" className="icon-btn" style={ICON} onClick={() => open(g)} aria-label={`Edit goal ${g.title}`} title="Edit goal">
            <Pencil size={13} />
          </button>
          <button type="button" className="icon-btn" style={ICON} onClick={() => setRemoving(g._id)} aria-label={`Delete goal ${g.title}`} title="Delete goal">
            <Trash2 size={13} />
          </button>
        </div>
      ))}

      <ConfirmDialog open={Boolean(removing)} title="Delete this goal?" text="This cannot be undone."
        onConfirm={remove} onClose={() => setRemoving(null)} />
    </Card>
  );
}
