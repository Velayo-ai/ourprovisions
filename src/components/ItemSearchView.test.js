// ItemSearchView's no-leak guard and a MARKED INNER SCROLLER (2026-12-15, Dan's iPhone on prod 67d8019: the aisle
// sheet's list in Add to our list wouldn't scroll). A vertical scroller drawn over the list carries
// data-scroller="y"; a drag that starts in it is allowed while it can still move that way, and prevented at its
// ends and everywhere outside a scroller, so the page behind never moves.
import { render, act } from "@testing-library/react";
import { ItemSearchView, useItemSearch } from "./ItemSearchView";

const fs = require("fs");
const path = require("path");

let handle = null;
function Host({ marked = true }) {
  const search = useItemSearch();
  handle = search;
  return (
    <ItemSearchView search={search} onClose={() => search.hide()} query="Seven Layer Dip" onQuery={() => {}} label="Add to our list"
      listTestId="list-picker"
      overlay={(
        <div className="sheet-back">
          <div className="sheet-head">Add to</div>
          <div className="sheet-list" {...(marked ? { "data-scroller": "y" } : {})}>
            <button type="button" className="opt">Beverages</button>
          </div>
        </div>
      )}>
      <button type="button" className="row">Dip</button>
    </ItemSearchView>
  );
}

const touch = (type, target, y, n = 1) => {
  const e = new Event(type, { bubbles: true, cancelable: true });
  e.touches = Array.from({ length: n }, () => ({ clientY: y, clientX: 50 }));
  target.dispatchEvent(e);
  return e.defaultPrevented;
};
const size = (el, { scrollTop, scrollHeight = 600, clientHeight = 200 }) => {
  Object.defineProperty(el, "scrollTop", { configurable: true, value: scrollTop });
  Object.defineProperty(el, "scrollHeight", { configurable: true, value: scrollHeight });
  Object.defineProperty(el, "clientHeight", { configurable: true, value: clientHeight });
};
function open(props) {
  render(<Host {...props} />);
  act(() => handle.show());
  return {
    sheetList: document.querySelector(".sheet-list"),
    opt: document.querySelector(".opt"),
    head: document.querySelector(".sheet-head"),
    list: document.querySelector('[data-testid="list-picker"]'),
  };
}

describe("a marked inner scroller (data-scroller=\"y\")", () => {
  test("mid-way, a drag either way scrolls it (not prevented)", () => {
    const { sheetList, opt } = open();
    size(sheetList, { scrollTop: 100 });
    touch("touchstart", opt, 300);
    expect(touch("touchmove", opt, 280)).toBe(false);   // finger up: towards its end
    expect(touch("touchmove", opt, 320)).toBe(false);   // finger down: towards its top
  });
  test("at its end, a drag further is prevented (nothing chains out); back the other way is not", () => {
    const { sheetList, opt } = open();
    size(sheetList, { scrollTop: 400 });                // 600 − 200
    touch("touchstart", opt, 300);
    expect(touch("touchmove", opt, 280)).toBe(true);
    expect(touch("touchmove", opt, 320)).toBe(false);
  });
  test("at its top, a drag down is prevented; a second finger is prevented", () => {
    const { sheetList, opt } = open();
    size(sheetList, { scrollTop: 0 });
    touch("touchstart", opt, 300);
    expect(touch("touchmove", opt, 340)).toBe(true);
    expect(touch("touchmove", opt, 300)).toBe(false);
    expect(touch("touchmove", opt, 280, 2)).toBe(true);
  });
  test("it is judged by its own scroll, not the list's: the list at its end doesn't block it", () => {
    const { sheetList, opt, list } = open();
    size(list, { scrollTop: 400 });                     // the list behind can't go further down
    size(sheetList, { scrollTop: 0 });                  // the sheet can
    touch("touchstart", opt, 300);
    expect(touch("touchmove", opt, 280)).toBe(false);
  });
  test("a drag outside every scroller (the sheet's head) is prevented", () => {
    const { sheetList, head } = open();
    size(sheetList, { scrollTop: 100 });
    touch("touchstart", head, 300);
    expect(touch("touchmove", head, 280)).toBe(true);
    expect(touch("touchmove", head, 320)).toBe(true);
  });
  test("unmarked, the same scroller is blocked (the prod bug), so the mark is what lets it move", () => {
    const { sheetList, opt } = open({ marked: false });
    size(sheetList, { scrollTop: 100 });
    touch("touchstart", opt, 300);
    expect(touch("touchmove", opt, 280)).toBe(true);
  });
  test("the list itself keeps its rule", () => {
    const { list } = open();
    size(list, { scrollTop: 100 });
    const row = document.querySelector(".row");
    touch("touchstart", row, 300);
    expect(touch("touchmove", row, 280)).toBe(false);
    size(list, { scrollTop: 400 });
    touch("touchstart", row, 300);
    expect(touch("touchmove", row, 280)).toBe(true);
  });
});

describe("the aisle sheet (App.js, the List feeder)", () => {
  const APP = fs.readFileSync(path.join(__dirname, "..", "App.js"), "utf8");
  test("its list carries the mark and scrolls inside the sheet", () => {
    expect(APP).toContain('<div className="pick-aisle-sheet-list" data-scroller="y">');
    expect(APP).toMatch(/\.pick-aisle-sheet-list \{ flex: 1 1 auto; min-height: 0; overflow-y: auto;[^}]*overscroll-behavior: contain; \}/);
  });
  test("it is drawn in the view's overlay, filling the view, so it follows the visible area (ends above the keyboard)", () => {
    expect(APP).toContain("overlay={aisleSheet || null}>");   // the picker's toast left the overlay for the one toast host (105e71c)
    expect(APP).toMatch(/\.pick-aisle-sheet-back \{ position: absolute; inset: 0;/);
    expect(APP).toMatch(/\.pick-aisle-sheet \{ width: 100%; max-height: 55%; display: flex; flex-direction: column;/);
  });
  test("Other is appended after the household's aisles when it has none of that name (Dan 2026-12-15: keep it so)", () => {
    expect(APP).toContain('...(categories.some((cat) => cat.rawName === "Other") ? [] : [{ rawName: "Other", label: "Other", glyph: categoryGlyph("Other") }]),\n    ],');
  });
});
