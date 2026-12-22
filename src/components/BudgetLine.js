// BudgetLine — the List's one budget surface (SPEC_budget_line B1 / B4 / B5, design chat 2026-12-21, prompt e22ce5d).
// It draws lib/budgetLine's answer and nothing else: no arithmetic here.
//
// One quiet line under the List's header — the total and its words on the left, the state's words on the right, in
// one baseline row that WRAPS (at XXL the right side drops below; nothing shrinks or clips) — and, for established /
// over only, a thin clay bar under it. Clay, not teal: the Wrap up bar's teal already means trip progress (B4).
//
//   onOpen given → the whole block is a <button> (≥ 44px): tap → the Budget sheet. "Set a goal →" is text inside it.
//   onOpen null  → plain text (an event's own pill, B5, and the sheet's own top).
//   size "sheet" → the Budget sheet's larger top (B6.2): total 28, side text 16, bar 6px.
//
// Replay copies attributes verbatim, so NO amount sits in one (SPEC_budget_line, Accessibility and privacy): the
// button is named by aria-labelledby — a fixed "Shopping budget" (.sr-only) plus its own visible text — as WrapUpBar
// does. The bar is aria-hidden. Not on CHROME_ALLOW_LIST: the figures stay masked in click text.
export function BudgetLine({ line, onOpen = null, size = "line", idBase = "budget-line" }) {
  if (!line || line.state === "none" || !line.left) return null;
  const nameId = `${idBase}-name`, textId = `${idBase}-text`;
  const inner = (
    <>
      <span id={nameId} className="sr-only">Shopping budget</span>
      <span id={textId} className="bl-row">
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
    </>
  );
  const cls = `budget-line${size === "sheet" ? " sheet" : ""} ${line.state}`;
  if (onOpen) {
    return (
      <button type="button" className={cls} onClick={onOpen} aria-labelledby={`${nameId} ${textId}`}>
        {inner}
      </button>
    );
  }
  return <div className={`${cls} plain`}>{inner}</div>;
}

export default BudgetLine;
