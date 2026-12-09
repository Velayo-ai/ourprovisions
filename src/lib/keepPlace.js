// KEEP YOUR PLACE (2026-12-09, prompt f4aa7ff; Dan's iPhone: checking a row off mid-list moved the List). When
// something appears ABOVE what you're reading — the "Where are you shopping?" card on a trip's first check-off — a
// browser with CSS scroll anchoring keeps your place by itself; one without it (Safari's support is uneven) pushes
// everything down by the new block's height. keepPlaceAbove(el), called in a layout effect right after `el` was
// inserted (before paint), scrolls by exactly that height when the block sits wholly above the visible area and the
// browser didn't already keep the place. It never moves anything on screen, and never runs twice for one insertion.
//
// The scroll root is the window on a phone upright, the .phone-scroll column on desktop (or a phone sideways). The
// offset "before" is the one the last scroll event saw (startScrollNote): scroll events are delivered after layout, so
// at the layout effect it still holds the offset from before the insertion.

let lastTop = new WeakMap();   // scroll root (window or element) → its offset at the last scroll event
let lastWin = null;

export function noteScroll(e) {
  const t = e && e.target;
  if (!t || t === document || t === document.documentElement || t === document.body) lastWin = window.scrollY;
  else if (typeof t.scrollTop === "number") lastTop.set(t, t.scrollTop);
}

// Watch scroll events everywhere (capture: the column's scroll doesn't bubble). Returns the stop function.
export function startScrollNote(doc = document) {
  lastWin = window.scrollY;
  doc.addEventListener("scroll", noteScroll, { passive: true, capture: true });
  return () => doc.removeEventListener("scroll", noteScroll, { capture: true });
}

// The element that scrolls `el`: the .phone-scroll column when it scrolls, else the window (null).
export function scrollRootOf(el) {
  const col = el && el.closest ? el.closest(".phone-scroll") : null;
  if (col && /(auto|scroll)/.test(getComputedStyle(col).overflowY) && col.scrollHeight > col.clientHeight + 1) return col;
  return null;
}

// → the px it scrolled (0 when it left things alone).
export function keepPlaceAbove(el) {
  if (!el || !el.getBoundingClientRect) return 0;
  const root = scrollRootOf(el);
  const viewTop = root ? root.getBoundingClientRect().top : 0;
  const r = el.getBoundingClientRect();
  if (r.bottom > viewTop + 0.5) return 0;   // on screen or below: nothing above the reader moved
  const now = root ? root.scrollTop : window.scrollY;
  const before = root ? (lastTop.has(root) ? lastTop.get(root) : now) : (lastWin === null ? now : lastWin);
  const moved = now - before;
  if (Math.abs(moved) > 2) return 0;        // the browser kept the place (anchoring), or something else scrolled
  // How far the content after it was pushed: exactly, from the next element with and without the block (margins
  // collapse with its neighbours, so height + margins can overcount). Two forced layouts, before paint, once.
  let h;
  const next = el.nextElementSibling;
  if (next && next.getBoundingClientRect) {
    const withIt = next.getBoundingClientRect().top;
    const display = el.style.display;
    el.style.display = "none";
    const without = next.getBoundingClientRect().top;
    el.style.display = display;
    h = withIt - without;
  } else {
    const cs = getComputedStyle(el);
    h = r.height + (parseFloat(cs.marginTop) || 0) + (parseFloat(cs.marginBottom) || 0);
  }
  if (!(h > 0.5)) return 0;
  if (root) root.scrollTop = now + h; else window.scrollTo(window.scrollX, now + h);
  return h;
}

// tests only
export function _resetKeepPlace() { lastTop = new WeakMap(); lastWin = null; }
