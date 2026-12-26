import { useLayoutEffect, useRef, useState } from "react";
import { FieldCard } from "./FieldCard";
import { TYPICAL_PRICES } from "../lib/estimate";
import { amountCents, amountText, cleanAmount } from "../lib/tripScore";
import { existingCategoryFor, CATEGORY_EXISTS_TAIL } from "../lib/householdCategories";

// THE CATEGORY SHEET (2026-12-20, prompt 11922e9; Dan's ruling): New category and Rename category get their own sheet,
// like New ask. A text field never sits low in a long scrolling sheet: typing happens in its own short sheet with the
// field near the top. (View & filter's inline New category / rename fields sat at the bottom of a long sheet; fitting
// that sheet around the iPhone keyboard failed twice on the real phone, 12-16 and 12-20.)
//
// THE COMPACT CARD (2026-12-20, prompt af624e2; Dan's ruling, like iOS's "New Folder"; its shell is components/FieldCard
// since 2026-12-21, shared with New place): the full-height page holding one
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
//
// THE PRICE (SPEC_category_estimates G6, Dan 2026-12-25): with `price` given, "About how much is one item?" under the name,
// optional and quieter than it (G10): a small label and an ordinary bordered field, a third of the card wide, the app's own
// figure for such a category as the grey placeholder. Create and
// Save never wait for it. Rename is then "Edit category", and Save also takes a changed price alone. No `price` (prices off,
// a database that can't keep it, or a name typed for a meal's item): the card as it was.
//   price  { dollars: number | null };  onSubmit(name, dollars | null) then also gets the price, null for empty
export const CATEGORY_MAX = 40;
export const CATEGORY_PLACEHOLDER = "e.g. Boat Stores";
export const CATEGORY_SHEET_COPY = {
  new: { title: "New category", button: "Create", busy: "Creating…", help: "A shelf of your own, for things that don't fit the usual aisles." },
  edit: { title: "Edit category" },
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

export const CATEGORY_PRICE_QUESTION = "About how much is one item?";
const PRICE_MAX_CENTS = 999999;   // the table takes under 10,000
// Both fields are 16 px or more, prices on or off: iOS zooms the page into anything smaller.
const CARD_CSS = ".op-cat-sheet .modal-input { font-size: max(16px, calc(0.95rem * var(--op-text-scale, 1))); }";
// The name's own field, a third as wide.
const PRICE_CSS = `
.op-cat-price { margin-top: 16px; }
.op-cat-price label { display: block; margin-bottom: 6px; font: 400 calc(13px * var(--op-text-scale, 1)) 'Lato', sans-serif; color: #8a7a60; }
.op-cat-price-box { position: relative; width: 34%; min-width: 6.6em; font-family: 'Lato', sans-serif; font-size: max(16px, calc(0.95rem * var(--op-text-scale, 1))); }
.op-cat-price-cur { position: absolute; left: 13.5px; top: 0; bottom: 0; display: flex; align-items: center; color: #8a7a60; pointer-events: none; }
.op-cat-price-box .modal-input { display: block; box-sizing: border-box; padding-left: calc(13.5px + 0.8em); }
.op-cat-price-box .modal-input::placeholder { color: #8a7a60; opacity: 1; }
`;

// Uncontrolled, as the trip total's AmountField: the amount is a property, never a value attribute a replay would copy. A
// figure the table would refuse can't be typed.
function PriceField({ cents, onChange }) {
  const input = useRef(null), last = useRef("");
  useLayoutEffect(() => {
    input.current.value = last.current = amountText(cents);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div className="op-cat-price">
      <label htmlFor="op-cat-price">{CATEGORY_PRICE_QUESTION}</label>
      <div className="op-cat-price-box">
        <span className="op-cat-price-cur" aria-hidden="true">$</span>
        <input id="op-cat-price" ref={input} className="modal-input" type="text" inputMode="decimal" autoComplete="off" autoCorrect="off" enterKeyHint="done"
          aria-label={`${CATEGORY_PRICE_QUESTION} In dollars, optional`} placeholder={String(TYPICAL_PRICES.Other)}
          onInput={(e) => {
            const el = e.currentTarget, clean = cleanAmount(el.value);
            const text = (amountCents(clean) || 0) > PRICE_MAX_CENTS ? last.current : clean;
            if (text !== el.value) el.value = text;
            last.current = text;
            onChange(amountCents(text));
          }} />
      </div>
      <style>{PRICE_CSS}</style>
    </div>
  );
}

export function CategorySheet({ mode = "new", initial = "", names = [], isBuiltIn, builtInLine, closeButton, onClose, onSubmit, price = null }) {
  const [had] = useState(() => (price && price.dollars > 0 ? Math.round(price.dollars * 100) : null));
  const [cents, setCents] = useState(had);
  const copy = CATEGORY_SHEET_COPY[mode] || CATEGORY_SHEET_COPY.new;
  // The card's check: empty / unchanged wait; a built-in's name and a name the household has show their line on a tap.
  const check = (text) => {
    const pr = categorySheetProblem(text, { mode, initial, names, isBuiltIn });
    if (pr && pr.kind === "unchanged" && price && cents !== had) return null;
    if (pr && pr.kind === "builtIn") return { line: { kind: "error", text: builtInLine } };
    if (pr && pr.kind === "exists") return { line: { kind: "calm", name: pr.name, tail: CATEGORY_EXISTS_TAIL } };
    return pr;
  };
  return (<>
    <style>{CARD_CSS}</style>
    <FieldCard classPrefix="op-cat" titleId={`op-cat-sheet-title-${mode}`} title={mode === "rename" && price ? CATEGORY_SHEET_COPY.edit.title : copy.title} label="Category"
      placeholder={CATEGORY_PLACEHOLDER} initial={mode === "rename" ? initial : ""} selectOnOpen={mode === "rename"}
      maxLength={CATEGORY_MAX} help={copy.help} button={copy.button} busyLabel={copy.busy} check={check}
      closeButton={closeButton} onClose={onClose}
      onSubmit={price ? (name) => onSubmit(name, cents === null ? null : cents / 100) : onSubmit}
      extra={price ? <PriceField cents={had} onChange={setCents} /> : null} />
  </>);
}

export default CategorySheet;
