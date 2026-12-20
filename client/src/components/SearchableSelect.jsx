import { useEffect, useId, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, ChevronDown, Plus, Search, X } from "lucide-react";

const menuMotion = {
  initial: { opacity: 0, y: -6, scale: 0.98 },
  animate: { opacity: 1, y: 0, scale: 1 },
  exit: { opacity: 0, y: -4, scale: 0.98 },
  transition: { duration: 0.16, ease: [0.22, 1, 0.36, 1] },
};

const checkMotion = {
  initial: { opacity: 0, scale: 0.6 },
  animate: { opacity: 1, scale: 1 },
  transition: { type: "spring", stiffness: 520, damping: 28 },
};

/**
 * Themed, animated single-select dropdown with fixed-width truncation
 * so changing options never shifts layout width.
 */
export function ThemedSelect({
  id,
  value,
  onChange,
  options = [],
  placeholder = "Select…",
  disabled = false,
  className = "",
  placement = "down",
  ariaLabel,
  compact = false,
}) {
  const [open, setOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(-1);
  const wrapRef = useRef(null);
  const listId = useId();

  const selected = useMemo(
    () => options.find((o) => String(o.value) === String(value)),
    [options, value]
  );

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function handleKeyDown(e) {
    if (disabled) return;
    if (!open && (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "Enter" || e.key === " ")) {
      e.preventDefault();
      setOpen(true);
      const curIdx = options.findIndex((o) => String(o.value) === String(value));
      setActiveIdx(curIdx >= 0 ? curIdx : 0);
      return;
    }
    if (!open) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIdx((i) => Math.min(options.length - 1, i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIdx((i) => Math.max(0, i - 1));
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      const opt = options[activeIdx];
      if (opt) {
        onChange(opt.value);
        setOpen(false);
      }
    } else if (e.key === "Tab") {
      setOpen(false);
    }
  }

  return (
    <div ref={wrapRef} className={`themed-select ${open ? "is-open" : ""} ${compact ? "is-compact" : ""} ${className}`}>
      <button
        id={id}
        type="button"
        className="themed-select-trigger"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        onClick={() => {
          if (disabled) return;
          setOpen((v) => !v);
          const curIdx = options.findIndex((o) => String(o.value) === String(value));
          setActiveIdx(curIdx >= 0 ? curIdx : 0);
        }}
        onKeyDown={handleKeyDown}
      >
        <span className={`themed-select-value ${selected ? "" : "is-placeholder"}`}>
          {selected ? selected.label : placeholder}
        </span>
        <ChevronDown size={15} className={`themed-select-caret ${open ? "rot" : ""}`} />
      </button>

      <AnimatePresence>
        {open && (
          <>
            <div className="themed-dropdown-scrim" onMouseDown={() => setOpen(false)} />
            <motion.ul
              id={listId}
              role="listbox"
              aria-label={ariaLabel || placeholder}
              className={`themed-dropdown-menu ${placement === "up" ? "is-up" : ""}`}
              style={{ transformOrigin: placement === "up" ? "bottom center" : "top center" }}
              {...menuMotion}
            >
              {options.length === 0 ? (
                <li className="themed-dropdown-empty">No options available</li>
              ) : (
                options.map((opt, idx) => {
                  const isSel = String(opt.value) === String(value);
                  const isActive = idx === activeIdx;
                  return (
                    <motion.li
                      key={String(opt.value)}
                      role="option"
                      aria-selected={isSel}
                      whileTap={{ scale: 0.985 }}
                      className={`themed-dropdown-option ${isSel ? "selected" : ""} ${isActive ? "active" : ""}`}
                      onMouseEnter={() => setActiveIdx(idx)}
                      onMouseDown={(e) => {
                        e.preventDefault();
                        onChange(opt.value);
                        setOpen(false);
                      }}
                    >
                      <span className="opt-label">{opt.label}</span>
                      {isSel && (
                        <motion.span {...checkMotion} className="opt-check-wrap">
                          <Check size={14} className="opt-check" />
                        </motion.span>
                      )}
                    </motion.li>
                  );
                })
              )}
            </motion.ul>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}

/**
 * Themed, animated searchable combobox for Course / Focus
 * (selecting a programme option updates the parent via onSelectOption).
 */
export function SearchableCombobox({
  id,
  value,
  onChange,
  onSelectOption,
  options = [],
  placeholder = "Search or type…",
  maxLength = 80,
  emptyLabel = "No matches — press Enter to use custom value",
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIdx, setActiveIdx] = useState(0);
  const wrapRef = useRef(null);
  const inputRef = useRef(null);
  const listId = useId();

  const filtered = useMemo(() => {
    const q = (open ? query : "").trim().toLowerCase();
    const list = q
      ? options.filter((o) => {
          const text = typeof o === "string" ? o : `${o.label} ${o.hint || ""}`;
          return text.toLowerCase().includes(q);
        })
      : options;
    return list.slice(0, 40);
  }, [options, query, open]);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false);
        setQuery("");
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [open]);

  function commitOption(opt) {
    if (!opt) return;
    const label = typeof opt === "string" ? opt : opt.label;
    if (onSelectOption) onSelectOption(opt);
    else onChange(label);
    setOpen(false);
    setQuery("");
  }

  function commitText(nextVal) {
    const clean = String(nextVal || "").trim().slice(0, maxLength);
    if (clean) onChange(clean);
    setOpen(false);
    setQuery("");
  }

  function handleKeyDown(e) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!open) setOpen(true);
      setActiveIdx((i) => Math.min(Math.max(filtered.length - 1, 0), i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIdx((i) => Math.max(0, i - 1));
    } else if (e.key === "Enter" && open) {
      e.preventDefault();
      const hit = filtered[activeIdx];
      if (hit && query.trim()) {
        const label = typeof hit === "string" ? hit : hit.label;
        if (label.toLowerCase().includes(query.trim().toLowerCase())) commitOption(hit);
        else commitText(query);
      } else if (query.trim()) {
        commitText(query);
      } else if (hit) {
        commitOption(hit);
      }
    } else if (e.key === "Escape") {
      setOpen(false);
      setQuery("");
    }
  }

  return (
    <div ref={wrapRef} className={`themed-select ${open ? "is-open" : ""}`}>
      <div className="combo-input-wrap">
        <Search size={14} className="combo-leading-icon" aria-hidden="true" />
        <input
          ref={inputRef}
          id={id}
          type="text"
          role="combobox"
          autoComplete="off"
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          maxLength={maxLength}
          placeholder={placeholder}
          value={open ? query : value}
          onFocus={() => {
            setQuery(value || "");
            setOpen(true);
            setActiveIdx(0);
          }}
          onChange={(e) => {
            const v = e.target.value;
            setQuery(v);
            onChange(v);
            if (!open) setOpen(true);
            setActiveIdx(0);
          }}
          onKeyDown={handleKeyDown}
        />
        {(open ? query : value) ? (
          <button
            type="button"
            className="combo-clear-btn"
            aria-label="Clear course"
            onMouseDown={(e) => {
              e.preventDefault();
              setQuery("");
              onChange("");
              inputRef.current?.focus();
            }}
          >
            <X size={13} />
          </button>
        ) : (
          <ChevronDown size={15} className={`combo-trailing-icon ${open ? "rot" : ""}`} aria-hidden="true" />
        )}
      </div>

      <AnimatePresence>
        {open && (
          <motion.ul
            id={listId}
            role="listbox"
            className="themed-dropdown-menu"
            style={{ transformOrigin: "top center" }}
            {...menuMotion}
          >
            {filtered.length === 0 ? (
              <li className="themed-dropdown-empty">{emptyLabel}</li>
            ) : (
              filtered.map((opt, idx) => {
                const label = typeof opt === "string" ? opt : opt.label;
                const hint = typeof opt === "string" ? "" : opt.hint;
                const isSel = String(value).toLowerCase() === label.toLowerCase();
                return (
                  <motion.li
                    key={`${label}-${hint || idx}`}
                    role="option"
                    aria-selected={isSel}
                    whileTap={{ scale: 0.985 }}
                    className={`themed-dropdown-option ${isSel ? "selected" : ""} ${idx === activeIdx ? "active" : ""}`}
                    onMouseEnter={() => setActiveIdx(idx)}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      commitOption(opt);
                    }}
                  >
                    <span className="opt-label">
                      {label}
                      {hint && <small className="opt-hint">{hint}</small>}
                    </span>
                    {isSel && (
                      <motion.span {...checkMotion} className="opt-check-wrap">
                        <Check size={14} className="opt-check" />
                      </motion.span>
                    )}
                  </motion.li>
                );
              })
            )}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}

/**
 * Themed, animated searchable subject picker with height-matched "+ Add" button.
 */
export function SearchableSubjectPicker({
  id,
  options = [],
  selected = [],
  onAdd,
  max = 12,
  placeholder = "Search or add a subject…",
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIdx, setActiveIdx] = useState(0);
  const wrapRef = useRef(null);
  const listId = useId();

  const lowerSelected = useMemo(
    () => new Set(selected.map((s) => s.toLowerCase())),
    [selected]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return options
      .filter((opt) => {
        const label = typeof opt === "string" ? opt : opt.label;
        const hint = typeof opt === "string" ? "" : opt.hint || "";
        return !q || `${label} ${hint}`.toLowerCase().includes(q);
      })
      .slice(0, 40);
  }, [options, query]);

  const canAddCustom =
    query.trim().length > 0 &&
    !lowerSelected.has(query.trim().toLowerCase()) &&
    selected.length < max;

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [open]);

  function addValue(val) {
    const clean = String(val || "").trim().slice(0, 60);
    if (!clean || selected.length >= max) return;
    onAdd(clean);
    setQuery("");
    setActiveIdx(0);
  }

  function handleKeyDown(e) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!open) setOpen(true);
      setActiveIdx((i) => Math.min(Math.max(filtered.length - 1, 0), i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIdx((i) => Math.max(0, i - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const q = query.trim();
      const exact = filtered.find(
        (opt) => (typeof opt === "string" ? opt : opt.label).toLowerCase() === q.toLowerCase()
      );
      if (exact) {
        addValue(typeof exact === "string" ? exact : exact.label);
      } else if (q) {
        addValue(q);
      } else if (open && filtered[activeIdx]) {
        const hit = filtered[activeIdx];
        addValue(typeof hit === "string" ? hit : hit.label);
      }
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  }

  return (
    <div ref={wrapRef} className={`themed-select ${open ? "is-open" : ""}`}>
      <div className="combo-action-row">
        <div className="combo-input-wrap">
          <Search size={14} className="combo-leading-icon" aria-hidden="true" />
          <input
            id={id}
            type="text"
            role="combobox"
            autoComplete="off"
            aria-expanded={open}
            aria-controls={open ? listId : undefined}
            maxLength={60}
            value={query}
            placeholder={placeholder}
            onFocus={() => setOpen(true)}
            onChange={(e) => {
              setQuery(e.target.value);
              if (!open) setOpen(true);
              setActiveIdx(0);
            }}
            onKeyDown={handleKeyDown}
          />
          {query && (
            <button
              type="button"
              className="combo-clear-btn"
              aria-label="Clear subject search"
              onMouseDown={(e) => {
                e.preventDefault();
                setQuery("");
              }}
            >
              <X size={13} />
            </button>
          )}
        </div>
        <motion.button
          type="button"
          className="btn combo-add-btn"
          disabled={!canAddCustom}
          whileTap={canAddCustom ? { scale: 0.96 } : undefined}
          onClick={() => addValue(query)}
        >
          <Plus size={14} /> Add
        </motion.button>
      </div>

      <AnimatePresence>
        {open && (
          <motion.ul
            id={listId}
            role="listbox"
            className="themed-dropdown-menu"
            style={{ transformOrigin: "top center" }}
            {...menuMotion}
          >
            {filtered.length === 0 && !canAddCustom && (
              <li className="themed-dropdown-empty">No matching subjects</li>
            )}
            {filtered.map((opt, idx) => {
              const label = typeof opt === "string" ? opt : opt.label;
              const hint = typeof opt === "string" ? "" : opt.hint;
              const isSel = lowerSelected.has(label.toLowerCase());
              return (
                <motion.li
                  key={`${label}-${hint || idx}`}
                  role="option"
                  aria-selected={isSel}
                  whileTap={{ scale: 0.985 }}
                  className={`themed-dropdown-option ${isSel ? "selected" : ""} ${idx === activeIdx ? "active" : ""}`}
                  onMouseEnter={() => setActiveIdx(idx)}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    addValue(label);
                  }}
                >
                  <span className="opt-label">
                    {label}
                    {hint && <small className="opt-hint">{hint}</small>}
                  </span>
                  {isSel ? (
                    <motion.span {...checkMotion} className="opt-check-wrap">
                      <Check size={14} className="opt-check" />
                    </motion.span>
                  ) : (
                    <Plus size={13} className="opt-hint" />
                  )}
                </motion.li>
              );
            })}
            {canAddCustom &&
              !filtered.some(
                (o) => (typeof o === "string" ? o : o.label).toLowerCase() === query.trim().toLowerCase()
              ) && (
                <motion.li
                  role="option"
                  aria-selected={false}
                  whileTap={{ scale: 0.985 }}
                  className="themed-dropdown-option is-create"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    addValue(query);
                  }}
                >
                  <span className="opt-label">Add &ldquo;{query.trim()}&rdquo;</span>
                  <Plus size={14} className="opt-check" />
                </motion.li>
              )}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}

/**
 * Grouped, searchable Topic Recommender combobox for the AI Tutor scope bar.
 * Shows: (1) Recommended for you (real weak/needs-review topics),
 *        (2) Catalog topics for the selected subject,
 *        (3) Custom free-text topic option ("Use '<query>'").
 */
export function TopicRecommenderCombobox({
  id,
  value = "",
  onSelectTopic,
  recommended = [],
  catalogTopics = [],
  loading = false,
  error = "",
  placeholder = "Topic (optional) — e.g. Recursion",
  placement = "up",
  ariaLabel = "Scope to topic",
  subjectLabel = "",
}) {
  const [open, setOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(-1);
  const wrapRef = useRef(null);
  const inputRef = useRef(null);
  const listId = useId();

  const q = value.trim().toLowerCase();

  const filteredRec = useMemo(() => {
    return recommended.filter(
      (t) => !q || `${t.label} ${t.hint || ""}`.toLowerCase().includes(q)
    );
  }, [recommended, q]);

  const filteredCatalog = useMemo(() => {
    const recLabels = new Set(filteredRec.map((r) => r.label.toLowerCase()));
    return catalogTopics.filter((t) => {
      if (recLabels.has(t.label.toLowerCase())) return false;
      return !q || `${t.label} ${t.hint || ""}`.toLowerCase().includes(q);
    });
  }, [catalogTopics, filteredRec, q]);

  const exactMatch =
    q.length > 0 &&
    [...filteredRec, ...filteredCatalog].some((t) => t.label.toLowerCase() === q);

  const showCustom = q.length > 0 && !exactMatch;

  const flatItems = useMemo(() => {
    const list = [];
    filteredRec.forEach((item) => list.push({ group: "rec", ...item }));
    filteredCatalog.forEach((item) => list.push({ group: "cat", ...item }));
    if (showCustom) {
      const slug = value
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
      list.push({
        group: "custom",
        id: slug ? `custom:${slug}` : "custom:topic",
        label: value.trim(),
        isCustom: true,
      });
    }
    return list;
  }, [filteredRec, filteredCatalog, showCustom, value]);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function commit(item) {
    if (!item) return;
    onSelectTopic?.({ topic: item.label, topicId: item.id || "" });
    setOpen(false);
  }

  function handleKeyDown(e) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        setActiveIdx(0);
      } else {
        setActiveIdx((i) => Math.min(Math.max(flatItems.length - 1, 0), i + 1));
      }
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIdx((i) => Math.max(0, i - 1));
    } else if (e.key === "Enter" && open) {
      e.preventDefault();
      if (activeIdx >= 0 && flatItems[activeIdx]) {
        commit(flatItems[activeIdx]);
      } else if (value.trim()) {
        const slug = value
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "");
        onSelectTopic?.({ topic: value.trim(), topicId: slug ? `custom:${slug}` : "" });
        setOpen(false);
      }
    } else if (e.key === "Tab") {
      setOpen(false);
    }
  }

  let runningIdx = 0;

  return (
    <div ref={wrapRef} className={`themed-select is-compact ${open ? "is-open" : ""}`} style={{ flex: 1, minWidth: 150 }}>
      <div className="combo-input-wrap">
        <Search size={13} className="combo-leading-icon" aria-hidden="true" />
        <input
          ref={inputRef}
          id={id}
          type="text"
          role="combobox"
          autoComplete="off"
          aria-label={ariaLabel}
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          aria-autocomplete="list"
          maxLength={120}
          placeholder={placeholder}
          value={value}
          onFocus={() => {
            setOpen(true);
            setActiveIdx(-1);
          }}
          onClick={() => {
            if (!open) setOpen(true);
          }}
          onChange={(e) => {
            const v = e.target.value;
            onSelectTopic?.({ topic: v, topicId: "" });
            if (!open) setOpen(true);
            setActiveIdx(-1);
          }}
          onKeyDown={handleKeyDown}
        />
        {value ? (
          <button
            type="button"
            className="combo-clear-btn"
            aria-label="Clear topic"
            onMouseDown={(e) => {
              e.preventDefault();
              onSelectTopic?.({ topic: "", topicId: "" });
              inputRef.current?.focus();
            }}
          >
            <X size={13} />
          </button>
        ) : (
          <ChevronDown size={14} className={`combo-trailing-icon ${open ? "rot" : ""}`} aria-hidden="true" />
        )}
      </div>

      <AnimatePresence>
        {open && (
          <>
            <div className="themed-dropdown-scrim" onMouseDown={() => setOpen(false)} />
            <motion.ul
              id={listId}
              role="listbox"
              aria-label="Topic recommendations"
              className={`themed-dropdown-menu topic-recommender-menu ${placement === "up" ? "is-up" : ""}`}
              style={{ transformOrigin: placement === "up" ? "bottom center" : "top center" }}
              {...menuMotion}
            >
              {loading && (
                <li className="themed-dropdown-empty">Loading topic recommendations…</li>
              )}

              {error && (
                <li className="themed-dropdown-note" role="status">
                  {error} You can still type any custom topic.
                </li>
              )}

              {!loading && filteredRec.length > 0 && (
                <>
                  <li className="themed-dropdown-group-label" role="presentation">
                    Recommended for you
                  </li>
                  {filteredRec.map((item) => {
                    const idx = runningIdx++;
                    const isSel = value.trim().toLowerCase() === item.label.toLowerCase();
                    return (
                      <li
                        key={`rec-${item.id || item.label}`}
                        role="option"
                        aria-selected={isSel}
                        className={`themed-dropdown-option ${isSel ? "selected" : ""} ${idx === activeIdx ? "active" : ""}`}
                        onMouseEnter={() => setActiveIdx(idx)}
                        onMouseDown={(e) => {
                          e.preventDefault();
                          commit(item);
                        }}
                      >
                        <span className="opt-label">
                          {item.label}
                          {item.hint && <small className="opt-hint">{item.hint}</small>}
                        </span>
                        {typeof item.scorePct === "number" && (
                          <span className={`tag ${item.scorePct < 60 ? "red" : "amber"}`} style={{ flex: "none" }}>
                            {item.scorePct}%
                          </span>
                        )}
                      </li>
                    );
                  })}
                </>
              )}

              {!loading && filteredRec.length === 0 && recommended.length === 0 && !q && (
                <li className="themed-dropdown-note" role="status">
                  Take a quiz to unlock personalized weak-topic recommendations.
                </li>
              )}

              {!loading && filteredCatalog.length > 0 && (
                <>
                  <li className="themed-dropdown-group-label" role="presentation">
                    {subjectLabel ? `${subjectLabel} topics` : "Catalog topics"}
                  </li>
                  {filteredCatalog.map((item) => {
                    const idx = runningIdx++;
                    const isSel = value.trim().toLowerCase() === item.label.toLowerCase();
                    return (
                      <li
                        key={`cat-${item.id || item.label}`}
                        role="option"
                        aria-selected={isSel}
                        className={`themed-dropdown-option ${isSel ? "selected" : ""} ${idx === activeIdx ? "active" : ""}`}
                        onMouseEnter={() => setActiveIdx(idx)}
                        onMouseDown={(e) => {
                          e.preventDefault();
                          commit(item);
                        }}
                      >
                        <span className="opt-label">
                          {item.label}
                          {item.hint && <small className="opt-hint">{item.hint}</small>}
                        </span>
                        {isSel && <Check size={14} className="opt-check" />}
                      </li>
                    );
                  })}
                </>
              )}

              {showCustom && (() => {
                const idx = runningIdx++;
                const slug = value
                  .trim()
                  .toLowerCase()
                  .replace(/[^a-z0-9]+/g, "-")
                  .replace(/^-|-$/g, "");
                const customItem = {
                  id: slug ? `custom:${slug}` : "custom:topic",
                  label: value.trim(),
                };
                return (
                  <li
                    role="option"
                    aria-selected={false}
                    className={`themed-dropdown-option is-create ${idx === activeIdx ? "active" : ""}`}
                    onMouseEnter={() => setActiveIdx(idx)}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      commit(customItem);
                    }}
                  >
                    <span className="opt-label">Use &ldquo;{value.trim()}&rdquo;</span>
                    <Plus size={14} className="opt-check" />
                  </li>
                );
              })()}

              {!loading && flatItems.length === 0 && (
                <li className="themed-dropdown-empty">Type any topic to scope the tutor.</li>
              )}
            </motion.ul>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
