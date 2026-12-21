import { useEffect } from "react";

// useKeyboardLift — bottom sheets ride above the on-screen keyboard (Dan's iPhone, 2026-12-06: in the home-screen app
// the Profile sheet sat entirely behind the keyboard while he edited his name; in a Chrome tab the keyboard and the
// autofill bar covered the name field).
//
// Why visualViewport and not --op-frame-h / 100dvh: iOS never shrinks the layout viewport for the keyboard, in Safari,
// in Chrome, and above all in the standalone (home-screen) app, so a position:fixed scrim anchored to the layout
// bottom, and a sheet capped by dvh, stay under the keyboard. The visual viewport is what the person actually sees:
// visualViewport.height shrinks by the keyboard (and the form / autofill bar), offsetTop says how far iOS has panned.
//
// One listener for the whole app (mounted once in ProvisionsApp). While a text field inside a sheet's fixed overlay
// (the scrim: .modal-overlay, or the Profile sheet's flex-end scrim around its SheetPanel) has focus AND the keyboard
// is up, the overlay is fitted to the visible area (top = offsetTop, height = visible height), the root gets
// --op-vv-h (SheetPanel caps itself to it), and the focused field is scrolled into view inside the sheet. When the
// field blurs or the keyboard closes, the overlay's inline geometry is removed and the sheet drops back.
// Views that already follow the visible area themselves (the item picker / feeder / new shelf: .ask-search) are left
// alone. A desktop has no on-screen keyboard: the visual viewport never shrinks, so nothing happens there.
//
// THE WHOLE-SCREEN BACKDROP (2026-12-21, prompt 23093b7; Dan's phone: in New item and New ask a band of the page showed
// above the keyboard). A fitted layer is only as big as the visible area, so whatever iOS shows outside it (the band
// between the layer's bottom and the keyboard, or above a panned top) was the page. So while a layer is fitted its own
// background moves to a full-screen ::before: the hook copies its computed background into --op-kb-backdrop before it
// marks it, App.js's rule makes the layer itself transparent and paints that colour on a position:fixed ::before over
// the whole screen, behind the layer's content. Every fitted sheet gets it here (New item, New ask, New event, Places,
// Budget, Profile, Edit place...), none by hand. A tap on it is a tap on the layer, so a scrim's own backdrop tap
// still closes it. Dropped with the lift.

const KEYBOARD_MIN_PX = 80;   // smaller gaps are browser chrome settling, not a keyboard
const OWN_KEYBOARD = ".ask-search, [data-op-own-keyboard]";

export function isTextEntry(el) {
  if (!el || !el.tagName) return false;
  if (el.isContentEditable) return true;
  if (el.tagName === "TEXTAREA") return true;
  if (el.tagName !== "INPUT") return false;
  const t = (el.getAttribute("type") || "text").toLowerCase();
  return !["button", "checkbox", "radio", "range", "submit", "reset", "file", "color", "image", "hidden"].includes(t);
}

// The fixed layer a field sits in, or null: the nearest position:fixed ancestor. { el, mode }:
//   "fit"    — a scrim over the whole screen (.modal-overlay, the Profile / Edit place scrims): fitted to the visible area,
//              so the sheet it holds (centred, or flex-end at its bottom) sits above the keyboard and scrolls inside it;
//   "raise"  — a sheet fixed to the bottom with no scrim of its own: its bottom moves up by the keyboard's height.
export function sheetOverlayOf(el, win = window) {
  if (!el || !el.closest || el.closest(OWN_KEYBOARD)) return null;
  for (let n = el.parentElement; n && n !== win.document.body; n = n.parentElement) {
    const cs = win.getComputedStyle(n);
    if (cs.position !== "fixed") continue;
    if (n.matches(".app-root, .phone-frame")) return null;   // the app's own frame is never a sheet
    const r = n.getBoundingClientRect();
    if (n.classList.contains("modal-overlay") || (r.top <= 1 && r.height >= win.innerHeight - 2)) return { el: n, mode: "fit" };
    if (parseFloat(cs.bottom) <= 1) return { el: n, mode: "raise" };
    return null;
  }
  return null;
}

// The keyboard's geometry from the visual viewport: { up, top, height } (up false without the API or a keyboard).
export function keyboardBox(win) {
  const vv = win && win.visualViewport;
  if (!vv) return { up: false, top: 0, height: null, inset: 0 };
  const up = win.innerHeight - vv.height >= KEYBOARD_MIN_PX;
  const inset = Math.max(0, Math.round(win.innerHeight - vv.height - vv.offsetTop));
  return { up, top: Math.max(0, Math.round(vv.offsetTop)), height: Math.round(vv.height), inset };
}

export function useKeyboardLift() {
  useEffect(() => {
    if (typeof window === "undefined" || !window.visualViewport) return undefined;
    const vv = window.visualViewport;
    const root = document.documentElement;
    let lifted = null;   // the overlay we styled
    let saved = null;    // its own inline top / height / bottom, put back exactly on drop (a scrim's inline inset: 0)
    let frame = null;

    const drop = () => {
      if (lifted) {
        for (const k of ["top", "height", "bottom"]) {
          if (saved[k]) lifted.style.setProperty(k, saved[k]); else lifted.style.removeProperty(k);
        }
        lifted.removeAttribute("data-op-kb-lift");
        lifted.style.removeProperty("--op-kb-backdrop");
        lifted = null; saved = null;
      }
      root.style.removeProperty("--op-vv-h");
    };

    const apply = () => {
      frame = null;
      // the lifted sheet unmounted with its field focused (closed, or a place switch): no focusout came; let it go
      if (lifted && !lifted.isConnected) drop();
      const el = document.activeElement;
      const layer = isTextEntry(el) ? sheetOverlayOf(el) : null;
      const kb = keyboardBox(window);
      if (!layer || !kb.up) { drop(); return; }
      const overlay = layer.el;
      if (lifted && lifted !== overlay) drop();
      if (!lifted) saved = { top: overlay.style.top, height: overlay.style.height, bottom: overlay.style.bottom };
      lifted = overlay;
      // the layer's own colour, read before the mark makes it transparent (once per lift: then it reads transparent)
      if (layer.mode === "fit" && overlay.getAttribute("data-op-kb-lift") !== "fit") {
        overlay.style.setProperty("--op-kb-backdrop", window.getComputedStyle(overlay).backgroundColor || "transparent");
      }
      overlay.setAttribute("data-op-kb-lift", layer.mode);
      if (layer.mode === "fit") {
        overlay.style.top = `${kb.top}px`;
        overlay.style.height = `${kb.height}px`;
        overlay.style.bottom = "auto";
      } else {
        overlay.style.bottom = `${kb.inset}px`;
      }
      root.style.setProperty("--op-vv-h", `${kb.height}px`);
      // the field fully visible inside the (now shorter) sheet; the sheet scrolls, never the page
      try { el.scrollIntoView({ block: "nearest", inline: "nearest" }); } catch (e) { /* old engines */ }
    };
    const schedule = () => { if (frame === null) frame = requestAnimationFrame(apply); };
    // focus moves first, the keyboard animates after: follow both
    const onFocusOut = () => setTimeout(schedule, 0);

    document.addEventListener("focusin", schedule);
    document.addEventListener("focusout", onFocusOut);
    vv.addEventListener("resize", schedule);
    vv.addEventListener("scroll", schedule);
    return () => {
      if (frame !== null) cancelAnimationFrame(frame);
      document.removeEventListener("focusin", schedule);
      document.removeEventListener("focusout", onFocusOut);
      vv.removeEventListener("resize", schedule);
      vv.removeEventListener("scroll", schedule);
      drop();
    };
  }, []);
}
