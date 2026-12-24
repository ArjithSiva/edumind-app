import { useEffect, useState, useCallback } from "react";
import {
  FileUp, Sparkles, Trash2, BookOpen, CheckCircle2, AlertTriangle, FileText, Layers,
} from "lucide-react";
import { api, errMsg } from "../api";
import { useAuth } from "../context/AuthContext";
import { useOnlineStatus } from "../hooks/useOnlineStatus";
import { ModelPicker } from "../components/ModelPicker";
import { ThemedSelect } from "../components/SearchableSelect";
import { AiDataNotice } from "../components/AiDataNotice";
import { Page, Card, Section, Banner, Skeleton, timeAgo } from "../components/ui";
import { TextField } from "../components/TextField";

const ARTEFACT_KINDS = [
  { id: "summary", label: "Summary" },
  { id: "keyPoints", label: "Key Points" },
  { id: "glossary", label: "Glossary" },
  { id: "flashcards", label: "Flashcards" },
  { id: "examQuestions", label: "Exam Questions" },
];

/**
 * Downscales images client-side to <= 1600px JPEG q=0.8 (Phase 7N.2).
 */
async function prepareFileForUpload(file) {
  if (file.type.startsWith("image/")) {
    const img = new Image();
    const url = URL.createObjectURL(file);
    try {
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
        img.src = url;
      });
      const maxDim = 1600;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL("image/jpeg", 0.8);
      return {
        name: file.name,
        mimeType: "image/jpeg",
        base64: dataUrl.split(",")[1],
      };
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  if (file.size > 2.5 * 1024 * 1024) {
    throw new Error(`"${file.name}" exceeds 2.5 MB. Split the PDF or paste the text instead.`);
  }

  const buf = await file.arrayBuffer();
  const bytes = new Uint8Array(buf);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 8192) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  }
  return {
    name: file.name,
    mimeType: file.type || "application/octet-stream",
    base64: btoa(binary),
  };
}

export default function Notes() {
  const { user } = useAuth();
  const online = useOnlineStatus();

  const [notes, setNotes] = useState([]);
  const [activeNote, setActiveNote] = useState(null);
  const [artefacts, setArtefacts] = useState([]);
  const [importing, setImporting] = useState("");

  async function addToDeck(artefactId) {
    setImporting(artefactId);
    setError("");
    setNotice("");
    try {
      const { data } = await api.post(`/api/flashcards/from-note/${artefactId}`);
      setNotice(data.imported
        ? `Added ${data.imported} card${data.imported === 1 ? "" : "s"} to your flashcards.`
        : "These cards are already in your deck.");
    } catch (err) {
      setError(errMsg(err, "Couldn't add those cards."));
    } finally {
      setImporting("");
    }
  }
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Step 1 & 2 state
  const [title, setTitle] = useState("");
  const [subjectId, setSubjectId] = useState(user?.subjects?.[0] || "General");
  const [pastedText, setPastedText] = useState("");
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [extracting, setExtracting] = useState(false);

  const [reviewDraft, setReviewDraft] = useState(null); // { title, subjectId, extractedText, pageCount, usedOcr, sourceKind }
  const [savingSource, setSavingSource] = useState(false);
  const [generatingKind, setGeneratingKind] = useState("");

  const loadList = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const { data } = await api.get("/api/notes");
      setNotes(data.notes || []);
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadList();
  }, [loadList]);

  async function openNote(id) {
    setError("");
    try {
      const { data } = await api.get(`/api/notes/${id}`);
      setActiveNote(data.note);
      setArtefacts(data.artefacts || []);
      setReviewDraft(null);
    } catch (err) {
      setError(errMsg(err));
    }
  }

  async function handleExtract(e) {
    e.preventDefault();
    setError("");
    setNotice("");
    setExtracting(true);
    try {
      const prepared = [];
      for (const f of selectedFiles.slice(0, 5)) {
        prepared.push(await prepareFileForUpload(f));
      }
      // Keep the whole request under the server/Vercel body limit (~4 MB incl. base64 overhead).
      if (prepared.reduce((n, p) => n + p.base64.length, 0) > 3_800_000) {
        throw new Error("These files are too large together. Upload fewer or smaller files, or paste the text instead.");
      }
      const { data } = await api.post("/api/notes/extract", {
        title: title.trim() || selectedFiles[0]?.name || "Study Notes",
        subjectId,
        pastedText: prepared.length ? undefined : pastedText,
        files: prepared,
      });
      setReviewDraft(data);
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setExtracting(false);
    }
  }

  async function handleSaveReviewed() {
    if (!reviewDraft) return;
    setSavingSource(true);
    setError("");
    try {
      const { data } = await api.post("/api/notes/sources", {
        title: reviewDraft.title,
        subjectId: reviewDraft.subjectId,
        extractedText: reviewDraft.extractedText,
        pageCount: reviewDraft.pageCount || 1,
        sourceKind: reviewDraft.sourceKind || "paste",
      });
      setNotice(data.deduplicated ? "Matched existing saved note." : "Note saved! Now generate study artefacts below.");
      setReviewDraft(null);
      setPastedText("");
      setSelectedFiles([]);
      setTitle("");
      await loadList();
      await openNote(data.note._id);
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setSavingSource(false);
    }
  }

  async function handleGenerate(kind) {
    if (!activeNote || !online) return;
    setGeneratingKind(kind);
    setError("");
    try {
      const { data } = await api.post(`/api/notes/${activeNote._id}/generate`, { kind });
      setArtefacts((prev) => [data.artefact, ...prev.filter((a) => a.kind !== kind)]);
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setGeneratingKind("");
    }
  }

  async function handleDeleteNote(id) {
    if (!window.confirm("Delete this note and everything generated from it?")) return;
    try {
      await api.delete(`/api/notes/${id}`);
      if (activeNote?._id === id) {
        setActiveNote(null);
        setArtefacts([]);
      }
      await loadList();
    } catch (err) {
      setError(errMsg(err));
    }
  }

  return (
    <Page>
      {error && <Banner kind="error">{error}</Banner>}
      {notice && <Banner kind="success">{notice}</Banner>}

      <Banner kind="info">
        Privacy notice: uploaded text/scans are sent to the AI provider for extraction and generation; free-tier terms may allow product-improvement use. Original files are never stored.
      </Banner>

      <div className="learning-two-col" style={{ marginTop: 14 }}>
        <div className="stack" style={{ gap: 16 }}>
          {/* Step 1: Upload / Paste */}
          {!reviewDraft ? (
            <Card>
              <Section
                title="1. Upload or Paste Notes"
                sub="PDF (<= 20 pages, <= 2.5 MB), up to 5 photos (handwriting is best-effort), .txt/.md, or paste text"
                action={<ModelPicker feature="notes" />}
              >
                <form onSubmit={handleExtract} className="stack" style={{ gap: 12 }}>
                  <div className="row" style={{ gap: 10, flexWrap: "wrap" }}>
                    <div className="field" style={{ flex: 1, minWidth: 160 }}>
                      <label htmlFor="note-title">Note Title</label>
                      <TextField
                        id="note-title"
                        type="text"
                        placeholder="e.g. OS Deadlocks Lecture 4"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                      />
                    </div>
                    <div className="field" style={{ flex: "0 1 180px", minWidth: 140 }}>
                      <label htmlFor="note-subject">Subject</label>
                      <ThemedSelect
                        id="note-subject"
                        value={subjectId}
                        onChange={(val) => setSubjectId(val)}
                        options={(user?.subjects?.length ? user.subjects : ["General"]).map((s) => ({ value: s, label: s }))}
                      />
                    </div>
                  </div>

                  <div className="field">
                    <label htmlFor="note-files">Upload Files (PDF or Images)</label>
                    <label htmlFor="note-files" className="upload-dropzone">
                      <span className="upload-dropzone-icon" aria-hidden="true">
                        <FileUp size={22} fill="none" strokeWidth={1.9} />
                      </span>
                      <span className="upload-dropzone-title">
                        Choose PDF or images
                      </span>
                      <span className="upload-dropzone-sub muted">
                        PDF, PNG, JPG, WebP, or .txt/.md · up to 5 files (≤ 2.5 MB inline)
                      </span>
                      <input
                        id="note-files"
                        type="file"
                        className="sr-only"
                        multiple
                        accept=".pdf,.txt,.md,image/png,image/jpeg,image/webp"
                        onChange={(e) => setSelectedFiles(Array.from(e.target.files || []).slice(0, 5))}
                      />
                    </label>
                    {selectedFiles.length > 0 && (
                      <div className="row wrap" style={{ gap: 6, marginTop: 8 }}>
                        {selectedFiles.map((f, idx) => (
                          <span key={`${f.name}-${idx}`} className="badge" style={{ gap: 6 }}>
                            <span style={{ maxWidth: 180, overflow: "hidden", textOverflow: "ellipsis" }}>
                              {f.name} ({Math.max(1, Math.round(f.size / 1024))} KB)
                            </span>
                            <button
                              type="button"
                              aria-label={`Remove ${f.name}`}
                              style={{ padding: 0, display: "grid", placeItems: "center", color: "inherit" }}
                              onClick={() => setSelectedFiles((prev) => prev.filter((_, i) => i !== idx))}
                            >
                              ×
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="field">
                    <label htmlFor="note-paste">Or paste notes directly</label>
                    <textarea
                      id="note-paste"
                      rows={5}
                      placeholder="Paste lecture notes, textbook excerpts, or outline here…"
                      value={pastedText}
                      onChange={(e) => setPastedText(e.target.value)}
                      style={{ fontSize: 16 }}
                    />
                  </div>

                  <button type="submit" className="btn primary" disabled={extracting}>
                    <FileUp size={15} /> {extracting ? "Extracting…" : "Extract & Review Text"}
                  </button>
                  <AiDataNotice compact />
                </form>
              </Section>
            </Card>
          ) : (
            /* Step 2: Editable Extracted Text Review */
            <Card>
              <Section
                title="2. Review & Correct Extracted Text"
                sub={reviewDraft.usedOcr ? "OCR / handwriting extraction (best effort) — fix any typos before generating" : "Verify the extracted text before saving"}
              >
                <div className="stack" style={{ gap: 10 }}>
                  <textarea
                    rows={10}
                    aria-label="Editable extracted text"
                    value={reviewDraft.extractedText}
                    onChange={(e) => setReviewDraft((d) => ({ ...d, extractedText: e.target.value }))}
                    style={{ fontSize: 15 }}
                  />
                  <div className="row" style={{ gap: 8 }}>
                    <button type="button" className="btn primary" disabled={savingSource} onClick={handleSaveReviewed}>
                      <CheckCircle2 size={15} /> {savingSource ? "Saving…" : "Confirm & Save Note"}
                    </button>
                    <button type="button" className="btn ghost" onClick={() => setReviewDraft(null)}>
                      Back
                    </button>
                  </div>
                </div>
              </Section>
            </Card>
          )}

          {/* Step 3: Generated Artefacts */}
          {activeNote && (
            <Card>
              <Section
                title={`3. Study Artefacts — ${activeNote.title}`}
                sub="Every item includes a sourceRef and outsideNotes flag"
              >
                <div className="row" style={{ gap: 8, flexWrap: "wrap", marginBottom: 14 }}>
                  {ARTEFACT_KINDS.map((k) => (
                    <button
                      key={k.id}
                      type="button"
                      className="btn primary sm"
                      disabled={!online || Boolean(generatingKind)}
                      onClick={() => handleGenerate(k.id)}
                    >
                      <Sparkles size={13} /> {generatingKind === k.id ? `Generating ${k.label}…` : k.label}
                    </button>
                  ))}
                </div>

                {artefacts.length === 0 ? (
                  <p className="muted" style={{ fontSize: 13 }}>
                    Pick an artefact type above to generate from your reviewed notes.
                  </p>
                ) : (
                  <div className="stack" style={{ gap: 12 }}>
                    {artefacts.map((art) => (
                      <div key={art._id} className="action-tile" style={{ flexDirection: "column", alignItems: "stretch" }}>
                        <div className="row" style={{ justifyContent: "space-between", marginBottom: 6 }}>
                          <strong style={{ textTransform: "capitalize" }}>{art.kind}</strong>
                          <span className="row" style={{ gap: 6 }}>
                            <span className="badge">AI-generated, may be wrong · {art.model}</span>
                            {art.kind === "flashcards" && (
                              <button type="button" className="icon-btn" style={{ width: 30, height: 30, flex: "none" }}
                                onClick={() => addToDeck(art._id)} disabled={importing === art._id || !online}
                                aria-label="Add these cards to my flashcard deck" title="Add to my flashcard deck">
                                <Layers size={14} />
                              </button>
                            )}
                          </span>
                        </div>

                        {art.kind === "summary" ? (
                          <div className="stack" style={{ gap: 6 }}>
                            <p style={{ margin: 0, fontSize: 14 }}>{art.payload.summary}</p>
                            {(art.payload.sections || []).map((sec, idx) => (
                              <div key={idx} style={{ fontSize: 13 }}>
                                <strong>{sec.heading}:</strong> {sec.text}{" "}
                                <span className="badge">{sec.sourceRef}</span>
                                {sec.outsideNotes && <span className="badge">Outside notes</span>}
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="stack" style={{ gap: 6 }}>
                            {(art.payload.items || []).map((item, idx) => (
                              <div key={idx} style={{ fontSize: 13, borderTop: idx ? "1px solid var(--line)" : "none", paddingTop: idx ? 6 : 0 }}>
                                {item.point && <div>{item.point}</div>}
                                {item.term && <div><strong>{item.term}:</strong> {item.definition}</div>}
                                {item.front && <div><strong>Q:</strong> {item.front} <br /><strong>A:</strong> {item.back}</div>}
                                {item.question && (
                                  <div>
                                    <strong>[{item.marks}m]</strong> {item.question}
                                    <div className="muted">Answer: {item.answer}</div>
                                  </div>
                                )}
                                <div className="row" style={{ gap: 6, marginTop: 4 }}>
                                  <span className="badge">Ref: {item.sourceRef}</span>
                                  {item.outsideNotes && (
                                    <span className="badge">
                                      <AlertTriangle size={11} /> Outside notes
                                    </span>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </Section>
            </Card>
          )}
        </div>

        {/* Saved Notes Sidebar */}
        <Card>
          <Section title="Saved Notes" sub="Original files are never stored — only reviewed text">
            {loading ? (
              <Skeleton h={140} />
            ) : notes.length === 0 ? (
              <p className="muted" style={{ fontSize: 13 }}>No saved notes yet.</p>
            ) : (
              <div className="stack" style={{ gap: 8 }}>
                {notes.map((n) => (
                  <div
                    key={n._id}
                    className="action-tile"
                    style={activeNote?._id === n._id ? { borderColor: "var(--brand)", background: "var(--brand-soft)" } : undefined}
                  >
                    <button
                      type="button"
                      style={{ border: 0, background: "transparent", color: "inherit", textAlign: "left", cursor: "pointer", flex: 1 }}
                      onClick={() => openNote(n._id)}
                    >
                      <div style={{ fontWeight: 600, fontSize: 13 }}>
                        <FileText size={13} style={{ verticalAlign: "middle", marginRight: 5 }} />
                        {n.title}
                      </div>
                      <div className="muted" style={{ fontSize: 11 }}>
                        {n.subjectId} · {n.sourceKind} · {timeAgo(n.createdAt)}
                      </div>
                    </button>
                    <button type="button" className="btn ghost sm" title="Delete note" onClick={() => handleDeleteNote(n._id)}>
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </Section>
        </Card>
      </div>
    </Page>
  );
}
