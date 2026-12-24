import { useEffect, useRef, useState } from "react";
import { Play, Pause, RotateCcw, Timer, CheckCircle2 } from "lucide-react";
import { api } from "../api";

const PRESETS = [
  { label: "25 min Focus", minutes: 25 },
  { label: "15 min Sprint", minutes: 15 },
  { label: "5 min Break", minutes: 5, isBreak: true },
];

export function FocusTimer({ onLogged }) {
  const [presetIdx, setPresetIdx] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(PRESETS[0].minutes * 60);
  const [running, setRunning] = useState(false);
  const [status, setStatus] = useState("");
  const intervalRef = useRef(null);

  const activePreset = PRESETS[presetIdx];

  const secondsLeftRef = useRef(secondsLeft);
  secondsLeftRef.current = secondsLeft;
  const completeRef = useRef(() => {});
  const runIdRef = useRef("");

  // Count down from an end timestamp so background-tab throttling can't make the timer drift,
  // and fire the completion side effect exactly once, outside any state updater.
  useEffect(() => {
    if (!running) return undefined;
    const endAt = Date.now() + secondsLeftRef.current * 1000;
    const id = setInterval(() => {
      const left = Math.max(0, Math.ceil((endAt - Date.now()) / 1000));
      setSecondsLeft(left);
      if (left <= 0) {
        clearInterval(id);
        setRunning(false);
        completeRef.current();
      }
    }, 500);
    return () => clearInterval(id);
  }, [running]);

  const toggleRunning = () => {
    if (!running) {
      if (secondsLeftRef.current <= 0) {
        secondsLeftRef.current = activePreset.minutes * 60;
        setSecondsLeft(secondsLeftRef.current);
      }
      runIdRef.current = `${Date.now()}`;
      setStatus("");
    }
    setRunning((r) => !r);
  };

  const handleComplete = async () => {
    if (activePreset.isBreak) {
      setStatus("Break finished! Ready for another focus block.");
      return;
    }
    try {
      await api.post("/api/focus/complete", {
        minutes: activePreset.minutes,
        subjectId: "general",
        idemKey: `focus:${runIdRef.current || Date.now()}`,
      });
      setStatus(`Logged ${activePreset.minutes} study minutes & earned XP!`);
      onLogged?.();
    } catch {
      setStatus("Timer finished (could not sync — check connection).");
    }
  };

  completeRef.current = handleComplete;

  const selectPreset = (idx) => {
    setRunning(false);
    setPresetIdx(idx);
    setSecondsLeft(PRESETS[idx].minutes * 60);
    setStatus("");
  };

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const secs = String(secondsLeft % 60).padStart(2, "0");

  return (
    <div className="card pad">
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 8, fontWeight: 700, fontSize: 14 }}>
          <Timer size={16} /> Focus Timer
        </span>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {PRESETS.map((p, idx) => (
            <button
              key={p.label}
              type="button"
              className={`btn sm ${idx === presetIdx ? "primary" : "ghost"}`}
              onClick={() => selectPreset(idx)}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 14, gap: 12, flexWrap: "wrap" }}>
        <div style={{ fontSize: 32, fontWeight: 800, fontVariantNumeric: "tabular-nums", letterSpacing: 1 }}>
          {mins}:{secs}
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button
            type="button"
            className="btn primary sm"
            onClick={toggleRunning}
          >
            {running ? <><Pause size={14} /> Pause</> : <><Play size={14} /> Start</>}
          </button>
          <button
            type="button"
            className="btn ghost sm"
            onClick={() => {
              setRunning(false);
              setSecondsLeft(activePreset.minutes * 60);
              setStatus("");
            }}
            aria-label="Reset timer"
          >
            <RotateCcw size={14} />
          </button>
        </div>
      </div>

      {status && (
        <div style={{ marginTop: 10, fontSize: 12, display: "flex", alignItems: "center", gap: 6, color: "var(--green, #16a34a)" }}>
          <CheckCircle2 size={14} /> {status}
        </div>
      )}
    </div>
  );
}
