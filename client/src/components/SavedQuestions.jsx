import { useState } from "react";
import { BookmarkCheck, ChevronDown, ChevronUp } from "lucide-react";
import { Card } from "./ui";

/** The question bank: everything the learner has bookmarked from past quizzes. */
export function SavedQuestions({ items, onRemove }) {
  const [open, setOpen] = useState("");
  const [showAll, setShowAll] = useState(false);
  const shown = showAll ? items : items.slice(0, 5);

  return (
    <Card>
      <h3 className="sec-title">Saved questions</h3>
      <p className="sec-sub">{items.length ? `${items.length} saved` : "Bookmark a question in your quiz results to keep it here"}</p>
      {shown.map((s) => {
        const key = `${s.quizId}:${s.index}`;
        const expanded = open === key;
        return (
          <div key={key} style={{ padding: "8px 0", borderBottom: "1px solid var(--line)" }}>
            <div className="row" style={{ gap: 8, alignItems: "flex-start" }}>
              <button type="button" onClick={() => setOpen(expanded ? "" : key)} aria-expanded={expanded}
                style={{ flex: 1, minWidth: 0, textAlign: "left", background: "none", border: 0, padding: 0, color: "inherit" }}>
                <b style={{ display: "block", fontSize: 12.5, fontWeight: 600, overflowWrap: "anywhere" }}>{s.q}</b>
                <small className="muted" style={{ fontSize: 11 }}>
                  {s.topic} {expanded ? <ChevronUp size={11} /> : <ChevronDown size={11} />}
                </small>
              </button>
              <button type="button" className="icon-btn" style={{ width: 28, height: 28, border: "none", flex: "none", color: "var(--brand)" }}
                onClick={() => onRemove(s.quizId, s.index)} aria-label="Remove saved question" title="Remove">
                <BookmarkCheck size={14} />
              </button>
            </div>
            {expanded && (
              <p style={{ margin: "6px 0 0", fontSize: 12.5, lineHeight: 1.55 }}>
                <span className="muted">Answer: </span><strong>{s.answer}</strong>
                {s.explanation && <span className="muted" style={{ display: "block" }}>{s.explanation}</span>}
              </p>
            )}
          </div>
        );
      })}
      {items.length > 5 && (
        <button type="button" className="link-btn" style={{ marginTop: 8 }} onClick={() => setShowAll((v) => !v)}>
          {showAll ? "Show fewer" : `Show all ${items.length}`}
        </button>
      )}
    </Card>
  );
}
