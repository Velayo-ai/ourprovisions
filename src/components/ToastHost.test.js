/* eslint-disable testing-library/no-node-access, testing-library/no-container --
   The host is a <body> child found by its class, and the placement is held on App.js's CSS source. */
// ONE TOAST PLACEMENT (Dan 2026-12-19, prompt 105e71c): every toast renders in the one host (ToastHost: the bottom status
// stack, a <body> child), bottom-centred in the same place, above the keyboard, over every sheet, above the home bar.
// No per-screen positions and no top anchor remain.
import React from "react";
import { render, screen, fireEvent, act, waitFor } from "@testing-library/react";
import { ToastHost, ToastPortal } from "./ToastHost";
import { ListPicker } from "../App";

// App.js pulls in the RUM libraries; jest hoists these above the imports.
jest.mock("@splunk/otel-web", () => ({ __esModule: true, default: { init: () => {}, setGlobalAttributes: () => {} } }));
jest.mock("@splunk/otel-web-session-recorder", () => ({ __esModule: true, default: { init: () => {} } }));

const fs = require("fs");
const path = require("path");
const APP = fs.readFileSync(path.join(__dirname, "..", "App.js"), "utf8");
const HOST = fs.readFileSync(path.join(__dirname, "ToastHost.js"), "utf8");
const host = () => document.body.querySelector(":scope > .bottom-stack");

// a stand-in visual viewport, as tools/harness/local/sheet-keyboard.js: innerHeight minus a keyboard the test sets
function fakeViewport() {
  const et = new EventTarget();
  let kb = 0;
  const vv = {
    get height() { return window.innerHeight - kb; }, get offsetTop() { return 0; }, get width() { return window.innerWidth; },
    addEventListener: (...a) => et.addEventListener(...a), removeEventListener: (...a) => et.removeEventListener(...a),
  };
  Object.defineProperty(window, "visualViewport", { configurable: true, get: () => vv });
  return (px) => { kb = px; et.dispatchEvent(new Event("resize")); };
}

describe("the one host", () => {
  afterEach(() => { delete window.visualViewport; });

  test("it is a <body> child holding every toast it's given, plus the slot for the picker's line", () => {
    const { container } = render(<ToastHost slotRef={() => {}}><div className="op-toast">Saved</div></ToastHost>);
    expect(container.querySelector(".bottom-stack")).toBeNull();   // not in place: portalled
    const h = host();
    expect(h).not.toBeNull();
    expect(h.querySelector(".op-toast").textContent).toBe("Saved");
    expect(h.lastElementChild.className).toBe("toast-slot");
  });

  test("the keyboard lifts it: --op-kb-inset is the keyboard's reach from the visual viewport, gone when it closes", async () => {
    const kb = fakeViewport();
    render(<ToastHost slotRef={() => {}} />);
    expect(host().style.getPropertyValue("--op-kb-inset")).toBe("");
    act(() => kb(380));
    await waitFor(() => expect(host().style.getPropertyValue("--op-kb-inset")).toBe("380px"));
    act(() => kb(40));   // under 80 px: browser chrome, not a keyboard
    await waitFor(() => expect(host().style.getPropertyValue("--op-kb-inset")).toBe(""));
  });

  test("ToastPortal draws only in a host: none given → nothing at all", () => {
    const { container, unmount } = render(<ToastPortal host={null}><div className="pick-toast">x</div></ToastPortal>);
    expect(container.innerHTML).toBe("");
    expect(document.querySelector(".pick-toast")).toBeNull();
    unmount();
    const slot = document.createElement("div");
    document.body.appendChild(slot);
    render(<ToastPortal host={slot}><div className="pick-toast">y</div></ToastPortal>);
    expect(slot.querySelector(".pick-toast").textContent).toBe("y");
    slot.remove();
  });
});

describe("the item picker's line goes through the host", () => {
  test("an error from + Add shows in the host's slot (role status, its text), never inside the picker", async () => {
    let slotEl = null;
    render(<ToastHost slotRef={(el) => { slotEl = el; }} />);
    render(
      <ListPicker search={{ open: true, show: () => {}, hide: () => {}, inputRef: React.createRef(), viewRef: React.createRef(), viewBox: null, setViewBox: () => {} }}
        items={[]} statusOf={() => "off"} hiddenFor={() => null}
        onAdd={() => {}} onCreate={async () => ({ kind: "error", text: "Couldn't add that. Try again." })} onReveal={() => {}} onUndo={() => {}} onTapListed={() => {}} onClosed={() => {}}
        toastHost={slotEl} />,
    );
    fireEvent.change(screen.getByPlaceholderText("Type, or scroll and tap"), { target: { value: "Saffron" } });
    fireEvent.click(screen.getByText((_, el) => el?.classList?.contains("pick-create")));
    const line = await screen.findByRole("status");
    expect(line.textContent).toBe("Couldn't add that. Try again.");
    expect(line.className).toBe("pick-toast");
    expect(slotEl.contains(line)).toBe(true);
    expect(line.closest(".ask-search")).toBeNull();
  });
});

describe("one placement, held on the source", () => {
  const css = (sel) => [...APP.matchAll(/^[ \t]*([^{}\n/][^{}\n]*)\{([^}]*)\}/gm)].filter((m) => /^(\.|body|:root)/.test(m[1].trim())).map((m) => `${m[1]}{${m[2]}}`).filter((r) => r.includes(sel));   // CSS rules only

  test("bottom-centred: 92 px over the bottom (150 with the Wrap Up bar), the home-bar inset, the frame's edge, above the keyboard", () => {
    const [base] = css(".bottom-stack {");
    expect(base).toMatch(/position: fixed; left: 50%; transform: translateX\(-50%\); z-index: 2500;/);
    expect(base).toMatch(/--op-toast-above: 92px;/);
    expect(base).toContain("bottom: max(calc(var(--op-toast-frame, 0px) + var(--op-toast-above) + var(--op-inset-bottom)), calc(var(--op-kb-inset, 0px) + 12px));");
    expect(APP).toContain("body:has(.wrapbar):not(:has(.modal-overlay, .rv-scrim, .rv-psheet-scrim, .lib-type-scrim, .item-picker.open, .meals-feeder.open, .board-menu-backdrop, .ask-editor)) .bottom-stack { --op-toast-above: 150px; }");
    const D = "$";   // the source's template text, ${COLUMN_MAX_WIDTH}
    expect(APP).toContain(`:root { --op-toast-frame: 24px; --op-toast-max-w: calc(min(${D}{COLUMN_MAX_WIDTH}px, 100vw - 48px) * 0.9); }`);
  });

  test("no top placement and no other position: every .bottom-stack rule sets no top, the sheet rule is gone", () => {
    const rules = css(".bottom-stack");
    expect(rules.length).toBeGreaterThan(0);
    for (const r of rules) expect(r).not.toMatch(/(^|[\s;{])top:/);
    expect(APP).not.toMatch(/body:has\(\.modal-overlay\) \.bottom-stack/);
    // over every sheet: above the picker (2100) and the Ask screens (2000)
    expect(Number(css(".bottom-stack {")[0].match(/z-index: (\d+)/)[1])).toBeGreaterThan(2100);
  });

  test("every toast goes through the one host: the stack is ToastHost, and no toast positions itself", () => {
    expect(HOST).toContain('className="bottom-stack"');
    expect(APP).not.toContain('className="bottom-stack"');
    const start = APP.indexOf("<ToastHost slotRef={setToastSlot}>");
    const end = APP.indexOf("</ToastHost>");
    expect(start).toBeGreaterThan(0);
    expect(end).toBeGreaterThan(start);
    const inHost = APP.slice(start, end);
    for (const surface of ["<OfflineNote />", 'className="op-problem"', "className={`op-toast", "<VersionNotice", "className={`check-undo"]) {
      expect(inHost).toContain(surface);
      expect(inHost.split(surface).length).toBe(APP.split(surface).length);   // every place it's drawn is in the host
    }
    // the picker's line: only through ToastPortal, and its CSS carries no position
    expect(APP.match(/className="pick-toast"/g)).toHaveLength(1);
    expect(APP).toMatch(/<ToastPortal host=\{toastHost\}>\s*<div className="pick-toast" role="status">/);
    const [pick] = css(".pick-toast {");
    expect(pick).not.toMatch(/position|bottom:|top:|left:|right:/);
    for (const r of [...css(".op-toast"), ...css(".check-undo"), ...css(".offline-note"), ...css(".op-version-notice")]) expect(r).not.toMatch(/position: (fixed|absolute)/);
  });
});
