import { useState, useEffect, useMemo, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Sparkles, ChevronDown, Check, Search, Zap, Loader2, X, RefreshCw } from "lucide-react";
import { useModels } from "../context/ModelsContext";

const STATUS_LABEL = {
  verified: { text: "Verified", cls: "green" },
  untested: { text: "Untested", cls: "neutral" },
  failing: { text: "Failing", cls: "red" },
};

export function ModelPicker({ feature = "default", capability = "chat", align = "left" }) {
  const { models, loading, refreshModels, getSelection, setSelection, testModel } = useModels();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [testingId, setTestingId] = useState("");
  const wrapRef = useRef(null);

  const selected = getSelection(feature);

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
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onClickOutside = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClickOutside);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onClickOutside);
    };
  }, [open]);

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
    <div className="model-picker-wrap" ref={wrapRef}>
      <button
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

      <AnimatePresence>
        {open && (
          <>
            <motion.div
              className="model-picker-scrim"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setOpen(false)}
            />
            <motion.div
              className={`model-picker-panel ${align === "right" ? "align-right" : ""}`}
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
                    className="icon-btn"
                    style={{ width: 28, height: 28 }}
                    onClick={refreshModels}
                    disabled={loading}
                    title="Refresh live model catalog"
                    aria-label="Refresh models"
                  >
                    <RefreshCw size={13} className={loading ? "spin" : ""} />
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    style={{ width: 28, height: 28 }}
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
                  <input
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
                    {items.map((m) => {
                      const isOn = selected?.provider === m.provider && selected?.model === m.id;
                      const st = STATUS_LABEL[m.status] || STATUS_LABEL.untested;
                      const isTesting = testingId === `${m.provider}:${m.id}`;
                      return (
                        <div key={`${m.provider}:${m.id}`} className={`model-option ${isOn ? "on" : ""}`}>
                          <button
                            type="button"
                            className="model-option-main"
                            onClick={() => {
                              setSelection(feature, { provider: m.provider, model: m.id });
                              setOpen(false);
                            }}
                          >
                            <span className="model-option-name">{m.label || m.id}</span>
                            <span className="row wrap" style={{ gap: 4 }}>
                              {m.isNew && <span className="tag violet">New</span>}
                              <span className={`tag ${st.cls}`}>{st.text}</span>
                            </span>
                          </button>
                          <button
                            type="button"
                            className="icon-btn"
                            style={{ width: 28, height: 28, flexShrink: 0 }}
                            onClick={(e) => handleTest(e, m.provider, m.id)}
                            disabled={isTesting}
                            title={`Test ${m.id}`}
                            aria-label={`Test ${m.id}`}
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
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
