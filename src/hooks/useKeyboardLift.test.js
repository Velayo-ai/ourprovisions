/* eslint-disable testing-library/no-node-access -- the hook works on raw DOM (fixed scrims, focus, inline styles), so the test does too */
// Run: CI=true npx react-scripts test --watchAll=false src/hooks/useKeyboardLift
// Sheets ride above the on-screen keyboard (Dan's iPhone 2026-12-06): the pure parts, and the hook on a fake
// visualViewport (a fixed scrim fitted to the visible area while a field in it has focus; put back exactly after).
import React from "react";
import { render, act } from "@testing-library/react";
import { isTextEntry, keyboardBox, sheetOverlayOf, useKeyboardLift } from "./useKeyboardLift";

function fakeViewport(height) {
  const et = new EventTarget();
  const vv = { height, width: 390, offsetTop: 0, offsetLeft: 0, addEventListener: (...a) => et.addEventListener(...a), removeEventListener: (...a) => et.removeEventListener(...a) };
  vv.set = (h) => { vv.height = h; et.dispatchEvent(new Event("resize")); };
  return vv;
}
const frames = () => act(() => new Promise((r) => setTimeout(r, 60)));

describe("useKeyboardLift", () => {
  const realVV = Object.getOwnPropertyDescriptor(window, "visualViewport");
  afterEach(() => {
    if (realVV) Object.defineProperty(window, "visualViewport", realVV); else delete window.visualViewport;
    document.body.innerHTML = "";
  });

  test("text entry: text-like inputs and textareas, never buttons, checkboxes or files", () => {
    const mk = (tag, type) => { const e = document.createElement(tag); if (type) e.setAttribute("type", type); return e; };
    expect(isTextEntry(mk("input"))).toBe(true);
    expect(isTextEntry(mk("input", "email"))).toBe(true);
    expect(isTextEntry(mk("input", "date"))).toBe(true);
    expect(isTextEntry(mk("textarea"))).toBe(true);
    expect(isTextEntry(mk("input", "checkbox"))).toBe(false);
    expect(isTextEntry(mk("input", "file"))).toBe(false);
    expect(isTextEntry(mk("button"))).toBe(false);
    expect(isTextEntry(null)).toBe(false);
  });

  test("the keyboard is up when the visible height is at least 80px short of the layout height", () => {
    expect(keyboardBox({ innerHeight: 844, visualViewport: { height: 844, offsetTop: 0 } }).up).toBe(false);
    expect(keyboardBox({ innerHeight: 844, visualViewport: { height: 790, offsetTop: 0 } }).up).toBe(false);
    expect(keyboardBox({ innerHeight: 844, visualViewport: { height: 464, offsetTop: 0 } })).toEqual({ up: true, top: 0, height: 464, inset: 380 });
    expect(keyboardBox({ innerHeight: 844 }).up).toBe(false);   // no API: nothing moves
  });

  test("the overlay: a .modal-overlay scrim fits; the picker's own view (.ask-search) and the app frame are left alone", () => {
    document.body.innerHTML = `
      <div class="modal-overlay" style="position: fixed"><div class="modal"><input id="a"></div></div>
      <div class="ask-search" style="position: fixed"><input id="b"></div>
      <div class="app-root" style="position: fixed"><input id="c"></div>`;
    expect(sheetOverlayOf(document.getElementById("a"))).toEqual({ el: document.querySelector(".modal-overlay"), mode: "fit" });
    expect(sheetOverlayOf(document.getElementById("b"))).toBeNull();
    expect(sheetOverlayOf(document.getElementById("c"))).toBeNull();
  });

  test("focus + keyboard: the scrim fits the visible area, the root gets --op-vv-h; blur: its own inline inset is back", async () => {
    const vv = fakeViewport(window.innerHeight);
    Object.defineProperty(window, "visualViewport", { configurable: true, value: vv });
    function Host() { useKeyboardLift(); return null; }
    render(<Host />);
    const scrim = document.createElement("div");
    scrim.className = "modal-overlay";
    scrim.setAttribute("style", "position: fixed; top: 0px; right: 0px; bottom: 0px; left: 0px;");   // longhands: jsdom does not parse the inset shorthand (browsers expand it)
    scrim.innerHTML = `<div role="dialog"><input id="name"></div>`;
    document.body.appendChild(scrim);
    const input = document.getElementById("name");
    act(() => { input.focus(); });
    await frames();
    expect(scrim.hasAttribute("data-op-kb-lift")).toBe(false);   // focus alone: no keyboard yet, nothing moves
    act(() => { vv.set(window.innerHeight - 380); });
    await frames();
    expect(scrim.getAttribute("data-op-kb-lift")).toBe("fit");
    expect(scrim.style.height).toBe(`${window.innerHeight - 380}px`);
    expect(scrim.style.top).toBe("0px");
    expect(document.documentElement.style.getPropertyValue("--op-vv-h")).toBe(`${window.innerHeight - 380}px`);
    act(() => { input.blur(); vv.set(window.innerHeight); });
    await frames();
    expect(scrim.hasAttribute("data-op-kb-lift")).toBe(false);
    expect(scrim.style.top).toBe("0px");          // the scrim's own inset: 0, as it was
    expect(scrim.style.bottom).toBe("0px");
    expect(scrim.style.height).toBe("");
    expect(document.documentElement.style.getPropertyValue("--op-vv-h")).toBe("");
  });

  test("the whole-screen backdrop: a fitted layer's colour goes to --op-kb-backdrop (read before the mark); dropped with the lift", async () => {
    const vv = fakeViewport(window.innerHeight);
    Object.defineProperty(window, "visualViewport", { configurable: true, value: vv });
    function Host() { useKeyboardLift(); return null; }
    render(<Host />);
    const scrim = document.createElement("div");
    scrim.className = "modal-overlay";
    scrim.setAttribute("style", "position: fixed; top: 0px; right: 0px; bottom: 0px; left: 0px; background-color: rgba(44, 26, 14, 0.55);");
    scrim.innerHTML = `<div role="dialog"><input id="item"></div>`;
    document.body.appendChild(scrim);
    const input = document.getElementById("item");
    act(() => { input.focus(); });
    act(() => { vv.set(window.innerHeight - 380); });
    await frames();
    expect(scrim.getAttribute("data-op-kb-lift")).toBe("fit");
    expect(scrim.style.getPropertyValue("--op-kb-backdrop")).toBe("rgba(44, 26, 14, 0.55)");
    act(() => { vv.set(window.innerHeight - 300); });   // the keyboard settles: still the layer's own colour
    await frames();
    expect(scrim.style.getPropertyValue("--op-kb-backdrop")).toBe("rgba(44, 26, 14, 0.55)");
    act(() => { input.blur(); vv.set(window.innerHeight); });
    await frames();
    expect(scrim.style.getPropertyValue("--op-kb-backdrop")).toBe("");
    expect(scrim.style.backgroundColor).toBe("rgba(44, 26, 14, 0.55)");   // its own inline colour untouched
  });

  test("App.js paints it: a fitted layer is transparent and its fixed ::before covers the whole screen behind its content", () => {
    const APP = require("fs").readFileSync(require("path").join(__dirname, "..", "App.js"), "utf8");
    expect(APP).toContain('[data-op-kb-lift="fit"] { background: transparent !important; }');
    expect(APP).toMatch(/\[data-op-kb-lift="fit"\]::before \{ content: ""; position: fixed; top: -50vh; bottom: -50vh; left: 0; right: 0; z-index: -1; background: var\(--op-kb-backdrop, transparent\); \}/);
  });
});
