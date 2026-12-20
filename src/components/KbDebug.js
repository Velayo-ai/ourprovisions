import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { keyboardBox } from "../hooks/useKeyboardLift";

// THE KEYBOARD READOUT (2026-12-20, prompt 7e108cb; dev / preview only). On Dan's iPhone View & filter's New category
// stayed behind the keyboard while New item's sheet rode above it, and the harness (a stand-in visualViewport) passed
// both, so this measures what the real phone reports. NO BEHAVIOUR: it only reads, its listeners are passive, and
// everything it draws is pointer-events: none.
//
// NEVER IN A PRODUCTION BUILD: KB_DEBUG_ON is the same build-time comparison as BUILD_TAG_ON / ASK_SEARCH_DEBUG.
// Vercel sets REACT_APP_DEPLOY_ENV = "production" for Production; CRA inlines it, the constant folds to false and
// `KB_DEBUG_ON && <KbDebug />` drops out of the bundle.
//
// ON / OFF: ?kbdebug=1 / ?kbdebug=0 in the address (Safari), or a 1-second hold on any sheet's title (.sheet-head h2,
// .modal h2: the Home Screen app has no address bar). Remembered in localStorage (op_kb_debug).
//
// It shows, every frame, in a box at the top of the VISIBLE area (top = visualViewport.offsetTop):
//   vv h / offsetTop / pageTop / scale; innerHeight, scrollY, the html element's clientHeight; standalone or not;
//   keyboardBox (what useKeyboardLift decides); --op-vv-h on the root and the computed --op-inset-top;
//   the focused element and its rect; the scrim (.modal-overlay or the lifted layer): its data-op-kb-lift, inline
//   top / height, rect; the sheet in it: computed max-height, rect; its .sheet-body scroll;
//   the last 6 events (focusin / focusout, visualViewport resize / scroll, window resize / scroll) with vv h / top.
// And two lines across the screen: RED where the visual viewport says the visible area ends (offsetTop + height,
// the keyboard's top as useKeyboardLift believes it), BLUE at the open sheet's bottom edge.
export const KB_DEBUG_ON = process.env.REACT_APP_DEPLOY_ENV !== "production";
export const KB_DEBUG_KEY = "op_kb_debug";
const HOLD_MS = 1000;
const TITLE = ".sheet-head h2, .modal h2";

// ?kbdebug=1 → true, ?kbdebug=0 → false, anything else → null (keep what's stored).
export function kbDebugFromSearch(search) {
  try {
    const v = new URLSearchParams(search || "").get("kbdebug");
    if (v === "1") return true;
    if (v === "0") return false;
  } catch (e) { /* old engines */ }
  return null;
}
const readStored = () => { try { return window.localStorage.getItem(KB_DEBUG_KEY) === "1"; } catch (e) { return false; } };
const writeStored = (on) => { try { if (on) window.localStorage.setItem(KB_DEBUG_KEY, "1"); else window.localStorage.removeItem(KB_DEBUG_KEY); } catch (e) { /* private mode */ } };
export function kbDebugInitial(search) {
  const fromUrl = kbDebugFromSearch(search);
  if (fromUrl !== null) { writeStored(fromUrl); return fromUrl; }
  return readStored();
}

const r = (n) => (typeof n === "number" && isFinite(n) ? String(Math.round(n)) : "–");
export const describeEl = (el) => {
  if (!el || !el.tagName) return "none";
  const tag = el.tagName.toLowerCase();
  const cls = typeof el.className === "string" && el.className ? "." + el.className.trim().split(/\s+/).slice(0, 2).join(".") : "";
  const label = el.getAttribute && (el.getAttribute("aria-label") || el.getAttribute("placeholder"));
  return tag + cls + (label ? ` "${String(label).slice(0, 24)}"` : "");
};
const rect = (el) => { if (!el) return "–"; const b = el.getBoundingClientRect(); return `${r(b.top)}–${r(b.bottom)}`; };

const BOX = {
  position: "fixed", left: "4px", top: "0px", zIndex: 99999, pointerEvents: "none", maxWidth: "min(300px, 78vw)",
  background: "rgba(0,0,0,0.78)", color: "#9EF59E", font: "10px/12px ui-monospace, Menlo, monospace",
  padding: "4px 6px", borderRadius: "4px", whiteSpace: "pre-wrap", wordBreak: "break-all",
};
const LINE = { position: "fixed", left: 0, right: 0, height: "0px", zIndex: 99998, pointerEvents: "none" };

export function KbDebug() {
  const [on, setOn] = useState(() => (typeof window === "undefined" ? false : kbDebugInitial(window.location.search)));
  const box = useRef(null);
  const red = useRef(null);
  const blue = useRef(null);
  const log = useRef([]);

  // The toggle: a 1 s hold on a sheet's title, anywhere in the app (capture, passive: nothing is prevented).
  useEffect(() => {
    let timer = null;
    const clear = () => { if (timer !== null) { clearTimeout(timer); timer = null; } };
    const start = (e) => {
      clear();
      if (!(e.target && e.target.closest && e.target.closest(TITLE))) return;
      timer = setTimeout(() => { timer = null; setOn((v) => { writeStored(!v); return !v; }); }, HOLD_MS);
    };
    const opts = { capture: true, passive: true };
    document.addEventListener("pointerdown", start, opts);
    document.addEventListener("pointerup", clear, opts);
    document.addEventListener("pointercancel", clear, opts);
    return () => {
      clear();
      document.removeEventListener("pointerdown", start, opts);
      document.removeEventListener("pointerup", clear, opts);
      document.removeEventListener("pointercancel", clear, opts);
    };
  }, []);

  useEffect(() => {
    if (!on) return undefined;
    const vv = window.visualViewport;
    const t0 = performance.now();
    const note = (name) => () => {
      const s = `${((performance.now() - t0) / 1000).toFixed(1)}s ${name} vv ${vv ? `${r(vv.height)}@${r(vv.offsetTop)}` : "–"} sY ${r(window.scrollY)}`;
      log.current = [s, ...log.current].slice(0, 6);
    };
    const pairs = [
      [document, "focusin", note("focusin")], [document, "focusout", note("focusout")],
      [window, "resize", note("win resize")], [window, "scroll", note("win scroll")],
    ];
    if (vv) pairs.push([vv, "resize", note("vv resize")], [vv, "scroll", note("vv scroll")]);
    for (const [t, ev, fn] of pairs) t.addEventListener(ev, fn, { passive: true });

    let frame = null;
    const tick = () => {
      frame = requestAnimationFrame(tick);
      const root = document.documentElement;
      const kb = keyboardBox(window);
      const active = document.activeElement;
      const lifted = document.querySelector("[data-op-kb-lift]");
      const overlay = lifted || (active && active.closest && active.closest(".modal-overlay")) || document.querySelector(".modal-overlay");
      const sheet = overlay ? overlay.querySelector('[role="dialog"], .modal') : null;
      const body = sheet ? sheet.querySelector(".sheet-body") : null;
      const cs = getComputedStyle(root);
      const standalone = (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) || window.navigator.standalone === true;
      const lines = [
        `KB · ${(process.env.REACT_APP_GIT_SHA || "local").slice(0, 7)} · ${standalone ? "home-screen" : "browser"}`,
        vv ? `vv h ${r(vv.height)} top ${r(vv.offsetTop)} pageTop ${r(vv.pageTop)} scale ${vv.scale.toFixed(2)}` : "vv: none",
        `innerH ${r(window.innerHeight)} scrollY ${r(window.scrollY)} html.clientH ${r(root.clientHeight)}`,
        `kbBox up ${kb.up ? "Y" : "n"} top ${r(kb.top)} h ${r(kb.height)} inset ${r(kb.inset)}`,
        `--op-vv-h "${root.style.getPropertyValue("--op-vv-h") || "unset"}" inset-top ${cs.getPropertyValue("--op-inset-top").trim() || "–"}`,
        `active ${describeEl(active)} ${active && active !== document.body ? rect(active) : ""}`,
        overlay
          ? `scrim lift ${overlay.getAttribute("data-op-kb-lift") || "none"} style top "${overlay.style.top}" h "${overlay.style.height}" rect ${rect(overlay)}`
          : "scrim: none",
        sheet ? `sheet maxH ${getComputedStyle(sheet).maxHeight} rect ${rect(sheet)}` : "sheet: none",
        body ? `body scroll ${r(body.scrollTop)}/${r(body.scrollHeight)} clientH ${r(body.clientHeight)}` : "",
        ...log.current,
      ].filter(Boolean);
      if (box.current) {
        box.current.textContent = lines.join("\n");
        box.current.style.top = `${vv ? Math.max(0, vv.offsetTop) : 0}px`;
      }
      if (red.current) red.current.style.top = vv ? `${Math.round(vv.offsetTop + vv.height) - 2}px` : "-10px";
      if (blue.current) blue.current.style.top = sheet ? `${Math.round(sheet.getBoundingClientRect().bottom) - 1}px` : "-10px";
    };
    tick();
    return () => {
      if (frame !== null) cancelAnimationFrame(frame);
      for (const [t, ev, fn] of pairs) t.removeEventListener(ev, fn, { passive: true });
    };
  }, [on]);

  if (!on) return null;
  return createPortal(
    <>
      <div ref={red} aria-hidden="true" data-op-kb-debug="red" style={{ ...LINE, borderTop: "2px solid #FF2D2D" }} />
      <div ref={blue} aria-hidden="true" data-op-kb-debug="blue" style={{ ...LINE, borderTop: "2px dashed #2D7DFF" }} />
      <div ref={box} aria-hidden="true" data-op-kb-debug="box" style={BOX} />
    </>,
    document.body
  );
}

export default KbDebug;
