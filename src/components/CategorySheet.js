import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { existingCategoryFor, CATEGORY_EXISTS_TAIL } from "../lib/householdCategories";

// THE CATEGORY SHEET (2026-12-20, prompt 11922e9; Dan's ruling): New category and Rename category get their own sheet,
// like New ask. A text field never sits low in a long scrolling sheet: typing happens in its own short sheet with the
// field near the top. (View & filter's inline New category / rename fields sat at the bottom of a long sheet; fitting
// that sheet around the iPhone keyboard failed twice on the real phone, 12-16 and 12-20.)
//
// THE COMPACT CARD (2026-12-20, prompt af624e2; Dan's ruling, like iOS's "New Folder"): the full-height page holding one
// field and one button looked broken on the phone, and a thin band of the page showed between its bottom and the
// keyboard. So New category / Rename open as a short card at the TOP of the screen over a dimmed backdrop:
//   - the backdrop is the app's own scrim (.modal-overlay: the colour, and the helm / wrapbar / toast rules that key off
//     it), z 2000, over the WHOLE frame, keyboard area included, so no page shows in a band. It carries
//     data-op-own-keyboard: useKeyboardLift leaves it alone (fitting a scrim to the visible area is what left the band);
//     the card follows the visual viewport itself (below). A tap on the backdrop is the ✕ (closes, saves nothing).
//   - the card (.modal .op-anchor-top) sits under the safe area (--op-inset-top + 12 px), centred, the other sheets'
//     side margins; its height is its content (no min-height, no filler), never the viewport's. Its top never moves
//     when the keyboard rises: it follows visualViewport.offsetTop (0 unless iOS pans), and its max-height is the
//     visible height, so on a very short screen (landscape, an SE) the middle scrolls and the buttons stay on screen.
//   - top to bottom: the title with the ✕ (SheetClose, as every sheet's), the field, New category's one muted help line,
//     the message line (only when there is one), then Cancel and Create / Save in one row, right-aligned (New item's
//     footer buttons, .modal-cancel / .modal-confirm).
//   - a 180 ms fade and drop-in, none under prefers-reduced-motion.
// Portalled to the app's .phone-frame (else <body>), so it sits over New item (z 100), View & filter (z 1000) or the meal
// sheet whatever opened it, and never inside a scroller (iOS clips a fixed box inside one; MealSheet's field sat in its
// body). Not <body> itself: on a desktop the frame's transform is the containing block that keeps a fixed sheet inside the
// phone frame (the picker that escaped it, 2026-11-28); on a phone .phone-frame is a plain block.
// Focus: the field on open; back to what opened it on close (SheetClose does it, and so does the card).
//
// One field (no visible label: the title says what it is; aria-label "Category", no "name" anywhere for iOS's
// AutoFill Contact to read), placeholder "e.g. Boat Stores", autocomplete / autocorrect off, autocapitalize words,
// 40 characters (the table's limit). Focused on open (the tap that opens it is the gesture iOS needs), so the keyboard
// rises; Rename opens with the current name selected. Create / Save waits for a name (Rename: a changed one). The
// message line, under the field, says what stopped it and clears as you type:
//   - a built-in category's name: the red BUILT_IN line (the host's isBuiltIn);
//   - a name the household already has (ignoring case and spaces): the calm "{name} already exists." (the stored
//     spelling, as visible text in .op-name, never in an attribute); a rename to its own name in another case is fine;
//   - whatever the host's onSubmit answers ({ ok: false, line: { kind: "error" | "calm", text } }): the offline notice,
//     a server refusal.
// On { ok: true } the host closes the card (and takes the person back where they were).
export const CATEGORY_MAX = 40;
export const portalHost = () => document.querySelector(".phone-frame") || document.body;
export const CATEGORY_PLACEHOLDER = "e.g. Boat Stores";
export const CATEGORY_SHEET_COPY = {
  new: { title: "New category", button: "Create", busy: "Creating…", help: "A shelf of your own, for things that don't fit the usual aisles." },
  rename: { title: "Rename category", button: "Save", busy: "Saving…", help: null },
};

// What stops a submit before the host is asked, or null. names: the household's category names (raw).
export function categorySheetProblem(text, { mode = "new", initial = "", names = [], isBuiltIn = () => false } = {}) {
  const t = String(text ?? "").trim();
  if (!t) return { kind: "empty" };
  if (mode === "rename" && t === String(initial).trim()) return { kind: "unchanged" };
  if (isBuiltIn(t)) return { kind: "builtIn" };
  const others = mode === "rename" ? names.filter((n) => n !== initial) : names;
  const same = existingCategoryFor(t, others);
  if (same) return { kind: "exists", name: same };
  return null;
}

const CSS = `
.modal-overlay.op-cat-scrim { z-index: 2000; overflow: hidden; align-items: flex-start;
  padding: calc(var(--op-inset-top, 0px) + 12px) 20px 0; animation: op-cat-fade 180ms ease-out; }
.modal-overlay.op-cat-scrim > .modal.op-cat-sheet { display: flex; flex-direction: column; margin: 0 auto auto; padding: 18px 20px 16px;
  height: auto; min-height: 0; overflow: hidden; box-sizing: border-box; animation: op-cat-drop 180ms ease-out; }
.op-cat-sheet h2 { margin-bottom: 14px; }
.op-cat-sheet-body { flex: 0 1 auto; min-height: 0; overflow-y: auto; overscroll-behavior: contain; }
.op-cat-sheet-field { display: block; width: 100%; box-sizing: border-box; }
.op-cat-sheet-help { margin-top: 8px; font: 400 calc(13px * var(--op-text-scale, 1)) 'Lato', sans-serif; color: #8a7a60; }
.op-cat-sheet-line { margin-top: 8px; font: 400 calc(14px * var(--op-text-scale, 1)) 'Lato', sans-serif; color: #6E5A4A; overflow-wrap: anywhere; }
.op-cat-sheet-line.is-error { color: #C0392B; }
.op-cat-sheet-btns { flex: none; display: flex; gap: 10px; justify-content: flex-end; padding-top: 16px; }
@keyframes op-cat-fade { from { opacity: 0; } to { opacity: 1; } }
@keyframes op-cat-drop { from { opacity: 0; transform: translateY(-10px); } to { opacity: 1; transform: none; } }
@media (prefers-reduced-motion: reduce) { .modal-overlay.op-cat-scrim, .modal-overlay.op-cat-scrim > .modal.op-cat-sheet { animation: none; } }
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

export function CategorySheet({ mode = "new", initial = "", names = [], isBuiltIn, builtInLine, closeButton, onClose, onSubmit }) {
  const copy = CATEGORY_SHEET_COPY[mode] || CATEGORY_SHEET_COPY.new;
  const [text, setText] = useState(mode === "rename" ? initial : "");
  const [line, setLine] = useState(null);   // { kind: "error" | "calm", text } | { kind: "exists", name }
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
  // keyboard. Rename: the current name selected, so typing replaces it.
  useEffect(() => {
    const f = field.current;
    if (!f) return;
    try { f.focus({ preventScroll: true }); if (mode === "rename") f.select(); } catch (e) { /* old engines */ }
  }, [mode]);

  const problem = categorySheetProblem(text, { mode, initial, names, isBuiltIn });
  const blocked = busy || (problem && (problem.kind === "empty" || problem.kind === "unchanged"));

  const submit = async () => {
    if (busy) return;
    const p = categorySheetProblem(text, { mode, initial, names, isBuiltIn });
    if (p && (p.kind === "empty" || p.kind === "unchanged")) return;
    if (p && p.kind === "builtIn") { setLine({ kind: "error", text: builtInLine }); return; }
    if (p && p.kind === "exists") { setLine({ kind: "exists", name: p.name }); return; }
    setLine(null);
    setBusy(true);
    let r = null;
    try { r = await onSubmit(text.trim()); } catch (e) { r = { ok: false, line: null }; }
    if (!live.current) return;   // the host closed the card
    setBusy(false);
    if (r && !r.ok && r.line) setLine(r.line);
  };

  const titleId = `op-cat-sheet-title-${mode}`;
  const helpId = "op-cat-sheet-help";
  const lineId = "op-cat-sheet-line";
  const lineNode = !line ? null
    : line.kind === "exists"
      ? <div id={lineId} className="op-cat-sheet-line" role="status"><span className="op-name">{line.name}</span>{CATEGORY_EXISTS_TAIL}</div>
      : <div id={lineId} className={`op-cat-sheet-line${line.kind === "error" ? " is-error" : ""}`} role={line.kind === "error" ? "alert" : "status"}>{line.text}</div>;
  const describedBy = [copy.help ? helpId : null, line ? lineId : null].filter(Boolean).join(" ") || undefined;
  // The card's top: under the safe area (the scrim's padding), plus any pan iOS makes; its cap: the visible area.
  const cardStyle = area
    ? { marginTop: `${area.top}px`, maxHeight: `calc(min(var(--op-frame-h, 100dvh), ${area.height}px) - var(--op-inset-top, 0px) - 24px)` }
    : { maxHeight: "calc(var(--op-frame-h, 100dvh) - var(--op-inset-top, 0px) - 24px)" };

  return createPortal(
    <div className="modal-overlay op-cat-scrim" data-op-own-keyboard=""
      onPointerDown={(e) => { downOnScrim.current = e.target === e.currentTarget; }}
      onClick={(e) => { if (e.target === e.currentTarget && downOnScrim.current !== false) onClose(); downOnScrim.current = null; }}
      onKeyDown={(e) => { if (e.key === "Escape") onClose(); }}>
      <div className="modal op-anchor-top op-cat-sheet" role="dialog" aria-modal="true" aria-labelledby={titleId} style={cardStyle}>
        {closeButton}
        <h2 id={titleId}>{copy.title}</h2>
        <div className="op-cat-sheet-body">
          <input ref={field} className="modal-input op-cat-sheet-field" type="text" aria-label="Category"
            placeholder={CATEGORY_PLACEHOLDER} value={text} maxLength={CATEGORY_MAX} autoFocus
            autoComplete="off" autoCorrect="off" autoCapitalize="words" spellCheck={false} enterKeyHint="done"
            aria-describedby={describedBy}
            onChange={(e) => { setText(e.target.value); setLine(null); }}
            onKeyDown={(e) => { if (e.key === "Enter") submit(); }} />
          {copy.help && <div id={helpId} className="op-cat-sheet-help">{copy.help}</div>}
          {lineNode}
        </div>
        <div className="op-cat-sheet-btns">
          <button type="button" className="modal-cancel op-cat-sheet-cancel" onClick={onClose}>Cancel</button>
          <button type="button" className="modal-confirm op-cat-sheet-go" disabled={!!blocked}
            style={{ opacity: blocked && !busy ? 0.5 : 1 }} onClick={submit}>{busy ? copy.busy : copy.button}</button>
        </div>
      </div>
      <style>{CSS}</style>
    </div>,
    portalHost()
  );
}

export default CategorySheet;
