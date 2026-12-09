import { renderHook } from "@testing-library/react";
import { useScrollLock, lockScroll, scrollLockCount, forgetHeldScroll } from "./useScrollLock";

// The Add sheet's scroll lock (2026-11-05): the .phone-scroll column (by ref) and the body.
// jsdom does not lay out, so scrollTop is a plain writable property on the element.
function column({ overflow = "", scrollTop = 0 } = {}) {
  const el = document.createElement("div");
  el.className = "phone-scroll";
  el.style.overflow = overflow;
  Object.defineProperty(el, "scrollTop", { value: scrollTop, writable: true, configurable: true });
  document.body.appendChild(el);
  return { el, ref: { current: el } };
}

afterEach(() => { document.body.innerHTML = ""; document.body.style.overflow = ""; });

test("open: .phone-scroll and the body get overflow hidden; close: their previous values come back", () => {
  const { el, ref } = column({ overflow: "auto" });
  document.body.style.overflow = "visible";
  const { rerender } = renderHook(({ on }) => useScrollLock(on, ref), { initialProps: { on: false } });
  expect(el.style.overflow).toBe("auto");
  rerender({ on: true });
  expect(el.style.overflow).toBe("hidden");
  expect(document.body.style.overflow).toBe("hidden");
  rerender({ on: false });
  expect(el.style.overflow).toBe("auto");
  expect(document.body.style.overflow).toBe("visible");
});

test("an empty previous value is restored as empty (the stylesheet's overflow-y applies again)", () => {
  const { el, ref } = column();
  const { unmount } = renderHook(() => useScrollLock(true, ref));
  expect(el.style.overflow).toBe("hidden");
  unmount();
  expect(el.style.overflow).toBe("");
});

test("the column's scrollTop is the same after close as before open", () => {
  const { el, ref } = column({ scrollTop: 640 });
  const { rerender } = renderHook(({ on }) => useScrollLock(on, ref), { initialProps: { on: true } });
  expect(el.scrollTop).toBe(640);
  el.scrollTop = 0;                     // something moved it while locked (focus, a reflow)
  rerender({ on: false });
  expect(el.scrollTop).toBe(640);
});

test("no column (ref not attached): the body is still locked and released", () => {
  const { rerender } = renderHook(({ on }) => useScrollLock(on, { current: null }), { initialProps: { on: true } });
  expect(document.body.style.overflow).toBe("hidden");
  rerender({ on: false });
  expect(document.body.style.overflow).toBe("");
});

// COUNTED (2026-12-07, Dan's iPhone: the List froze until the app was reopened). The + Add picker's lock, then the
// new member welcome's over it; the picker closed first, then the welcome — the welcome put back the picker's "hidden".
describe("overlapping locks", () => {
  test("closed out of order (A on, B on, A off, B off): body and column are released", () => {
    const { el, ref } = column();
    const { rerender: rerenderA } = renderHook(({ on }) => useScrollLock(on, ref), { initialProps: { on: true } });
    const { rerender: rerenderB } = renderHook(({ on }) => useScrollLock(on, ref), { initialProps: { on: true } });
    expect(document.documentElement.getAttribute("data-op-scroll-locks")).toBe("2");
    rerenderA({ on: false });
    expect(document.body.style.overflow).toBe("hidden");   // B still holds it
    expect(el.style.overflow).toBe("hidden");
    rerenderB({ on: false });
    expect(document.body.style.overflow).toBe("");
    expect(el.style.overflow).toBe("");
    expect(document.documentElement.hasAttribute("data-op-scroll-locks")).toBe(false);
    expect(scrollLockCount()).toBe(0);
  });

  test("in order (A on, B on, B off, A off): released, the stylesheet's own inline value back", () => {
    const { el, ref } = column({ overflow: "auto" });
    const { rerender: rerenderA } = renderHook(({ on }) => useScrollLock(on, ref), { initialProps: { on: true } });
    const { rerender: rerenderB } = renderHook(({ on }) => useScrollLock(on, ref), { initialProps: { on: true } });
    rerenderB({ on: false });
    expect(el.style.overflow).toBe("hidden");
    rerenderA({ on: false });
    expect(el.style.overflow).toBe("auto");
  });

  test("unmounted while held (a place switch, a sheet gone): the count drops, nothing left locked", () => {
    const { el, ref } = column();
    const { unmount: unmountA } = renderHook(() => useScrollLock(true, ref));
    const { unmount: unmountB } = renderHook(() => useScrollLock(true, ref));
    unmountB();
    unmountA();
    expect(document.body.style.overflow).toBe("");
    expect(el.style.overflow).toBe("");
    expect(scrollLockCount()).toBe(0);
  });

  test("the splash's body-only lock and a sheet's: the splash goes first, the sheet's close releases the body", () => {
    const { ref } = column();
    const { unmount: unmountSplash } = renderHook(() => useScrollLock(true));
    const { rerender: rerenderSheet } = renderHook(({ on }) => useScrollLock(on, ref), { initialProps: { on: true } });
    unmountSplash();
    expect(document.body.style.overflow).toBe("hidden");
    rerenderSheet({ on: false });
    expect(document.body.style.overflow).toBe("");
  });

  test("lockScroll's release is idempotent", () => {
    const off = lockScroll(null);
    const other = lockScroll(null);
    off(); off();
    expect(document.body.style.overflow).toBe("hidden");
    other();
    expect(document.body.style.overflow).toBe("");
  });

  test("the column's scrollTop comes back from the first lock, on the last release", () => {
    const { el, ref } = column({ scrollTop: 500 });
    const { rerender: rerenderA } = renderHook(({ on }) => useScrollLock(on, ref), { initialProps: { on: true } });
    el.scrollTop = 0;
    const { rerender: rerenderB } = renderHook(({ on }) => useScrollLock(on, ref), { initialProps: { on: true } });
    rerenderA({ on: false });
    expect(el.scrollTop).toBe(0);
    rerenderB({ on: false });
    expect(el.scrollTop).toBe(500);
  });
});

// A navigation reset (2026-12-08, prompt 6c07180): after a tab or place switch the app lands at the top; a lock held
// across the switch must not scroll the NEW view back to the old view's offset when it releases.
describe("a navigation reset while a lock is held", () => {
  test("the release restores overflow but leaves the reset's scroll (0), not the old view's 500", () => {
    const { el, ref } = column({ scrollTop: 500 });
    const release = lockScroll(ref.current);
    el.scrollTop = 0;          // the switch lands at the top
    forgetHeldScroll();
    release();
    expect(el.scrollTop).toBe(0);
    expect(el.style.overflow).toBe("");
    expect(document.body.style.overflow).toBe("");
    expect(scrollLockCount()).toBe(0);
  });
  test("overlapping locks: forgotten for both; a lock taken AFTER the reset keeps its own position", () => {
    const { el, ref } = column({ scrollTop: 400 });
    const a = lockScroll(ref.current);
    forgetHeldScroll();
    el.scrollTop = 0;
    a();
    expect(el.scrollTop).toBe(0);
    el.scrollTop = 120;        // scrolled on the new view, then a sheet opens and closes
    const b = lockScroll(ref.current);
    el.scrollTop = 0;
    b();
    expect(el.scrollTop).toBe(120);
  });
  test("with nothing held it is a no-op", () => {
    expect(() => forgetHeldScroll()).not.toThrow();
    expect(scrollLockCount()).toBe(0);
  });
});
