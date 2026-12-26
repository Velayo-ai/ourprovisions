import { useEffect, useState } from "react";

// The places the list's money is drawn. All draw lib/budgetLine's answer and nothing else: no arithmetic here.
//
// Replay copies attributes verbatim, so NO amount sits in one: ListMoney is named by aria-labelledby, a fixed
// "Shopping budget" (.sr-only) plus its own visible text, as WrapUpBar is. The bar is aria-hidden. None is on
// CHROME_ALLOW_LIST: the figures stay masked in click text.

// What says the line can be tapped (SPEC_calm_list L7). It stays on the last word's line, and isn't read out.
const Go = () => <span className="money-go" aria-hidden="true">{"\u00a0›"}</span>;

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
      <span id="list-money-text">{text}</span><Go />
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
          <span id="sheet-money-text">{text}</span><Go />
        </button>
      ) : <span className="sheet-money" aria-hidden="true">{text}</span>}
      <span className="sr-only" role="status">{said}</span>
    </>
  );
}

// BudgetLine: the top of the Budget sheet (SPEC_budget_line B6.2). The total and its words on the left, the state's
// words on the right, in one baseline row that WRAPS (at XXL the right side drops below; nothing shrinks or clips), and,
// for established / over only, a clay bar under it. Clay, not teal: the Wrap up bar's teal already means trip progress.
// It was the List's own line too, until SPEC_calm_list.
export function BudgetLine({ line }) {
  if (!line || line.state === "none" || !line.left) return null;
  return (
    <div className={`budget-line ${line.state}`}>
      <span className="sr-only">Shopping budget</span>
      <span className="bl-row">
        <span className="bl-left">
          {line.left.amount
            ? <><b className="bl-total">{line.left.amount}</b> {line.left.after}</>
            : line.left.text}
        </span>
        {line.right && <span className={`bl-right ${line.right.tone}`}>{line.right.text}</span>}
      </span>
      {line.bar && (
        <span className={`bl-bar${line.state === "over" ? " over" : ""}`} aria-hidden="true">
          <span className="bl-fill" style={{ width: `${Math.round(line.pct)}%` }} />
        </span>
      )}
    </div>
  );
}
