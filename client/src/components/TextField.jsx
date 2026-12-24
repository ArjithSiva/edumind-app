import { forwardRef } from "react";
import { isInstalledApp } from "../lib/pwaNative";

/**
 * A one-line text box. On the website it is a normal <input>. In the installed app it
 * is a one-row <textarea>, because Chrome on Android shows its password / card /
 * address bar above the keyboard for inputs but not for textareas, and ignores
 * autocomplete="off". Do not use it for passwords or sign-in email.
 */
export const TextField = forwardRef(function TextField(
  { type = "text", className = "", onChange, onKeyDown, onBlur, inputMode, ...props },
  ref
) {
  if (!isInstalledApp()) {
    return <input ref={ref} type={type} className={className || undefined} inputMode={inputMode}
      onChange={onChange} onKeyDown={onKeyDown} onBlur={onBlur} {...props} />;
  }

  const numeric = type === "number";

  function change(e) {
    const el = e.target;
    let v = el.value.replace(/[\r\n]+/g, " ");
    if (numeric) {
      v = v.replace(/[^\d.-]/g, "");
      if (props.max !== undefined && Number(v) > Number(props.max)) v = String(props.max);
    }
    if (v !== el.value) el.value = v;
    onChange?.(e);
  }

  function keyDown(e) {
    onKeyDown?.(e);
    if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
    const handled = e.defaultPrevented;
    e.preventDefault(); // never add a new line
    if (!handled) e.currentTarget.form?.requestSubmit();
  }

  function blur(e) {
    // Inputs enforce `min` themselves; a textarea does not.
    const el = e.target;
    if (numeric && props.min !== undefined && el.value !== "" && Number(el.value) < Number(props.min)) {
      el.value = String(props.min);
      onChange?.(e);
    }
    onBlur?.(e);
  }

  return (
    <textarea ref={ref} rows={1} wrap="off" className={`pwa-field ${className}`.trim()}
      inputMode={inputMode || (numeric ? "decimal" : type === "search" ? "search" : type === "email" ? "email" : undefined)}
      enterKeyHint={type === "search" ? "search" : "done"}
      onChange={change} onKeyDown={keyDown} onBlur={blur} {...props} />
  );
});
