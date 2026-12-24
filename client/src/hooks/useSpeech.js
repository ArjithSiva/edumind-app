import { useState, useEffect, useCallback } from "react";
import { markdownToSpeech } from "@edumind/shared/voice";
import { safeLocal } from "../lib/safeStorage";

const VOICE_KEY = "edumind_tts_voice";
const RATE_KEY = "edumind_tts_rate";

/**
 * Browser speechSynthesis hook with voice availability check, speed control,
 * and markdown->speech prose transformation (Phase 7V.5, 7V.6).
 */
export function useSpeech({ lang = "en" } = {}) {
  const supported = typeof window !== "undefined" && "speechSynthesis" in window;
  const [voices, setVoices] = useState([]);
  const [speaking, setSpeaking] = useState(false);
  const [rate, setRateState] = useState(() => Number(safeLocal.get(RATE_KEY)) || 1);
  const [voiceUri, setVoiceUriState] = useState(() => safeLocal.get(VOICE_KEY) || "");
  const [noVoiceWarning, setNoVoiceWarning] = useState("");

  useEffect(() => {
    if (!supported) return;
    const load = () => {
      const list = window.speechSynthesis.getVoices() || [];
      setVoices(list);
    };
    load();
    window.speechSynthesis.addEventListener?.("voiceschanged", load);
    return () => window.speechSynthesis.removeEventListener?.("voiceschanged", load);
  }, [supported]);

  const setRate = useCallback((r) => {
    const val = Math.min(1.5, Math.max(0.75, Number(r) || 1));
    setRateState(val);
    safeLocal.set(RATE_KEY, val);
  }, []);

  const setVoiceUri = useCallback((uri) => {
    setVoiceUriState(uri);
    safeLocal.set(VOICE_KEY, uri);
  }, []);

  const stop = useCallback(() => {
    if (!supported) return;
    window.speechSynthesis.cancel();
    setSpeaking(false);
  }, [supported]);

  const speak = useCallback(
    (markdownText, { onEnd } = {}) => {
      if (!supported) return;
      const clean = markdownToSpeech(markdownText);
      if (!clean) return;

      window.speechSynthesis.cancel();
      setNoVoiceWarning("");

      const prefix = lang.slice(0, 2).toLowerCase();
      const matching = voices.filter((v) => v.lang.toLowerCase().startsWith(prefix));
      if (voices.length > 0 && matching.length === 0) {
        setNoVoiceWarning(`No ${lang} voice installed on this device — staying in text.`);
        onEnd?.();
        return;
      }

      const utter = new SpeechSynthesisUtterance(clean);
      utter.rate = rate;
      const chosen = voices.find((v) => v.voiceURI === voiceUri) || matching[0];
      if (chosen) utter.voice = chosen;

      utter.onstart = () => setSpeaking(true);
      utter.onend = () => {
        setSpeaking(false);
        onEnd?.();
      };
      utter.onerror = () => {
        setSpeaking(false);
        onEnd?.();
      };

      window.speechSynthesis.speak(utter);
    },
    [supported, lang, voices, rate, voiceUri]
  );

  useEffect(() => () => { if (supported) window.speechSynthesis.cancel(); }, [supported]);

  return {
    supported,
    voices,
    speaking,
    rate,
    setRate,
    voiceUri,
    setVoiceUri,
    noVoiceWarning,
    speak,
    stop,
  };
}
