import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ASK_EDITOR_CSS } from "./AskScreen";
import { existingCategoryFor, CATEGORY_EXISTS_TAIL } from "../lib/householdCategories";

// THE CATEGORY SHEET (2026-12-20, prompt 11922e9; Dan's ruling): New category and Rename category get their own sheet,
// like New ask. A text field never sits low in a long scrolling sheet: typing happens in its own short sheet with the
// field near the top. (View & filter's inline New category / rename fields sat at the bottom of a long sheet; fitting
// that sheet around the iPhone keyboard failed twice on the real phone, 12-16 and 12-20.)
//
// THE SAME SHELL AND KEYBOARD HANDLING AS NEW ASK: AskScreen's full-screen layer (.ask-editor: fixed, inset 0, the
// frame's height, z 2000, its own .ask-editor-head with the ✕ and the title under the safe-area inset, and
// .ask-editor-body), with ASK_EDITOR_CSS itself. useKeyboardLift (app-wide) sees a full-screen fixed layer and fits it
// to the visible area while the field has focus, exactly as it does New ask's. Here the field and its button are the
// first things under the title, so nothing they need is ever behind the keyboard and nothing has to scroll.
// Portalled to the app's .phone-frame (else <body>), so it sits over New item (z 100), View & filter (z 1000) or the meal
// sheet whatever opened it, and never inside a scroller (iOS clips a fixed box inside one; MealSheet's field sat in its
// body). Not <body> itself: on a desktop the frame's transform is the containing block that keeps a fixed sheet inside the
// phone frame (the picker that escaped it, 2026-11-28); on a phone .phone-frame is a plain block.
//
// One field (no visible label: the title says what it is; aria-label "Category", no "name" anywhere for iOS's
// AutoFill Contact to read), placeholder "e.g. Boat Stores", autocomplete / autocorrect off, autocapitalize words,
// 40 characters (the table's limit). Focused on open (autoFocus, as New ask's first field: the tap that opens it is the
// gesture iOS needs), so the keyboard rises; Rename opens with the current name selected. The primary button (Create /
// Save) sits directly under the field. Its one line, under the field, says what stopped it and clears as you type:
//   - a built-in category's name: the red BUILT_IN line (the host's isBuiltIn);
//   - a name the household already has (ignoring case and spaces): the calm "{name} already exists." (the stored
//     spelling, as visible text in .op-name, never in an attribute); a rename to its own name in another case is fine;
//   - whatever the host's onSubmit answers ({ ok: false, line: { kind: "error" | "calm", text } }): the offline notice,
//     a server refusal.
// On { ok: true } the host closes the sheet (and takes the person back where they were).
export const CATEGORY_MAX = 40;
export const portalHost = () => document.querySelector(".phone-frame") || document.body;
export const CATEGORY_PLACEHOLDER = "e.g. Boat Stores";
export const CATEGORY_SHEET_COPY = {
  new: { title: "New category", button: "Create", busy: "Creating…" },
  rename: { title: "Rename category", button: "Save", busy: "Saving…" },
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
.op-cat-sheet { border-top-color: transparent; }
.op-cat-sheet .ask-editor-head { border-top-color: transparent; padding-bottom: 16px; }
.op-cat-sheet .ask-editor-body { padding-top: 4px; }
.op-cat-sheet-field { display: block; width: 100%; box-sizing: border-box; }
.op-cat-sheet-line { margin-top: 8px; font: 400 calc(14px * var(--op-text-scale, 1)) 'Lato', sans-serif; color: #6E5A4A; overflow-wrap: anywhere; min-height: 1.2em; }
.op-cat-sheet-line.is-error { color: #C0392B; }
.op-cat-sheet-go { display: block; width: 100%; margin-top: 14px; }
`;

export function CategorySheet({ mode = "new", initial = "", names = [], isBuiltIn, builtInLine, closeButton, onClose, onSubmit }) {
  const copy = CATEGORY_SHEET_COPY[mode] || CATEGORY_SHEET_COPY.new;
  const [text, setText] = useState(mode === "rename" ? initial : "");
  const [line, setLine] = useState(null);   // { kind: "error" | "calm", text } | { kind: "exists", name }
  const [busy, setBusy] = useState(false);
  const field = useRef(null);
  const live = useRef(true);
  useEffect(() => () => { live.current = false; }, []);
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
    if (!live.current) return;   // the host closed the sheet
    setBusy(false);
    if (r && !r.ok && r.line) setLine(r.line);
  };

  const lineId = "op-cat-sheet-line";
  const lineNode = !line ? null
    : line.kind === "exists"
      ? <div id={lineId} className="op-cat-sheet-line" role="status"><span className="op-name">{line.name}</span>{CATEGORY_EXISTS_TAIL}</div>
      : <div id={lineId} className={`op-cat-sheet-line${line.kind === "error" ? " is-error" : ""}`} role={line.kind === "error" ? "alert" : "status"}>{line.text}</div>;

  return createPortal(
    <div className="ask-editor op-cat-sheet" role="dialog" aria-modal="true" aria-label={copy.title}
      onKeyDown={(e) => { if (e.key === "Escape") onClose(); }}>
      <header className="ask-editor-head">
        {closeButton}
        <h2>{copy.title}</h2>
      </header>
      <div className="ask-editor-body">
        <input ref={field} className="modal-input op-cat-sheet-field" type="text" aria-label="Category"
          placeholder={CATEGORY_PLACEHOLDER} value={text} maxLength={CATEGORY_MAX} autoFocus
          autoComplete="off" autoCorrect="off" autoCapitalize="words" spellCheck={false} enterKeyHint="done"
          aria-describedby={line ? lineId : undefined}
          onChange={(e) => { setText(e.target.value); setLine(null); }}
          onKeyDown={(e) => { if (e.key === "Enter") submit(); }} />
        {lineNode}
        <button type="button" className="modal-confirm op-cat-sheet-go" disabled={!!blocked}
          style={{ opacity: blocked && !busy ? 0.5 : 1 }} onClick={submit}>{busy ? copy.busy : copy.button}</button>
      </div>
      <style>{ASK_EDITOR_CSS + CSS}</style>
    </div>,
    portalHost()
  );
}

export default CategorySheet;
