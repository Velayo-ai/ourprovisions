import { useEffect } from "react";

// useScrollLock — while `active`, the page behind a sheet cannot scroll (2026-11-05, the Add sheet:
// the list scrolled behind it and the rubber-band fed visualViewport scroll events into the lift).
//
// Two scroll roots, as scrollToTop knows: at ≥ COLUMN_MIN_WIDTH (desktop, and a phone on its
// side) the .phone-scroll column scrolls and the document does not; below it (a phone upright) the
// column is a plain block and the document scrolls. So both are locked: the column by ref (passed
// down from ShoppingListApp; no document query) and the body. Each gets overflow hidden, and its
// previous inline value back on release. The column's scrollTop is read before the lock and put
// back after the release, so closing the sheet leaves the list exactly where it was.
//
// COUNTED (2026-12-07, Dan's iPhone: the List stopped scrolling until the app was reopened). Locks overlap: the
// + Add picker's, the new member welcome's (it opens over the picker when the first adds make a new place's list
// non-empty), the Ask screens', the splash's. Each lock used to save the element's inline overflow on open and put
// it back on close, so when they closed out of order the last one put back another lock's "hidden" — the picker
// closed, then the welcome closed on a place switch and restored the picker's "hidden": body and column stayed
// locked for good. Now each element keeps one count: the first lock saves its own inline overflow (and the column's
// scrollTop), every lock adds one, and only the last release puts them back — any order, any unmount path.
// The live count is on <html data-op-scroll-locks> while any lock is held (the walks read it; absent = 0).
//
// iOS ignores overflow for touch, so this is half the fix: the sheet's scrim is touch-action none
// (see .add-sheet-scrim), which is what keeps a drag on the dimmed area off the page.
const held = new Map();   // element → { count, overflow (its own inline value), top (scrollTop at the first lock) }
let locks = 0;            // locks held now (each holds the body, and the column when it has one)

function total() {
  return locks;
}

function mark() {
  if (typeof document === "undefined") return;
  const n = total();
  if (n > 0) document.documentElement.setAttribute("data-op-scroll-locks", String(n));
  else document.documentElement.removeAttribute("data-op-scroll-locks");
}

function hold(el, keepTop) {
  const h = held.get(el);
  if (h) { h.count += 1; return; }
  held.set(el, { count: 1, overflow: el.style.overflow, top: keepTop ? el.scrollTop : null });
  el.style.overflow = "hidden";
}

function release(el) {
  const h = held.get(el);
  if (!h) return;
  h.count -= 1;
  if (h.count > 0) return;
  held.delete(el);
  el.style.overflow = h.overflow;
  if (h.top !== null && el.scrollTop !== h.top) el.scrollTop = h.top;
}

// Hold the lock imperatively; returns its release (idempotent). useScrollLock is this in an effect.
export function lockScroll(root) {
  if (typeof document === "undefined") return () => {};
  const body = document.body;
  hold(body, false);
  if (root) hold(root, true);
  locks += 1;
  mark();
  let done = false;
  return () => {
    if (done) return;
    done = true;
    release(body);
    if (root) release(root);
    locks -= 1;
    mark();
  };
}

// The number of locks held now (0 when the page scrolls).
export function scrollLockCount() {
  return total();
}

// A NAVIGATION RESET (2026-12-08, prompt 6c07180: land with the header showing after a tab or place switch). A lock
// saved the column's scrollTop for the view it opened over; once the app has moved to another view or place, putting
// that position back would scroll the NEW view to an old view's offset. Forget the saved positions of every lock held
// now: their releases still restore overflow (the lock's real job), but leave the scroll where the reset put it.
// Locks taken after this call save their own fresh position as usual.
export function forgetHeldScroll() {
  held.forEach((h) => { h.top = null; });
}

export function useScrollLock(active, rootRef) {
  useEffect(() => {
    if (!active || typeof document === "undefined") return undefined;
    return lockScroll(rootRef && rootRef.current);
  }, [active, rootRef]);
}

export default useScrollLock;
