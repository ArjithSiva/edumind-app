import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { createPortal } from "react-dom";
import { m, AnimatePresence } from "motion/react";
import { Sparkles, ChevronDown, Check, Search, Zap, Loader2, X, RefreshCw } from "lucide-react";
import { useModels } from "../context/ModelsContext";
import { TextField } from "./TextField";

const STATUS_LABEL = {
  verified: { text: "Verified", cls: "green" },
  untested: { text: "Untested", cls: "neutral" },
  failing: { text: "Failing", cls: "red" },
};

export function ModelPicker({ feature = "default", capability = "chat", align = "left", placement = "down", fullWidth = false }) {
  const { models, loading, refreshModels, getSelection, setSelection, testModel } = useModels();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [testingId, setTestingId] = useState("");
  const [pos, setPos] = useState(null);
  const wrapRef = useRef(null);
  const triggerRef = useRef(null);
  const panelRef = useRef(null);

  const selected = getSelection(feature);

  const updatePos = useCallback(() => {
    if (typeof window === "undefined" || window.innerWidth <= 760 || !triggerRef.current) {
      setPos(null);
      return;
    }
    const r = triggerRef.current.getBoundingClientRect();
    const width = Math.min(340, window.innerWidth - 24);
    const maxH = Math.min(420, Math.round(window.innerHeight * 0.6));
    let left = align === "right" ? r.right - width : r.left;
    left = Math.max(12, Math.min(left, window.innerWidth - width - 12));

    const openUp = placement === "up" || (window.innerHeight - r.bottom < 260 && r.top > 260);
    if (openUp) {
      setPos({
        left,
        bottom: Math.max(12, window.innerHeight - r.top + 6),
        width,
        maxHeight: Math.min(maxH, Math.max(180, r.top - 18)),
      });
    } else {
      setPos({
        left,
        top: Math.max(12, r.bottom + 6),
        width,
        maxHeight: Math.min(maxH, Math.max(180, window.innerHeight - r.bottom - 18)),
      });
    }
  }, [align, placement]);

  const filtered = useMemo(() => {
    const capFiltered = capability
      ? models.filter((m) => !m.capabilities?.length || m.capabilities.includes(capability))
      : models;
    const q = query.trim().toLowerCase();
    if (!q) return capFiltered;
    return capFiltered.filter(
      (m) => m.id.toLowerCase().includes(q) || m.label.toLowerCase().includes(q) || m.provider.toLowerCase().includes(q)
    );
  }, [models, capability, query]);

  const grouped = useMemo(() => {
    const map = {};
    for (const m of filtered) {
      if (!map[m.provider]) map[m.provider] = [];
      map[m.provider].push(m);
    }
    return Object.entries(map);
  }, [filtered]);

  useEffect(() => {
    if (!open) return;
    updatePos();
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onClickOutside = (e) => {
      if (
        wrapRef.current && !wrapRef.current.contains(e.target) &&
        (!panelRef.current || !panelRef.current.contains(e.target))
      ) {
        setOpen(false);
      }
    };
    const onReflow = () => updatePos();
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", onReflow);
    window.addEventListener("scroll", onReflow, true);
    document.addEventListener("mousedown", onClickOutside);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onReflow);
      window.removeEventListener("scroll", onReflow, true);
      document.removeEventListener("mousedown", onClickOutside);
    };
  }, [open, updatePos]);

  const handleTest = async (e, provider, id) => {
    e.stopPropagation();
    setTestingId(`${provider}:${id}`);
    try {
      await testModel(provider, id);
    } finally {
      setTestingId("");
    }
  };

  const chipLabel = selected ? `${selected.provider} · ${selected.model}` : "Auto (recommended)";

  return (
    <div className={`model-picker-wrap ${fullWidth ? "is-full" : ""}`} ref={wrapRef}>
      <button
        ref={triggerRef}
        type="button"
        className="model-chip"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="dialog"
        title="Choose AI model for this feature"
      >
        <Sparkles size={12} className="model-chip-icon" />
        <span className="model-chip-text">{chipLabel}</span>
        <ChevronDown size={13} />
      </button>

      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {open && (
              <>
                <m.div
                  className="model-picker-scrim"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  onClick={() => setOpen(false)}
                />
                <m.div
                  ref={panelRef}
                  className="model-picker-panel"
                  style={pos || undefined}
                  role="dialog"
                  aria-label="Select AI model"
                  initial={{ opacity: 0, y: 8, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 8, scale: 0.98 }}
                  transition={{ duration: 0.18 }}
                >
              <div className="model-picker-head">
                <b>AI Model</b>
                <div className="row" style={{ gap: 6 }}>
                  <button
                    type="button"
                    className="icon-btn model-picker-icon-btn"
                    onClick={refreshModels}
                    disabled={loading}
                    title="Refresh live model catalog"
                    aria-label="Refresh models"
                  >
                    <RefreshCw size={13} className={loading ? "spin" : ""} />
                  </button>
                  <button
                    type="button"
                    className="icon-btn model-picker-icon-btn"
                    onClick={() => setOpen(false)}
                    aria-label="Close"
                  >
                    <X size={13} />
                  </button>
                </div>
              </div>

              {models.length > 8 && (
                <div className="model-picker-search">
                  <Search size={13} />
                  <TextField
                    type="search"
                    placeholder="Search models…"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    autoFocus
                  />
                </div>
              )}

              <div className="model-picker-list">
                <button
                  type="button"
                  className={`model-option ${!selected ? "on" : ""}`}
                  onClick={() => {
                    setSelection(feature, null);
                    setOpen(false);
                  }}
                >
                  <span style={{ flex: 1, textAlign: "left" }}>
                    <b>Auto (recommended)</b>
                    <small className="muted" style={{ display: "block", fontSize: 11.5 }}>
                      Routes by task with automatic failover
                    </small>
                  </span>
                  {!selected && <Check size={14} />}
                </button>

                {grouped.map(([provider, items]) => (
                  <div key={provider} className="model-group">
                    <div className="model-group-label">{provider}</div>
                    {items.map((model) => {
                      const isOn = selected?.provider === model.provider && selected?.model === model.id;
                      const st = STATUS_LABEL[model.status] || STATUS_LABEL.untested;
                      const isTesting = testingId === `${model.provider}:${model.id}`;
                      return (
                        <div key={`${model.provider}:${model.id}`} className={`model-option ${isOn ? "on" : ""}`}>
                          <button
                            type="button"
                            className="model-option-main"
                            onClick={() => {
                              setSelection(feature, { provider: model.provider, model: model.id });
                              setOpen(false);
                            }}
                          >
                            <span className="model-option-name">{model.label || model.id}</span>
                            <span className="row wrap" style={{ gap: 4 }}>
                              {model.isNew && <span className="tag violet">New</span>}
                              <span className={`tag ${st.cls}`}>{st.text}</span>
                            </span>
                          </button>
                          <button
                            type="button"
                            className="icon-btn model-picker-icon-btn"
                            onClick={(e) => handleTest(e, model.provider, model.id)}
                            disabled={isTesting}
                            title={`Test ${model.id}`}
                            aria-label={`Test ${model.id}`}
                          >
                            {isTesting ? <Loader2 size={12} className="spin" /> : <Zap size={12} />}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                ))}

                {!grouped.length && (
                  <p className="muted" style={{ fontSize: 12.5, padding: "12px 8px", textAlign: "center" }}>
                    {loading ? "Loading models…" : "No matching models found."}
                  </p>
                )}
              </div>
                </m.div>
              </>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
}
