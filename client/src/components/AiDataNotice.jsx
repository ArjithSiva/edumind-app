import { ShieldAlert } from "lucide-react";

/**
 * Honest disclosure explaining how prompts, voice, and uploads are sent to
 * external AI providers and how learners can export or delete their data.
 */
export function AiDataNotice({ compact = false }) {
  if (compact) {
    return (
      <div
        className="ai-data-notice"
        style={{
          display: "flex",
          alignItems: "flex-start",
          gap: 10,
          padding: "9px 12px",
          borderRadius: 10,
          background: "var(--surface-2)",
          border: "1px solid var(--line)",
          fontSize: 12,
          color: "var(--muted)",
          lineHeight: 1.5,
        }}
      >
        <ShieldAlert size={15} style={{ display: "block", flexShrink: 0, marginTop: 1.5, color: "var(--amber)" }} />
        <span style={{ minWidth: 0, flex: 1 }}>
          Prompts, voice audio (never stored), and uploaded notes are processed by external AI providers (Groq/Gemini). Avoid sharing sensitive IDs or confidential documents.
        </span>
      </div>
    );
  }

  return (
    <div className="stack" style={{ gap: 8, fontSize: 13, lineHeight: 1.6, color: "var(--text-2)" }}>
      <p style={{ margin: 0 }}>
        EduMind AI sends your prompts, chat messages, voice recordings (transcribed via Groq Whisper and never stored on our servers), and uploaded PDFs/images (processed for text extraction/OCR) to external AI providers such as <strong>Groq</strong> and <strong>Google Gemini</strong>.
      </p>
      <p style={{ margin: 0 }}>
        Free-tier provider APIs may retain or process submitted content under their own provider terms. Please do <strong>not</strong> enter passwords, government IDs, financial info, or confidential documents.
      </p>
      <p className="muted" style={{ margin: 0, fontSize: 12.5 }}>
        You can export all of your EduMind data as JSON or permanently delete your account and stored assets anytime from <strong>Settings → Account &amp; Security</strong>.
      </p>
    </div>
  );
}
