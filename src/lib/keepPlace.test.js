import { keepPlaceAbove, noteScroll, startScrollNote, _resetKeepPlace } from "./keepPlace";

// jsdom has no layout: each test gives the inserted block a rect and the window an offset
const block = (rect, margins = { top: "0px", bottom: "22px" }) => {
  const el = document.createElement("div");
  document.body.appendChild(el);
  el.getBoundingClientRect = () => ({ top: rect.top, bottom: rect.bottom, height: rect.bottom - rect.top, left: 0, right: 0, width: 0 });
  el.style.marginTop = margins.top; el.style.marginBottom = margins.bottom;
  return el;
};
const setY = (y) => { window.scrollY = y; };

describe("keepPlaceAbove: an insertion above the reader keeps their place", () => {
  let scrollTo, stop;
  beforeEach(() => {
    _resetKeepPlace();
    document.body.innerHTML = "";
    scrollTo = jest.fn((x, y) => setY(y));
    window.scrollTo = scrollTo;
    setY(1200);
    stop = startScrollNote();
  });
  afterEach(() => stop());

  test("a block wholly above the screen, no anchoring: scrolls by its height + margins", () => {
    const el = block({ top: -900, bottom: -760 });   // 140 tall, 22 below
    expect(keepPlaceAbove(el)).toBe(162);
    expect(scrollTo).toHaveBeenCalledWith(expect.anything(), 1362);
  });
  test("the browser already kept the place (scroll anchoring moved the offset): leaves it alone", () => {
    const el = block({ top: -900, bottom: -760 });
    setY(1362);   // anchoring applied before the layout effect read
    expect(keepPlaceAbove(el)).toBe(0);
    expect(scrollTo).not.toHaveBeenCalled();
  });
  test("a block on screen (or below): nothing above the reader moved, nothing scrolls", () => {
    expect(keepPlaceAbove(block({ top: 40, bottom: 180 }))).toBe(0);
    expect(keepPlaceAbove(block({ top: 900, bottom: 1040 }))).toBe(0);
    expect(scrollTo).not.toHaveBeenCalled();
  });
  test("the offset before is the last scroll event's: a scroll the reader made counts as theirs", () => {
    setY(800); noteScroll({ target: document });   // the reader scrolled to 800 (an event)
    const el = block({ top: -500, bottom: -360 });
    expect(keepPlaceAbove(el)).toBe(162);
    expect(scrollTo).toHaveBeenCalledWith(expect.anything(), 962);
  });
  test("with a next element: the push is measured on it (collapsed margins), not height + margins", () => {
    const el = block({ top: -900, bottom: -760 });   // 140 tall + 22 margin would say 162
    const next = document.createElement("div"); document.body.appendChild(next);
    next.getBoundingClientRect = () => ({ top: el.style.display === "none" ? -900 : -740 });   // it really moved 160
    expect(keepPlaceAbove(el)).toBe(160);
    expect(scrollTo).toHaveBeenCalledWith(expect.anything(), 1360);
    expect(el.style.display).toBe("");   // put back
  });
  test("nothing to measure: no element, or a zero-height one", () => {
    expect(keepPlaceAbove(null)).toBe(0);
    expect(keepPlaceAbove(block({ top: -10, bottom: -10 }, { top: "0px", bottom: "0px" }))).toBe(0);
  });
});
