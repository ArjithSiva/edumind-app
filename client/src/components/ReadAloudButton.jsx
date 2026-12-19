import { Volume2, Square } from "lucide-react";
import { useSpeech } from "../hooks/useSpeech";
import { markdownToSpeech } from "@edumind/shared/voice";

export function ReadAloudButton({ text, label = "Read aloud", className = "btn ghost sm" }) {
  const { supported, speaking, speak, stop } = useSpeech();

  if (!supported || !text) return null;

  const toggle = () => {
    if (speaking) {
      stop();
    } else {
      const spoken = markdownToSpeech(String(text));
      if (spoken) speak(spoken);
    }
  };

  return (
    <button
      type="button"
      className={className}
      onClick={toggle}
      aria-label={speaking ? "Stop reading aloud" : label}
      title={speaking ? "Stop reading" : label}
    >
      {speaking ? <><Square size={12} /> Stop</> : <><Volume2 size={13} /> {label}</>}
    </button>
  );
}
