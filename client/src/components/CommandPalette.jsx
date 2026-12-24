import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAutoAnimate } from "@formkit/auto-animate/react";
import { Search, Moon, Sun, MessageSquarePlus, HelpCircle, ArrowRight } from "lucide-react";
import { useTheme } from "../context/ThemeContext";
import { useAuth } from "../context/AuthContext";
import { buildNavCommands } from "../config/navConfig";
import { TextField } from "./TextField";

export function CommandPalette({ open, onClose }) {
  const dialogRef = useRef(null);
  const panelRef = useRef(null);
  const inputRef = useRef(null);
  const [query, setQuery] = useState("");
  const [activeIdx, setActiveIdx] = useState(0);
  const navigate = useNavigate();
  const { isDark, toggle } = useTheme();
  const { user } = useAuth();
  const [listRef, enableAnimations] = useAutoAnimate({ duration: 150 });

  useEffect(() => {
    enableAnimations(!user?.accessibility?.reducedMotion);
  }, [enableAnimations, user?.accessibility?.reducedMotion]);

  const commands = useMemo(() => {
    const actions = [
      { id: "act-new-chat", label: "Start new AI Tutor chat", group: "Actions", icon: MessageSquarePlus, run: () => navigate("/tutor") },
      { id: "act-start-quiz", label: "Start a new Quiz", group: "Actions", icon: HelpCircle, run: () => navigate("/practice?tab=quiz") },
      { id: "act-theme", label: isDark ? "Switch to Light theme" : "Switch to Dark theme", group: "Actions", icon: isDark ? Sun : Moon, run: () => toggle() },
    ];
    const all = [...actions, ...buildNavCommands(Boolean(user?.isAdmin))];
    const q = query.trim().toLowerCase();
    if (!q) return all;
    return all.filter((c) => c.label.toLowerCase().includes(q) || c.group.toLowerCase().includes(q));
  }, [query, isDark, toggle, navigate, user?.isAdmin]);

  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    if (open && !el.open) {
      setQuery("");
      setActiveIdx(0);
      el.showModal();
      setTimeout(() => inputRef.current?.focus(), 0);
    } else if (!open && el.open) {
      el.close();
    }
  }, [open]);

  const handleClose = () => {
    if (dialogRef.current) dialogRef.current.returnValue = "";
    onClose?.();
  };

  const runCommand = (cmd) => {
    handleClose();
    if (cmd.run) cmd.run();
    else if (cmd.to) navigate(cmd.to);
  };

  const onKeyDown = (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIdx((i) => Math.min(commands.length - 1, i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIdx((i) => Math.max(0, i - 1));
    } else if (e.key === "Enter" && commands[activeIdx]) {
      e.preventDefault();
      runCommand(commands[activeIdx]);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className="cmd-dialog"
      aria-labelledby="cmd-palette-title"
      onClose={handleClose}
      onMouseDown={(e) => {
        if (panelRef.current && !panelRef.current.contains(e.target)) {
          handleClose();
        }
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) {
          handleClose();
        }
      }}
    >
      <div ref={panelRef} className="cmd-panel">
      <div className="cmd-head">
        <Search size={16} className="muted" />
        <TextField
          ref={inputRef}
          id="cmd-palette-title"
          type="search"
          className="cmd-input"
          placeholder="Type a command or page…"
          aria-label="Command palette search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActiveIdx(0);
          }}
          onKeyDown={onKeyDown}
          autoFocus
        />
        <button type="button" className="btn ghost sm" onClick={handleClose}>
          Esc
        </button>
      </div>
      <div ref={listRef} className="cmd-list" role="listbox" aria-label="Commands">
        {commands.length === 0 ? (
          <div className="muted" style={{ padding: 16, fontSize: 13 }}>No matching commands.</div>
        ) : (
          commands.map((cmd, idx) => {
            const Icon = cmd.icon || ArrowRight;
            return (
              <button
                key={cmd.id}
                type="button"
                role="option"
                aria-selected={idx === activeIdx}
                className={`cmd-item ${idx === activeIdx ? "active" : ""}`}
                onClick={() => runCommand(cmd)}
              >
                <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                  <Icon size={14} />
                  <span>{cmd.label}</span>
                </span>
                <span className="cmd-group">{cmd.group}</span>
              </button>
            );
          })
        )}
      </div>
      </div>
    </dialog>
  );
}
