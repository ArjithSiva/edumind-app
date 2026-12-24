import { useEffect, useRef } from "react";

/** Themed confirm step for destructive actions. Open while `open` is true. */
export function ConfirmDialog({ open, title, text, confirmLabel = "Delete", onConfirm, onClose }) {
  const ref = useRef(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog ref={ref} className="cmd-dialog" aria-label={title} onClose={onClose}>
      <div style={{ padding: 20 }}>
        <h1 style={{ fontSize: 17, margin: "0 0 8px" }}>{title}</h1>
        <p className="muted" style={{ fontSize: 13, margin: "0 0 18px" }}>{text}</p>
        <div className="row" style={{ justifyContent: "flex-end", gap: 8 }}>
          <button type="button" className="btn ghost sm" autoFocus onClick={onClose}>Cancel</button>
          <button type="button" className="btn danger sm" onClick={onConfirm}>{confirmLabel}</button>
        </div>
      </div>
    </dialog>
  );
}
