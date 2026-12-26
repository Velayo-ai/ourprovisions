import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

// THE FIELD CARD: one short field typed in a compact card at the top of the screen over a dimmed backdrop, like iOS's
// "New Folder". Dan's rule (2026-12-20): a text field never sits low in a long scrolling sheet. Used by New category /
// Rename category (CategorySheet, prompt af624e2) and New place (PlaceCard, prompt 23093b7); its shell was
// CategorySheet's until 2026-12-21.
//   - the backdrop is the app's own scrim (.modal-overlay: the colour, and the helm / wrapbar / toast rules that key off
//     it), z 2000, over the WHOLE frame, keyboard area included, so no page shows in a band. It carries
//     data-op-own-keyboard: useKeyboardLift leaves it alone; the card follows the visual viewport itself (below). A tap
//     on the backdrop is the ✕ (closes, saves nothing); a press that starts in the field doesn't count.
//   - the card (.modal .op-anchor-top) sits under the safe area (--op-inset-top + 12 px), centred, the other sheets'
//     side margins; its height is its content, never the viewport's. Its top never moves when the keyboard rises: it
//     follows visualViewport.offsetTop (0 unless iOS pans), and its max-height is the visible height, so on a very short
//     screen (landscape, an SE) the middle scrolls and the buttons stay on screen.
//   - top to bottom: the title with the ✕ (closeButton: SheetClose, as every sheet's), the field, an optional muted help
//     line, the message line (only when there is one), then Cancel and the primary in one row, right-aligned (New item's
//     footer buttons, .modal-cancel / .modal-confirm).
//   - a 180 ms fade and drop-in, none under prefers-reduced-motion.
// Portalled to the app's .phone-frame (else <body>), so it sits over whatever opened it (New item z 100, View & filter
// and Places z 1000, the meal sheet), and never inside a scroller (iOS clips a fixed box inside one). Not <body> itself:
// on a desktop the frame's transform is the containing block that keeps a fixed sheet inside the phone frame.
// Focus: the field on open (the tap that opens it is the gesture iOS needs, so the keyboard rises; selectOnOpen selects
// what is there); back to what opened it on close.
// The field: no visible label (the title says what it is), aria-label `label`; never the word "name" in the label or
// the placeholder (iOS's AutoFill Contact reads it and ignores autocomplete="off"); autocomplete / autocorrect off.
// classPrefix names the parts for the walks and tests: {p}-scrim, {p}-sheet, {p}-sheet-body / -field / -help / -line /
// -btns / -cancel / -go; their look is the shared .op-card-* rules.
//   extra: a second, optional field under the first and its lines (Category's typical price); Return in it submits too.
//   check(text) → null, { kind: "empty" | "unchanged" } (the primary waits), or { line } (shown on a tap, nothing sent);
//   onSubmit(text) → { ok: true } (the host closes the card) or { ok: false, line? };
//   a line is { kind: "error" | "calm", text } or { kind: "calm", name, tail } (the name as visible text in .op-name,
//   never in an attribute). The line clears as you type.
export const portalHost = () => document.querySelector(".phone-frame") || document.body;

const CSS = `
.modal-overlay.op-card-scrim { z-index: 2000; overflow: hidden; align-items: flex-start;
  padding: calc(var(--op-inset-top, 0px) + 12px) 20px 0; animation: op-card-fade 180ms ease-out; }
.modal-overlay.op-card-scrim > .modal.op-card { display: flex; flex-direction: column; margin: 0 auto auto; padding: 18px 20px 16px;
  height: auto; min-height: 0; overflow: hidden; box-sizing: border-box; animation: op-card-drop 180ms ease-out; }
.op-card h2 { margin-bottom: 14px; }
.op-card-body { flex: 0 1 auto; min-height: 0; overflow-y: auto; overscroll-behavior: contain; }
.op-card-field { display: block; width: 100%; box-sizing: border-box; }
.op-card-help { margin-top: 8px; font: 400 calc(13px * var(--op-text-scale, 1)) 'Lato', sans-serif; color: #8a7a60; }
.op-card-line { margin-top: 8px; font: 400 calc(14px * var(--op-text-scale, 1)) 'Lato', sans-serif; color: #6E5A4A; overflow-wrap: anywhere; }
.op-card-line.is-error { color: #C0392B; }
.op-card-btns { flex: none; display: flex; gap: 10px; justify-content: flex-end; padding-top: 16px; }
@keyframes op-card-fade { from { opacity: 0; } to { opacity: 1; } }
@keyframes op-card-drop { from { opacity: 0; transform: translateY(-10px); } to { opacity: 1; transform: none; } }
@media (prefers-reduced-motion: reduce) { .modal-overlay.op-card-scrim, .modal-overlay.op-card-scrim > .modal.op-card { animation: none; } }
`;

// The visible area, followed while the card is up: { top, height } (null without the API: the card's CSS cap holds).
function useVisibleArea() {
  const read = () => {
    const vv = typeof window !== "undefined" ? window.visualViewport : null;
    return vv ? { top: Math.max(0, Math.round(vv.offsetTop)), height: Math.round(vv.height) } : null;
  };
  const [area, setArea] = useState(read);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return undefined;
    const on = () => setArea((a) => { const n = read(); return a && n && a.top === n.top && a.height === n.height ? a : n; });
    vv.addEventListener("resize", on);
    vv.addEventListener("scroll", on);
    on();
    return () => { vv.removeEventListener("resize", on); vv.removeEventListener("scroll", on); };
  }, []);
  return area;
}

export function FieldCard({
  classPrefix = "op-card", titleId, title, label, placeholder, initial = "", selectOnOpen = false, maxLength,
  autoCapitalize = "words", help = null, button, busyLabel, check = () => null, closeButton, onClose, onSubmit, extra = null,
}) {
  const p = classPrefix;
  const [text, setText] = useState(initial);
  const [line, setLine] = useState(null);
  const [busy, setBusy] = useState(false);
  const field = useRef(null);
  const live = useRef(true);
  // What opened it, read at the first render (before the ✕ or the field takes the focus); the focus goes back on close.
  const opener = useRef(undefined);
  if (opener.current === undefined) opener.current = typeof document !== "undefined" ? document.activeElement : null;
  const downOnScrim = useRef(false);
  const area = useVisibleArea();
  useEffect(() => () => {
    live.current = false;
    const o = opener.current;
    if (o && o !== document.body && typeof o.focus === "function" && document.contains(o)) {
      try { o.focus({ preventScroll: true }); } catch (e) { /* old engines */ }
    }
  }, []);
  // The field takes the focus on open. Here, not only by autoFocus: the ✕ (SheetClose) focuses itself in its own effect,
  // which runs after autoFocus, and a child's effect runs before its parent's, so this one has the last word. React
  // flushes the effects of a tap's render in the same task, so iOS still counts it as the tap's focus and raises the
  // keyboard.
  useEffect(() => {
    const f = field.current;
    if (!f) return;
    try { f.focus({ preventScroll: true }); if (selectOnOpen) f.select(); } catch (e) { /* old engines */ }
  }, [selectOnOpen]);

  const problem = check(text);
  const blocked = busy || (problem && (problem.kind === "empty" || problem.kind === "unchanged"));

  const submit = async () => {
    if (busy) return;
    const pr = check(text);
    if (pr && (pr.kind === "empty" || pr.kind === "unchanged")) return;
    if (pr && pr.line) { setLine(pr.line); return; }
    setLine(null);
    setBusy(true);
    let r = null;
    try { r = await onSubmit(text.trim()); } catch (e) { r = { ok: false, line: null }; }
    if (!live.current) return;   // the host closed the card
    setBusy(false);
    if (r && !r.ok && r.line) setLine(r.line);
  };

  const helpId = `${p}-sheet-help`;
  const lineId = `${p}-sheet-line`;
  const lineNode = !line ? null
    : line.name !== undefined
      ? <div id={lineId} className={`op-card-line ${p}-sheet-line`} role="status"><span className="op-name">{line.name}</span>{line.tail}</div>
      : <div id={lineId} className={`op-card-line ${p}-sheet-line${line.kind === "error" ? " is-error" : ""}`} role={line.kind === "error" ? "alert" : "status"}>{line.text}</div>;
  const describedBy = [help ? helpId : null, line ? lineId : null].filter(Boolean).join(" ") || undefined;
  // The card's top: under the safe area (the scrim's padding), plus any pan iOS makes; its cap: the visible area.
  const cardStyle = area
    ? { marginTop: `${area.top}px`, maxHeight: `calc(min(var(--op-frame-h, 100dvh), ${area.height}px) - var(--op-inset-top, 0px) - 24px)` }
    : { maxHeight: "calc(var(--op-frame-h, 100dvh) - var(--op-inset-top, 0px) - 24px)" };

  return createPortal(
    <div className={`modal-overlay op-card-scrim ${p}-scrim`} data-op-own-keyboard=""
      onPointerDown={(e) => { downOnScrim.current = e.target === e.currentTarget; }}
      onClick={(e) => { if (e.target === e.currentTarget && downOnScrim.current !== false) onClose(); downOnScrim.current = null; }}
      onKeyDown={(e) => { if (e.key === "Escape") onClose(); }}>
      <div className={`modal op-anchor-top op-card ${p}-sheet`} role="dialog" aria-modal="true" aria-labelledby={titleId} style={cardStyle}>
        {closeButton}
        <h2 id={titleId}>{title}</h2>
        <div className={`op-card-body ${p}-sheet-body`}>
          <input ref={field} className={`modal-input op-card-field ${p}-sheet-field`} type="text" aria-label={label}
            placeholder={placeholder} value={text} maxLength={maxLength} autoFocus
            autoComplete="off" autoCorrect="off" autoCapitalize={autoCapitalize} spellCheck={false} enterKeyHint="done"
            aria-describedby={describedBy}
            onChange={(e) => { setText(e.target.value); setLine(null); }}
            onKeyDown={(e) => { if (e.key === "Enter") submit(); }} />
          {help && <div id={helpId} className={`op-card-help ${p}-sheet-help`}>{help}</div>}
          {lineNode}
          {extra && <div onKeyDown={(e) => { if (e.key === "Enter") submit(); }}>{extra}</div>}
        </div>
        <div className={`op-card-btns ${p}-sheet-btns`}>
          <button type="button" className={`modal-cancel ${p}-sheet-cancel`} onClick={onClose}>Cancel</button>
          <button type="button" className={`modal-confirm ${p}-sheet-go`} disabled={!!blocked}
            style={{ opacity: blocked && !busy ? 0.5 : 1 }} onClick={submit}>{busy ? busyLabel : button}</button>
        </div>
      </div>
      <style>{CSS}</style>
    </div>,
    portalHost()
  );
}

export default FieldCard;
