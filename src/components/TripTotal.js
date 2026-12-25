import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";
import { amountCents, amountText, cleanAmount } from "../lib/tripScore";
import { keyboardBox } from "../hooks/useKeyboardLift";

// WHAT THE TRIP CAME TO, on screen (SPEC_trip_total §1–§3). One amount field and one result, used on All done, the Wrap up
// sheet, the empty List and calm Home. The words are lib/tripScore's; App keeps the total (hooks/useTripTotals).
//
// SESSION REPLAY: the typed amount and every figure are money, masked in prod as every price is. The field is uncontrolled:
// its value is set as a property, never as a value attribute (an attribute is copied into a replay as written). Its label
// and id are fixed words. Nothing here is on the RUM allow-list.

export const REVEAL_MS = 1400;

// The field (P1c): "$" and the amount on a simple underline. Not judged while typing: onDraft keeps the number safe,
// onKeep is the tap away, the pad's Done, a Return, leaving the screen, or Wrap up (ref.commit). Each kept once.
//   cents / draft   what the phone has; a draft found on arrival (the app was closed on it) is kept now
export const AmountField = forwardRef(function AmountField({ id, cents = null, draft, onKeep, onDraft, blockRef = null }, ref) {
  const input = useRef(null), sizer = useRef(null);
  // The box is as wide as what's in it, so "$" and the digits stay centred together: an unseen copy sizes it. (Text, masked in a
  // replay like every price; never an attribute.) The scroll goes back to the start: the box grew after the digit went in.
  const fit = () => { if (sizer.current && input.current) { sizer.current.textContent = input.current.value; input.current.scrollLeft = 0; } };
  const kept = useRef(cents);
  const fns = useRef({ onKeep, onDraft });
  fns.current = { onKeep, onDraft };
  const dirty = useRef(false);
  const commit = () => {
    const el = input.current;
    if (!el || !dirty.current) return false;
    dirty.current = false;
    const now = amountCents(el.value);
    const changed = now !== kept.current;
    kept.current = now;
    el.value = amountText(now); fit();
    fns.current.onKeep(now, changed);
    return changed && now !== null;
  };
  useImperativeHandle(ref, () => ({ commit, blur: () => input.current && input.current.blur() }));
  useLayoutEffect(() => {
    const el = input.current;
    el.value = amountText(draft !== undefined ? draft : cents); fit();
    if (draft !== undefined) { dirty.current = true; commit(); }
    return () => { input.current = el; commit(); };   // the screen left with the number typed: it is kept
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (dirty.current || cents === kept.current) return;
    kept.current = cents;
    if (input.current) { input.current.value = amountText(cents); fit(); }
  }, [cents]);
  const [focused, setFocused] = useState(false);
  useAboveKeyboard(focused, input, blockRef);
  return (
    <label className="tt-field" htmlFor={id}>
      <span className="tt-cur" aria-hidden="true">$</span>
      <span className="tt-box">
        <span className="tt-size" ref={sizer} aria-hidden="true" />
        <input id={id} ref={input} type="text" inputMode="decimal" autoComplete="off" autoCorrect="off" enterKeyHint="done" aria-label="Trip total, in dollars"
          onFocus={() => setFocused(true)}
          onInput={(e) => {
            const el = e.currentTarget, clean = cleanAmount(el.value);
            if (clean !== el.value) el.value = clean;
            fit();
            dirty.current = true;
            fns.current.onDraft(amountCents(clean));
          }}
          onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
          onBlur={() => { setFocused(false); commit(); }} />
      </span>
    </label>
  );
});

// While the pad is up, the question, the field and the button under it stay above it (iOS scrolls only the field into
// view). A sheet is fitted by useKeyboardLift; here its scroller, or the page, moves the rest of the way. The room it adds
// under the block goes 400 ms after the pad does, so nothing moves under a tap.
function useAboveKeyboard(focused, input, blockRef) {
  useEffect(() => {
    const vv = typeof window !== "undefined" ? window.visualViewport : null;
    const block = blockRef && blockRef.current;
    if (!focused || !vv || !block) return undefined;
    const sheet = block.closest(".modal");
    let frame = null;
    const place = () => {
      frame = null;
      const kb = keyboardBox(window);
      if (!kb.up || !input.current) return;
      if (!sheet) block.style.paddingBottom = `${kb.inset + 16}px`;
      const last = block.querySelector("[data-tt-end]") || block;
      // the lowest point that shows: the keyboard, or a sheet's own edge, which ends a little above it
      const floor = Math.min(kb.top + kb.height, sheet ? sheet.getBoundingClientRect().bottom : Infinity);
      const down = last.getBoundingClientRect().bottom + 12 - floor;
      const up = input.current.getBoundingClientRect().top - 40 - kb.top;   // never past the field itself
      const by = Math.min(down, up);
      if (by > 0) (sheet || window).scrollBy(0, by);
    };
    // Two frames after the LAST change: useKeyboardLift fits the sheet in the first, and until then it has nothing to scroll
    // (a wait begun at the focus would end a frame too early).
    const schedule = () => { if (frame !== null) cancelAnimationFrame(frame); frame = requestAnimationFrame(() => { frame = requestAnimationFrame(place); }); };
    schedule();
    vv.addEventListener("resize", schedule);
    return () => {
      vv.removeEventListener("resize", schedule);
      if (frame !== null) cancelAnimationFrame(frame);
      setTimeout(() => { block.style.paddingBottom = ""; }, 400);
    };
  }, [focused, input, blockRef]);
}

// THE ARC: today's one teal stroke; drawn left to right when a result is revealed.
const Arc = ({ play }) => (
  <svg className={`all-done-arc${play ? " tt-draw" : ""}`} viewBox="0 0 150 12" aria-hidden="true"><path pathLength="1" d="M4 10 Q75 -6 146 10" /></svg>
);

// THE RESULT UNDER THE AMOUNT, above the button (Dan's approved mockup, spec cf672bb): line 2, then the guess. The room for the
// longest answer is held there from the start by unseen copies of it (fixed words, no amounts), so nothing moves and there is
// no gap above the question. play: a token while a result is being revealed, else 0.
//   line1Here   the Wrap up sheet, which has no "All done." for line 1 to replace: it leads here instead
function Result({ words, play, our, scored, guess, line1Here }) {
  const goal = our ? "our goal" : "your goal";
  const cls = (step) => `tt-line${play ? ` tt-in tt-in-${step}` : ""}`;
  return (
    <div className="tt-result">
      {scored && (
        <div className="tt-hold" aria-hidden="true">
          {line1Here && <span className="tt-one">Life happens.</span>}
          <span>$000.00 over {goal}. Let’s work on it together.</span>
        </div>
      )}
      {(line1Here || scored || guess) && (
        <div className="tt-hold" aria-hidden="true">
          {line1Here && <span className="tt-one">Magnificent.</span>}
          {scored && <span>$000 under {goal}. That makes up for last time.</span>}
          {guess && <span className="tt-guess">Our list guessed about $000.</span>}
        </div>
      )}
      {words && (
        <div className="tt-shown" key={play || "still"} aria-hidden="true">
          {line1Here && <span className={`${cls(1)} tt-one`}>{words.line1}</span>}
          {words.line2 && <span className={cls(2)}>{words.line2}</span>}
          {words.guess && <span className={`${cls(3)} tt-guess`}>{words.guess}</span>}
        </div>
      )}
    </div>
  );
}
const Spoken = ({ words, play }) => <p className="sr-only" role="status">{words && play ? words.sentence : ""}</p>;

// ALL DONE (P11, P12): the arc, "All done.", one question, one amount, one button. ask: null for anyone who isn't asked.
export const AllDone = forwardRef(function AllDone({ ask = null, busy, onWrapUp }, ref) {
  const block = useRef(null);
  const words = ask ? ask.words : null, play = ask ? ask.play : 0;
  return (
    <div className="all-done" ref={block}>
      <Arc key={`arc-${play}`} play={play} />
      <h2 key={`head-${play}`} className={words && play ? "tt-in tt-in-1" : undefined}>{words ? words.line1 : "All done."}</h2>
      {ask && (
        <>
          <p className="tt-q">{ask.question}</p>
          <AmountField ref={ref} key={ask.place} id="trip-total-input" blockRef={block} cents={ask.cents} draft={ask.draft} onKeep={ask.onKeep} onDraft={ask.onDraft} />
          <Result {...ask} />
          <Spoken words={words} play={play} />
        </>
      )}
      <div data-tt-end><button type="button" className="all-done-btn" onClick={onWrapUp} disabled={busy}>{busy ? "Wrapping up…" : "Wrap up trip →"}</button></div>
    </div>
  );
});

// THE SAME BOX ON THE WRAP UP SHEET (things still on the list), above its buttons (children).
export const SheetTotal = forwardRef(function SheetTotal({ ask, children }, ref) {
  const block = useRef(null);
  return (
    <div className="tt-sheet" ref={block}>
      {ask && (
        <>
          <p className="tt-q">{ask.question}</p>
          <AmountField ref={ref} key={ask.place} id="trip-total-input" blockRef={block} cents={ask.cents} draft={ask.draft} onKeep={ask.onKeep} onDraft={ask.onDraft} />
          <Result {...ask} line1Here />
          <Spoken words={ask.words} play={ask.play} />
        </>
      )}
      <div data-tt-end>{children}</div>
    </div>
  );
});

// THE EMPTY LIST STRAIGHT AFTER A WRAP UP WITH A TOTAL, until they leave the List (P15; otherwise App shows the guide).
// result: { words, play, cents, place, onKeep }. The amount is the way to correct it (§2): a tap opens the field; clearing it
// removes the total, and brings the guide back.
export function ListAllSet({ result, onAdd }) {
  const [editing, setEditing] = useState(false);
  const block = useRef(null), field = useRef(null);
  useEffect(() => {
    if (!editing) return;
    const el = document.getElementById("trip-total-list");
    if (el) { el.focus(); el.select(); }
  }, [editing]);
  const { words, play } = result;
  const cls = (step) => (play ? `tt-in tt-in-${step}` : undefined);
  return (
    <div className="list-set" ref={block}>
      <h3>All set.</h3>
      <p className="list-set-when">Shopped today.</p>
      {(editing || words) && (
        <div className="list-set-result">
          {/* only the arc starts afresh: rebuilding the rest as the reveal ends would lose a tap on the number, or close its field */}
          <Arc key={`arc-${play}`} play={play} />
          {editing ? (
            <AmountField ref={field} key={result.place} id="trip-total-list" blockRef={block} cents={result.cents} onDraft={() => {}} onKeep={(c, changed) => { if (changed) result.onKeep(c); }} />
          ) : (
            <p className={`tt-one${play ? " tt-in tt-in-1" : ""}`}><button type="button" className="tt-amount" aria-label="Change the trip total" onClick={() => setEditing(true)}><span className="tt-cur">{words.amount.slice(0, 1)}</span>{words.amount.slice(1)}</button>. {words.line1}</p>
          )}
          {!editing && words.line2 && <p className={cls(2)}>{words.line2}</p>}
          {!editing && words.guess && <p className={`tt-guess${play ? " tt-in tt-in-3" : ""}`}>{words.guess}</p>}
        </div>
      )}
      <Spoken words={words} play={play} />
      {editing && <BlurCloser id="trip-total-list" onClose={() => setEditing(false)} />}
      <div className="list-set-actions" data-tt-end><button type="button" className="list-set-add calm-add" onClick={onAdd}>Add items</button></div>
    </div>
  );
}
// The correction's field closes when it loses focus, after its number is kept.
function BlurCloser({ id, onClose }) {
  useEffect(() => {
    const el = document.getElementById(id);
    if (!el) return undefined;
    el.addEventListener("focusout", onClose);
    return () => el.removeEventListener("focusout", onClose);
  }, [id, onClose]);
  return null;
}

// CALM HOME'S INVITATION (P1b): the same question about the last trip, in the Shopping list section. Answered: line 1 alone.
export function HomeTotal({ ask }) {
  const block = useRef(null);
  if (ask.line) return <p className={`calm-total-line${ask.play ? " tt-in tt-in-1" : ""}`} role="status">{ask.line}</p>;
  return (
    <div className="calm-total" ref={block}>
      <p className="calm-total-q op-name">{ask.question}</p>
      <AmountField key={ask.place} id="trip-total-home" blockRef={block} onDraft={() => {}} onKeep={(c) => { if (c) ask.onKeep(c); }} />
    </div>
  );
}

export const TRIP_TOTAL_CSS = `
  .tt-q { margin: 0; font-family: 'Playfair Display', serif; font-size: calc(18px * (1 + (var(--op-text-scale) - 1) * 0.6)); line-height: 1.3; color: #2C1A0E; }
  /* The amount on a simple underline (P1c), 3:1 or more on the page (#8A5F3A on cream 4.9:1); turquoise while it's typed in.
     The whole line is the tap area. 16 px or more, or iOS zooms. */
  .tt-field { display: inline-flex; align-items: baseline; justify-content: center; gap: 3px; min-width: 7ch; max-width: 100%; min-height: 48px; margin: 4px auto 0; padding: 4px 6px 2px; box-sizing: border-box; cursor: text;
              border-bottom: 1.5px solid #8A5F3A; font-family: 'Playfair Display', serif; font-size: calc(28px * (1 + (var(--op-text-scale) - 1) * 0.4)); line-height: 1.3; color: #2C1A0E; font-variant-numeric: lining-nums; }
  .tt-field:focus-within { border-bottom-color: #0D9488; box-shadow: 0 1px 0 #0D9488; }
  /* Playfair's "$" has hairlines that break up on some screens */
  .tt-cur { font-family: 'Lato', sans-serif; }
  .tt-box { display: inline-grid; min-width: 3px; }
  .tt-size, .tt-field input { grid-area: 1 / 1; }
  .tt-size { visibility: hidden; white-space: pre; padding-right: 3px; }
  .tt-size::before { content: "\\200b"; }   /* an empty box stands as tall as a filled one: nothing under it moves at the first digit */
  .tt-field input { width: 0; min-width: 100%; padding: 0; margin: 0; border: none; outline: none; background: transparent; border-radius: 0; -webkit-appearance: none; appearance: none;
                    font: inherit; color: inherit; font-variant-numeric: inherit; text-align: left; }
  /* The result, over the room held for it: unseen copies of the longest answers and the answer share one grid cell. */
  .tt-result { display: grid; justify-items: center; margin-top: 10px; font-family: 'Lato', sans-serif; font-size: calc(15px * var(--op-text-scale)); line-height: 1.4; color: #5E4636; }
  .tt-hold, .tt-shown { grid-area: 1 / 1; display: flex; flex-direction: column; align-items: center; gap: 2px; }
  .tt-hold { visibility: hidden; }
  .tt-one { font-variant-numeric: lining-nums; font-family: 'Playfair Display', serif; font-size: calc(19px * (1 + (var(--op-text-scale) - 1) * 0.6)); line-height: 1.3; color: #2C1A0E; }
  .tt-guess { font-size: calc(14px * var(--op-text-scale)); color: #8A5F3A; }
  /* THE REVEAL (P11, approved by Dan): the arc by its stroke, then each line fading in as it rises 8 px. 1.4 s in all. */
  .tt-draw path { stroke-dasharray: 1; animation: tt-draw 0.9s ease-out both; }
  .tt-in { animation: tt-in 0.5s ease-out both; }
  .tt-in-2 { animation-delay: 0.45s; }
  .tt-in-3 { animation-delay: 0.9s; }
  @keyframes tt-draw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
  @keyframes tt-in { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
  @media (prefers-reduced-motion: reduce) { .tt-draw path, .tt-in { animation: none; } }
  .tt-sheet { text-align: center; }
  .tt-sheet .tt-result { margin-bottom: 16px; }
  .list-set { text-align: center; padding: 34px 12px 26px; }
  .list-set h3 { margin: 0; font-family: 'Playfair Display', serif; font-weight: 400; font-size: calc(30px * (1 + (var(--op-text-scale) - 1) * 0.4)); letter-spacing: -0.01em; color: #2C1A0E; }
  .list-set p { margin: 6px 0 0; font-family: 'Lato', sans-serif; font-size: calc(15px * var(--op-text-scale)); line-height: 1.4; color: #5E4636; }
  .list-set p.tt-one { font-family: 'Playfair Display', serif; font-size: calc(21px * (1 + (var(--op-text-scale) - 1) * 0.6)); color: #2C1A0E; }
  .list-set p.tt-guess { font-size: calc(14px * var(--op-text-scale)); color: #8A5F3A; }
  .list-set-result { margin-top: 18px; }
  .tt-amount { display: inline; padding: 12px 0; margin: -12px 0; border: none; background: none; font: inherit; color: inherit; cursor: pointer; }
  .list-set-actions { margin-top: 14px; }
  .list-set-add { min-height: 44px; padding: 0 12px; border: none; background: none; cursor: pointer; font-family: 'Lato', sans-serif; font-weight: 700; font-size: calc(16px * (1 + (var(--op-text-scale) - 1) * 0.8)); color: #0E7470; }
  .list-set-add::after { content: " →"; }
  .list-set-add:focus-visible, .tt-amount:focus-visible { outline: 2px solid var(--op-ring); outline-offset: 2px; }
  /* Home: the page's own type, edge to edge for the swipe as family news is. */
  .home.calm .calm-total-wrap { margin: 14px -22px 0; }
  .home.calm .calm-total { padding: 4px 22px 8px; background: #FAF4EC; }
  .home.calm .calm-total-q { margin: 0; font-family: 'Newsreader', Georgia, serif; font-size: calc(18px * (1 + (var(--op-text-scale) - 1) * 0.45)); line-height: 1.3; color: #2B211B; }
  .home.calm .calm-total .tt-field { font-family: 'Newsreader', Georgia, serif; font-size: calc(24px * (1 + (var(--op-text-scale) - 1) * 0.45)); color: #2B211B; }
  .home.calm .calm-total-line { margin: 14px 0 0; font-family: 'Newsreader', Georgia, serif; font-size: calc(18px * (1 + (var(--op-text-scale) - 1) * 0.45)); line-height: 1.3; color: #2B211B; }
`;
