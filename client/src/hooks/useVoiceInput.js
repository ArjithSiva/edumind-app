import { useState, useRef, useCallback, useEffect } from "react";
import {
  negotiateAudioMime,
  MAX_AUDIO_BYTES,
  MAX_RECORDING_SECONDS,
} from "@edumind/shared/voice";
import { apiUrl } from "../api";

/**
 * Push-to-talk / tap-to-talk + optional silence detection for hands-free mode (Phase 7V.1, 7V.7).
 */
export function useVoiceInput({ onTranscript, silenceStop = false, lang = "en" } = {}) {
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [level, setLevel] = useState(0);
  const [error, setError] = useState("");
  const [elapsedSec, setElapsedSec] = useState(0);

  const recorderRef = useRef(null);
  const streamRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);
  const rafRef = useRef(null);
  const audioCtxRef = useRef(null);
  const cancelledRef = useRef(false);

  const cleanup = useCallback(() => {
    clearInterval(timerRef.current);
    cancelAnimationFrame(rafRef.current);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setLevel(0);
    setElapsedSec(0);
  }, []);

  useEffect(() => cleanup, [cleanup]);

  const stop = useCallback(() => {
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
    setRecording(false);
  }, []);

  const cancel = useCallback(() => {
    cancelledRef.current = true;
    stop();
    cleanup();
  }, [stop, cleanup]);

  const start = useCallback(async () => {
    setError("");
    cancelledRef.current = false;

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError("Microphone recording is not supported in this browser.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const mime = negotiateAudioMime((m) => MediaRecorder.isTypeSupported(m));
      const recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      recorderRef.current = recorder;
      chunksRef.current = [];

      // Level meter + optional silence detection
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        audioCtxRef.current = ctx;
        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        src.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);
        let silenceSince = null;
        const startedAt = Date.now();

        const meter = () => {
          analyser.getByteTimeDomainData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i++) {
            const v = (data[i] - 128) / 128;
            sum += v * v;
          }
          const rms = Math.sqrt(sum / data.length);
          const pct = Math.min(100, Math.round(rms * 350));
          setLevel(pct);

          if (silenceStop && Date.now() - startedAt > 1500) {
            if (rms < 0.015) {
              if (!silenceSince) silenceSince = Date.now();
              else if (Date.now() - silenceSince >= 1200) {
                stop();
                return;
              }
            } else {
              silenceSince = null;
            }
          }
          rafRef.current = requestAnimationFrame(meter);
        };
        rafRef.current = requestAnimationFrame(meter);
      }

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        const chunks = chunksRef.current;
        const chosenMime = recorder.mimeType || mime || "audio/webm";
        cleanup();
        if (cancelledRef.current || chunks.length === 0) return;

        const blob = new Blob(chunks, { type: chosenMime });
        if (blob.size > MAX_AUDIO_BYTES) {
          setError("Recording exceeded 2 MB limit. Try a shorter question.");
          return;
        }

        setTranscribing(true);
        try {
          const resp = await fetch(apiUrl(`/api/voice/transcribe?lang=${encodeURIComponent(lang)}`), {
            method: "POST",
            credentials: "include",
            headers: { "Content-Type": chosenMime.split(";")[0] },
            body: blob,
          });
          const data = await resp.json();
          if (!resp.ok) throw new Error(data.message || "Transcription failed");
          if (data.text) onTranscript?.(data.text);
        } catch (err) {
          setError(err.message || "Could not transcribe audio.");
        } finally {
          setTranscribing(false);
        }
      };

      recorder.start(250);
      setRecording(true);
      const t0 = Date.now();
      timerRef.current = setInterval(() => {
        const sec = Math.floor((Date.now() - t0) / 1000);
        setElapsedSec(sec);
        if (sec >= MAX_RECORDING_SECONDS) stop();
      }, 500);
    } catch (err) {
      cleanup();
      setError(
        err?.name === "NotAllowedError"
          ? "Microphone permission was denied. Enable mic access in your browser settings."
          : "Could not access microphone."
      );
    }
  }, [cleanup, lang, onTranscript, silenceStop, stop]);

  const browserDictationSupported =
    typeof window !== "undefined" &&
    Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);

  const startBrowserDictation = useCallback(() => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return;
    setError("");
    const rec = new SR();
    rec.lang = lang === "ta" ? "ta-IN" : "en-US";
    rec.interimResults = false;
    rec.onresult = (e) => {
      const text = e.results?.[0]?.[0]?.transcript;
      if (text) onTranscript?.(text);
    };
    rec.onerror = () => setError("Browser dictation failed.");
    rec.start();
  }, [lang, onTranscript]);

  return {
    recording,
    transcribing,
    level,
    elapsedSec,
    error,
    start,
    stop,
    cancel,
    browserDictationSupported,
    startBrowserDictation,
  };
}
