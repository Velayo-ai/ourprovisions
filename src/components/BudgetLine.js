import { useEffect, useState } from "react";
import { splitSetGoal } from "../lib/budgetLine";

// The places the list's money is drawn. All draw lib/budgetLine's answer and nothing else: no arithmetic here.
//
// Replay copies attributes verbatim, so NO amount sits in one: ListMoney is named by aria-labelledby, a fixed
// "Shopping budget" (.sr-only) plus its own visible text, as WrapUpBar is. The bar is aria-hidden. None is on
// CHROME_ALLOW_LIST: the figures stay masked in click text.

// What says the line can be tapped (SPEC_calm_list L7). It stays on the last word's line, and isn't read out.
const Go = () => <span className="money-go" aria-hidden="true">{"\u00a0›"}</span>;

// The words, "Set a goal" in teal and everything else in the line's own brown (L14).
const Words = ({ text }) => {
  const { before, link } = splitSetGoal(text);
  return <>{before}{link && <span className="money-set">{link}</span>}</>;
};

// ListMoney: the one quiet line under "Our list" (SPEC_calm_list, Dan 2026-12-25), in the status line's spot and size,
// in a brown that reads at 5.0:1 (Dan). text = lib/budgetLine moneyWords ("Estimate $15 · $185 remaining").
//   onOpen given  a <button> with a 44px tap area; a tap opens the Budget sheet ("Set a goal" is text inside it)
//   onOpen null   plain text (an event's own pill)
export function ListMoney({ text, onOpen = null }) {
  if (!text) return null;
  const cls = "list-status results-status list-money";
  if (!onOpen) return <div className={cls}>{text}</div>;
  return (
    <button type="button" className={cls} onClick={onOpen} aria-labelledby="list-money-name list-money-text">
      <span id="list-money-name" className="sr-only">Shopping budget</span>
      <span id="list-money-text"><Words text={text} /></span><Go />
    </button>
  );
}

// SheetMoney: the same words on the add sheet, in place of its subtitle (SPEC_calm_list L3). What shows changes at once;
// what a screen reader hears is a polite copy that catches up after SAY_AFTER_MS of no change, so quick taps on + don't
// talk over each other.
//   onOpen given  a <button>, as the List's line: a tap opens the same Budget sheet, the add sheet stepping aside (L7)
//   onOpen null   plain text
export const SAY_AFTER_MS = 1000;
export function SheetMoney({ text, onOpen = null }) {
  const [said, setSaid] = useState(text);
  useEffect(() => {
    if (said === text) return undefined;
    const t = setTimeout(() => setSaid(text), SAY_AFTER_MS);
    return () => clearTimeout(t);
  }, [text, said]);
  return (
    <>
      {onOpen ? (
        <button type="button" className="sheet-money" onClick={onOpen} aria-labelledby="sheet-money-name sheet-money-text">
          <span id="sheet-money-name" className="sr-only">Shopping budget</span>
          <span id="sheet-money-text"><Words text={text} /></span><Go />
        </button>
      ) : <span className="sheet-money" aria-hidden="true">{text}</span>}
      <span className="sr-only" role="status">{said}</span>
    </>
  );
}

// GoalProgress: the top of the goal sheet once there's a goal (SPEC_calm_list L16): the List's own words, then the thin
// bar. progress = lib/budgetLine goalProgress; null draws nothing. Clay, not teal: the Wrap up bar's teal already means
// trip progress.
export function GoalProgress({ progress }) {
  if (!progress) return null;
  return (
    <div className="budget-line">
      <span className="bl-words">{progress.words}</span>
      <span className={`bl-bar${progress.over ? " over" : ""}`} aria-hidden="true">
        <span className="bl-fill" style={{ width: `${Math.round(progress.pct)}%` }} />
      </span>
    </div>
  );
}
