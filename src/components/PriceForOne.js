import { useLayoutEffect, useRef, useState } from "react";
import { centsText, typedCents, OURS_LINE } from "../lib/itemPrice";

// PRICE FOR ONE: the one price field of New item and Edit item (SPEC_category_estimates G7, G8). The family's price in the
// normal ink, or an empty field with ours over it in grey and "Our best guess…" under it. The first digit typed takes
// the grey one's place; clearing the field brings it back. Ours is only ever text drawn here: onChange says what was typed.
//   cents     what the family typed or had, or null;  ours  our price in cents, or null (no category yet, or still reading)
// Uncontrolled, as the trip total's field: the amount is a property, never a value (or placeholder) attribute a replay
// would copy. The digit pad, no "." (prompt c75e58a): cents entry, 450 reads 4.50.
export function PriceForOne({ id, cents = null, ours = null, onChange, onEnter, onEscape, autoFocus = false }) {
  const input = useRef(null);
  const [empty, setEmpty] = useState(!cents);
  useLayoutEffect(() => {
    const text = centsText(cents);
    if (input.current.value !== text) input.current.value = text;
    setEmpty(!text);
  }, [cents]);
  const grey = empty && ours > 0;
  return (
    <div className="modal-field op-price-one">
      <label className="modal-label" htmlFor={id}>Price for one</label>
      <div className="op-price-row">
        <span className="op-price-cur" aria-hidden="true">$</span>
        <div className="op-price-box">
          <input id={id} ref={input} className="modal-input" type="text" inputMode="numeric" autoComplete="off" autoCorrect="off" autoFocus={autoFocus}
            aria-describedby={grey ? `${id}-ours ${id}-line` : undefined}
            onInput={(e) => {
              const el = e.currentTarget, now = typedCents(el.value);
              el.value = centsText(now);
              setEmpty(now === null);
              onChange(now);
            }}
            onKeyDown={(e) => { if (e.key === "Enter" && onEnter) onEnter(); if (e.key === "Escape" && onEscape) onEscape(); }} />
          {grey && <span id={`${id}-ours`} className="op-price-ours" aria-hidden="true">{centsText(ours)}</span>}
        </div>
      </div>
      {/* The line keeps its room while theirs is in the field, so nothing under it moves at the first digit. */}
      {ours > 0 && <p id={`${id}-line`} className="op-price-line" style={grey ? undefined : { visibility: "hidden" }}>{OURS_LINE}</p>}
      <style>{PRICE_ONE_CSS}</style>
    </div>
  );
}

const PRICE_ONE_CSS = `
.op-price-row { display: flex; align-items: center; gap: 6px; }
.op-price-cur { font-family: 'Lato', sans-serif; font-size: calc(0.95rem * var(--op-text-scale)); color: #706A61; }
.op-price-box { position: relative; flex: 1; min-width: 0; }
/* over the empty field, where its own text would start: .modal-input's border and padding */
.op-price-ours { position: absolute; left: 13.5px; top: 0; bottom: 0; display: flex; align-items: center; pointer-events: none;
                 font-family: 'Lato', sans-serif; font-size: calc(0.95rem * var(--op-text-scale)); color: #706A61; }
.op-price-line { margin: 6px 0 0; font-family: 'Lato', sans-serif; font-size: calc(13px * var(--op-text-scale)); line-height: 1.35; color: #706A61; }
`;
