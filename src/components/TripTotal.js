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
//   onEditing(bool)  the field has the focus, or has just lost it: the question comes back for a correction (P16)
export const AmountField = forwardRef(function AmountField({ id, cents = null, draft, onKeep, onDraft, onEditing = null, blockRef = null }, ref) {
  const input = useRef(null), sizer = useRef(null);
  // The box is as wide as what's in it, so the line can grow to the right for cents: an unseen copy sizes it. (Text, masked in a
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
      {/* the line's own width, "$" and five digits: unseen, so it is the same before and after a number (P1c) */}
      <span className="tt-room" aria-hidden="true"><span className="tt-cur">$</span>00000</span>
      <span className="tt-rule">
      <span className="tt-cur" aria-hidden="true">$</span>
      <span className="tt-box">
        <span className="tt-size" ref={sizer} aria-hidden="true" />
        <input id={id} ref={input} type="text" inputMode="decimal" autoComplete="off" autoCorrect="off" enterKeyHint="done" aria-label="Trip total, in dollars"
          onFocus={() => { setFocused(true); if (onEditing) onEditing(true); }}
          onInput={(e) => {
            const el = e.currentTarget, clean = cleanAmount(el.value);
            if (clean !== el.value) el.value = clean;
            fit();
            dirty.current = true;
            fns.current.onDraft(amountCents(clean));
          }}
          onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
          onBlur={() => { setFocused(false); if (onEditing) onEditing(false); commit(); }} />
      </span>
      </span>
    </label>
  );
});

// While the pad is up, the question, the field and the button under it stay above it (iOS scrolls only the field into
// view). A sheet is fitted by useKeyboardLift; here its scroller, or the page, moves the rest of the way.
// When the pad closes, the page goes back to where it was before it opened, in one smooth move (Dan's iPhone, 2026-12-25: it
// stayed scrolled up, the header under the clock). It waits BACK_MS first, and again after any touch, so nothing moves under
// a tap on Wrap up; the room added under the block goes once it has landed. The pad opening again keeps the first place.
const BACK_MS = 400;
function useAboveKeyboard(focused, input, blockRef) {
  const back = useRef(null);   // a return still to come: { from, cancel }
  useEffect(() => {
    const vv = typeof window !== "undefined" ? window.visualViewport : null;
    const block = blockRef && blockRef.current;
    if (!focused || !vv || !block) return undefined;
    const sheet = block.closest(".modal");
    const from = back.current ? back.current.from : sheet ? sheet.scrollTop : window.scrollY;
    if (back.current) { back.current.cancel(); back.current = null; }
    const field = input.current;
    let frame = null, seen = false;
    const place = () => {
      frame = null;
      const kb = keyboardBox(window);
      if (!kb.up || !input.current) return;
      seen = true;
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
      if (!seen) return;
      let timer = null;
      const wait = () => { clearTimeout(timer); timer = setTimeout(go, BACK_MS); };
      const stop = () => { clearTimeout(timer); window.removeEventListener("pointerdown", wait, true); };
      const go = () => {
        stop();
        back.current = null;
        // still on the same screen: the block itself, or the List after its Wrap up
        if (block.isConnected || (!sheet && document.querySelector(".list-set"))) {
          const still = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
          (sheet || window).scrollTo({ top: from, behavior: still ? "auto" : "smooth" });
        }
        setTimeout(() => { if (!back.current && document.activeElement !== field) block.style.paddingBottom = ""; }, 600);
      };
      window.addEventListener("pointerdown", wait, true);
      back.current = { from, cancel: stop };
      wait();
    };
  }, [focused, input, blockRef]);
}

// THE ARC: today's one teal stroke; drawn left to right when a result is revealed.
const Arc = ({ play }) => (
  <svg className={`all-done-arc${play ? " tt-draw" : ""}`} viewBox="0 0 150 12" aria-hidden="true"><path pathLength="1" d="M4 10 Q75 -6 146 10" /></svg>
);

// WHERE THE QUESTION IS (P16): the question, or once there's an answer, what takes its place: on All done line 2's first
// sentence, on the Wrap up sheet line 1. One grid cell, with the room for either held from the start by unseen words, so
// the amount never moves. play: a token while a result is being revealed, else 0; only then does the question fade.
function Asked({ question, answer, play, hold, one = false }) {
  return (
    <div className="tt-asked">
      <p className={`tt-q${answer !== undefined ? ` tt-gone${play ? " tt-fade" : ""}` : ""}`} aria-hidden={answer !== undefined || undefined}>{question}</p>
      {hold && <span className={`tt-hold${one ? " tt-one" : " tt-said"}`} aria-hidden="true">{hold}</span>}
      {answer && <span key={play || "still"} className={`tt-shown ${one ? "tt-one" : "tt-said"}${play ? ` tt-in ${one ? "tt-in-q" : "tt-in-2"}` : ""}`} aria-hidden="true">{answer}</span>}
    </div>
  );
}
// UNDER THE AMOUNT, above the button: on All done a second sentence when there is one, on the sheet all of line 2. Its room
// is held from the start, too.
function Under({ text, play, step, hold }) {
  if (!hold) return null;
  return (
    <div className="tt-result">
      <span className="tt-hold" aria-hidden="true">{hold}</span>
      {text && <span key={play || "still"} className={`tt-shown${play ? ` tt-in tt-in-${step}` : ""}`} aria-hidden="true">{text}</span>}
    </div>
  );
}
const Spoken = ({ words, play }) => <p className="sr-only" role="status">{words && play ? words.sentence : ""}</p>;

// ALL DONE (P11, P12): the arc, "All done.", one question, one amount, one button. ask: null for anyone who isn't asked.
export const AllDone = forwardRef(function AllDone({ ask = null, busy, onWrapUp }, ref) {
  const block = useRef(null);
  // A correction: while the field has the focus the screen asks again, "All done." and all; what's kept answers it (P16).
  const [editing, setEditing] = useState(false);
  const words = ask && !editing ? ask.words : null, play = ask ? ask.play : 0;
  return (
    <div className="all-done" ref={block}>
      <Arc key={`arc-${play}`} play={play} />
      <h2 key={`head-${play}`} className={words && play ? "tt-in tt-in-1" : undefined}>{words ? words.line1 : "All done."}</h2>
      {ask && (
        <>
          <Asked question={ask.question} answer={words ? words.parts[0] || null : undefined} play={play} hold={ask.scored ? `$000.00 under ${ask.our ? "our" : "your"} goal.` : null} />
          <AmountField ref={ref} key={ask.place} id="trip-total-input" blockRef={block} cents={ask.cents} draft={ask.draft} onKeep={ask.onKeep} onDraft={ask.onDraft} onEditing={setEditing} />
          <Under text={words && words.parts[1]} play={play} step={3} hold={ask.scored ? "That makes up for last time." : null} />
          <Spoken words={words} play={play} />
        </>
      )}
      <div data-tt-end><button type="button" className="all-done-btn" onClick={onWrapUp} disabled={busy}>{busy ? "Wrapping up…" : "Wrap up trip →"}</button></div>
    </div>
  );
});

// THE SAME BOX ON THE WRAP UP SHEET (things still on the list), above its buttons (children). It has no "All done.", so line 1
// takes the question's place and all of line 2 goes under the amount.
export const SheetTotal = forwardRef(function SheetTotal({ ask, children }, ref) {
  const block = useRef(null);
  const [editing, setEditing] = useState(false);
  const words = ask && !editing ? ask.words : null;
  return (
    <div className="tt-sheet" ref={block}>
      {ask && (
        <>
          <Asked question={ask.question} answer={words ? words.line1 : undefined} play={ask.play} hold="Magnificent." one />
          <AmountField ref={ref} key={ask.place} id="trip-total-input" blockRef={block} cents={ask.cents} draft={ask.draft} onKeep={ask.onKeep} onDraft={ask.onDraft} onEditing={setEditing} />
          <Under text={words && words.line2} play={ask.play} step={2} hold={ask.scored ? `$000.00 over ${ask.our ? "our" : "your"} goal. Let’s work on it together.` : null} />
          <Spoken words={words} play={ask.play} />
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

// CALM HOME'S INVITATION (P1b, P18): the same question about the last trip, opened by a tap on the section's own link
// (App CalmListSection). Answered: line 1 alone.
//   blockRef  what stays on the page when this closes (the section), so the page still goes back to where it was
//   onClose   the field was left with nothing typed: after BACK_MS, and never while a finger is down, so nothing moves
//             under a tap, nor in the middle of a swipe
export function HomeTotal({ ask, blockRef = null, onClose = null }) {
  const own = useRef(null), block = blockRef || own;
  const [left, setLeft] = useState(false);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (!left) return undefined;
    let timer = null;
    const hold = () => clearTimeout(timer);
    const wait = () => { hold(); timer = setTimeout(() => close.current && close.current(), BACK_MS); };
    const on = [["pointerdown", hold], ["pointerup", wait], ["pointercancel", wait]];
    on.forEach(([e, f]) => window.addEventListener(e, f, true));
    wait();
    return () => { hold(); on.forEach(([e, f]) => window.removeEventListener(e, f, true)); };
  }, [left]);
  if (ask.line) return <p className={`calm-total-line${ask.play ? " tt-in tt-in-1" : ""}`} role="status">{ask.line}</p>;
  return (
    <div className="calm-total" ref={own} data-tt-end>
      <p className="calm-total-q op-name">{ask.question}</p>
      <AmountField key={ask.place} id="trip-total-home" blockRef={block} onDraft={() => {}} onKeep={(c) => { if (c) ask.onKeep(c); }} onEditing={(on) => setLeft(!on)} />
    </div>
  );
}

export const TRIP_TOTAL_CSS = `
  .tt-q { margin: 0; font-family: 'Playfair Display', serif; font-size: calc(18px * (1 + (var(--op-text-scale) - 1) * 0.6)); line-height: 1.3; color: #2C1A0E; }
  /* The amount on a simple underline (P1c), 3:1 or more on the page (#8A5F3A on cream 4.9:1); turquoise while it's typed in.
     The whole line is the tap area. 16 px or more, or iOS zooms.
     The "$" starts the line and never moves: .tt-field is as wide as "$" and five digits (.tt-room) and centred; the line itself
     (.tt-rule) lies over it from the same left edge, at least as wide, and grows to the right for cents. */
  .tt-field { display: block; position: relative; width: max-content; max-width: 100%; margin: 4px auto 0; cursor: text;
              font-family: 'Playfair Display', serif; font-size: calc(28px * (1 + (var(--op-text-scale) - 1) * 0.4)); line-height: 1.3; color: #2C1A0E; font-variant-numeric: lining-nums; }
  .tt-room, .tt-rule { display: flex; align-items: baseline; gap: 3px; min-height: 48px; padding: 4px 6px 2px; box-sizing: border-box; border-bottom: 1.5px solid #8A5F3A; white-space: nowrap; }
  .tt-room { visibility: hidden; }
  .tt-rule { position: absolute; left: 0; top: 0; width: max-content; min-width: 100%; }
  .tt-field:focus-within .tt-rule { border-bottom-color: #0D9488; box-shadow: 0 1px 0 #0D9488; }
  /* Playfair's "$" has hairlines that break up on some screens */
  .tt-cur { font-family: 'Lato', sans-serif; }
  .tt-box { display: inline-grid; min-width: 3px; }
  .tt-size, .tt-field input { grid-area: 1 / 1; }
  .tt-size { visibility: hidden; white-space: pre; padding-right: 3px; }
  .tt-size::before { content: "\\200b"; }   /* an empty box stands as tall as a filled one: nothing under it moves at the first digit */
  .tt-field input { width: 0; min-width: 100%; padding: 0; margin: 0; border: none; outline: none; background: transparent; border-radius: 0; -webkit-appearance: none; appearance: none;
                    font: inherit; color: inherit; font-variant-numeric: inherit; text-align: left; }
  /* The question's place and the line under the amount (P16): in each, the unseen words that hold the room and the words shown
     share one grid cell. */
  .tt-asked, .tt-result { display: grid; justify-items: center; align-items: center; }
  .tt-asked > *, .tt-result > * { grid-area: 1 / 1; }
  .tt-gone { opacity: 0; visibility: hidden; }
  .tt-gone.tt-fade { transition: opacity 0.2s ease-out, visibility 0s 0.2s; }
  .tt-result { margin-top: 10px; }
  .tt-result, .tt-said { font-family: 'Lato', sans-serif; font-size: calc(15px * var(--op-text-scale)); line-height: 1.4; color: #5E4636; }
  .tt-hold { visibility: hidden; }
  .tt-one { font-variant-numeric: lining-nums; font-family: 'Playfair Display', serif; font-size: calc(19px * (1 + (var(--op-text-scale) - 1) * 0.6)); line-height: 1.3; color: #2C1A0E; }
  /* THE REVEAL (P11, approved by Dan): the arc by its stroke, then each line fading in as it rises 8 px. 1.4 s in all. The
     question has faded by 0.2 s; on the sheet line 1 waits for that (tt-in-q), as they share a place. */
  .tt-draw path { stroke-dasharray: 1; animation: tt-draw 0.9s ease-out both; }
  .tt-in { animation: tt-in 0.5s ease-out both; }
  .tt-in-q { animation-delay: 0.2s; }
  .tt-in-2 { animation-delay: 0.45s; }
  .tt-in-3 { animation-delay: 0.9s; }
  @keyframes tt-draw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
  @keyframes tt-in { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
  @media (prefers-reduced-motion: reduce) { .tt-draw path, .tt-in { animation: none; } .tt-gone.tt-fade { transition: none; } }
  .tt-sheet { text-align: center; }
  .tt-sheet .tt-result { margin-bottom: 16px; }
  .list-set { text-align: center; padding: 34px 12px 26px; }
  .list-set h3 { margin: 0; font-family: 'Playfair Display', serif; font-weight: 400; font-size: calc(30px * (1 + (var(--op-text-scale) - 1) * 0.4)); letter-spacing: -0.01em; color: #2C1A0E; }
  .list-set p { margin: 6px 0 0; font-family: 'Lato', sans-serif; font-size: calc(15px * var(--op-text-scale)); line-height: 1.4; color: #5E4636; }
  .list-set p.tt-one { font-family: 'Playfair Display', serif; font-size: calc(21px * (1 + (var(--op-text-scale) - 1) * 0.6)); color: #2C1A0E; }
  .list-set-result { margin-top: 18px; }
  .tt-amount { display: inline; padding: 12px 0; margin: -12px 0; border: none; background: none; font: inherit; color: inherit; cursor: pointer; }
  .list-set-actions { margin-top: 14px; }
  .list-set-add { min-height: 44px; padding: 0 12px; border: none; background: none; cursor: pointer; font-family: 'Lato', sans-serif; font-weight: 700; font-size: calc(16px * (1 + (var(--op-text-scale) - 1) * 0.8)); color: #0E7470; }
  .list-set-add::after { content: " →"; }
  .list-set-add:focus-visible, .tt-amount:focus-visible { outline: 2px solid var(--op-ring); outline-offset: 2px; }
  /* Home: the page's own type, edge to edge for the swipe as family news is. */
  .home.calm .calm-total-wrap { margin: 14px -22px 0; }
  .home.calm .calm-total { padding: 4px 22px 14px; background: #FAF4EC; }
  .home.calm .calm-total-q { margin: 0; font-family: 'Newsreader', Georgia, serif; font-size: calc(18px * (1 + (var(--op-text-scale) - 1) * 0.45)); line-height: 1.3; color: #2B211B; }
  /* P19: the amount is its question's size, never under 16 px (iOS zooms), its line close under it: 1 px, 1.5 px turquoise while
     typing (the half pixel is held, so nothing moves). An unseen box keeps the tap area 44 px, behind the field itself. */
  .home.calm .calm-total .tt-field { margin: 6px 0 0; font-family: 'Newsreader', Georgia, serif; font-size: max(16px, calc(18px * (1 + (var(--op-text-scale) - 1) * 0.45))); color: #2B211B; }
  .home.calm .calm-total .tt-field::before { content: ""; position: absolute; left: -6px; right: -6px; top: 50%; height: 44px; min-height: 100%; transform: translateY(-50%); }
  .home.calm .calm-total .tt-room, .home.calm .calm-total .tt-rule { gap: 2px; min-height: 0; padding: 0 0 0.5px; border-bottom-width: 1px; }
  .home.calm .calm-total .tt-field:focus-within .tt-rule { padding-bottom: 0; border-bottom-width: 1.5px; box-shadow: none; }
  .home.calm .calm-total-line { margin: 14px 0 0; font-family: 'Newsreader', Georgia, serif; font-size: calc(18px * (1 + (var(--op-text-scale) - 1) * 0.45)); line-height: 1.3; color: #2B211B; }
`;
