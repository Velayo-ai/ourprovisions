// The keyboard readout (2026-12-20, prompt 7e108cb): dev / preview only, off until ?kbdebug=1 or a 1 s hold on a
// sheet's title; it only reads and draws pointer-events: none.
import { render, fireEvent, act } from "@testing-library/react";
import { KbDebug, KB_DEBUG_ON, KB_DEBUG_KEY, kbDebugFromSearch, kbDebugInitial } from "./KbDebug";

const box = () => document.querySelector('[data-op-kb-debug="box"]');
const Sheet = () => (
  <div className="modal-overlay">
    <div className="modal op-pinned-head" role="dialog" aria-label="View and filter">
      <div className="sheet-head"><h2>View &amp; filter</h2></div>
      <div className="sheet-body"><input aria-label="New category" /></div>
    </div>
  </div>
);

beforeEach(() => { window.localStorage.clear(); jest.useFakeTimers(); });
afterEach(() => { jest.useRealTimers(); });

test("the gate: a build-time constant, rendered once in App behind it", () => {
  expect(KB_DEBUG_ON).toBe(true);   // the test build is not production
  const src = require("fs").readFileSync(require("path").join(__dirname, "..", "App.js"), "utf8");
  expect(src).toMatch(/\{KB_DEBUG_ON && <KbDebug \/>\}/);
  expect(src.match(/<KbDebug /g)).toHaveLength(1);
  const own = require("fs").readFileSync(require("path").join(__dirname, "KbDebug.js"), "utf8");
  expect(own).toMatch(/KB_DEBUG_ON = process\.env\.REACT_APP_DEPLOY_ENV !== "production"/);
});

test("?kbdebug=1 turns it on and remembers it; ?kbdebug=0 turns it off; anything else keeps what is stored", () => {
  expect(kbDebugFromSearch("?kbdebug=1")).toBe(true);
  expect(kbDebugFromSearch("?x=2&kbdebug=0")).toBe(false);
  expect(kbDebugFromSearch("?kbdebug=yes")).toBeNull();
  expect(kbDebugFromSearch("")).toBeNull();
  expect(kbDebugInitial("")).toBe(false);
  expect(kbDebugInitial("?kbdebug=1")).toBe(true);
  expect(window.localStorage.getItem(KB_DEBUG_KEY)).toBe("1");
  expect(kbDebugInitial("")).toBe(true);
  expect(kbDebugInitial("?kbdebug=0")).toBe(false);
  expect(window.localStorage.getItem(KB_DEBUG_KEY)).toBeNull();
});

test("off by default; a 1 s hold on a sheet's title turns it on (reads only, pointer-events none); another turns it off", () => {
  render(<><Sheet /><KbDebug /></>);
  expect(box()).toBeNull();
  const title = document.querySelector(".sheet-head h2");
  fireEvent.pointerDown(title);
  act(() => { jest.advanceTimersByTime(900); });
  fireEvent.pointerUp(title);
  act(() => { jest.advanceTimersByTime(500); });
  expect(box()).toBeNull();
  fireEvent.pointerDown(document.querySelector(".sheet-body input"));   // not a title: nothing
  act(() => { jest.advanceTimersByTime(1200); });
  expect(box()).toBeNull();
  fireEvent.pointerDown(title);
  act(() => { jest.advanceTimersByTime(1000); });
  expect(box()).not.toBeNull();
  expect(window.localStorage.getItem(KB_DEBUG_KEY)).toBe("1");
  for (const k of ["box", "red", "blue"]) {
    const el = document.querySelector(`[data-op-kb-debug="${k}"]`);
    expect(el.style.pointerEvents).toBe("none");
    expect(el.parentElement).toBe(document.body);
  }
  act(() => { jest.advanceTimersByTime(50); });
  expect(box().textContent).toMatch(/^KB · /);
  expect(box().textContent).toMatch(/kbBox up/);
  expect(box().textContent).toMatch(/sheet maxH/);
  fireEvent.pointerDown(title);
  act(() => { jest.advanceTimersByTime(1000); });
  expect(box()).toBeNull();
  expect(window.localStorage.getItem(KB_DEBUG_KEY)).toBeNull();
});
