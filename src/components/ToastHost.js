import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { keyboardBox } from "../hooks/useKeyboardLift";

// THE ONE TOAST HOST (Dan 2026-12-19: "every toast at the bottom, in the same place, so people learn where to look").
// Every toast in the app renders in this one box, the bottom status stack: showToast's toast, the ⚠ problem pill, the
// offline note, the new-version notice, Shop's "✓ … checked · Undo", and the item picker's own line (through
// ToastPortal into the slot at the stack's end). Nothing else positions a toast.
//
// ONE PLACEMENT: bottom-centred, in the same place on every screen and over every sheet (App.js's CSS: .bottom-stack):
//   - 92 px above the bottom: clear of the Helm, and of a sheet's pinned footer (Cancel / Save) when the Helm has left;
//     150 px while the Wrap Up bar is on the page; plus the home-bar safe area (--op-inset-bottom);
//   - above the keyboard while it's up: the visual viewport says how far the keyboard reaches (--op-kb-inset, written
//     here on the host from useKeyboardLift's keyboardBox, the same measure the sheets use for --op-vv-h);
//   - in the desktop frame, 24 px higher (the frame's bottom edge) and no wider than the frame.
// PORTALED TO document.body at z 2500 (as the item picker, z 2100, for the same reason): inside the app tree the stack
// shared a stacking context with the desktop frame (z 1) and sat under the picker and the Ask screens (z 2000), so a
// toast could be hidden behind a sheet; as a body child over all of them it never is. The landscape Staples view and the
// joining screen (z 3000) cover it: they show their own line.
export function ToastHost({ slotRef, children }) {
  const hostRef = useRef(null);
  useEffect(() => {
    const vv = typeof window !== "undefined" ? window.visualViewport : null;
    if (!vv) return undefined;
    let frame = null;
    const apply = () => {
      frame = null;
      const host = hostRef.current;
      if (!host) return;
      const kb = keyboardBox(window);
      if (kb.up) host.style.setProperty("--op-kb-inset", `${kb.inset}px`);
      else host.style.removeProperty("--op-kb-inset");
    };
    const schedule = () => { if (frame === null) frame = requestAnimationFrame(apply); };
    apply();
    vv.addEventListener("resize", schedule);
    vv.addEventListener("scroll", schedule);
    return () => {
      vv.removeEventListener("resize", schedule);
      vv.removeEventListener("scroll", schedule);
      if (frame !== null) cancelAnimationFrame(frame);
    };
  }, []);
  if (typeof document === "undefined") return null;
  return createPortal(
    <div ref={hostRef} className="bottom-stack" data-op-toast-host="">
      {children}
      {/* the picker's line lands here (ToastPortal); display: contents, so it is one more child of the stack */}
      <div ref={slotRef} className="toast-slot" />
    </div>,
    document.body
  );
}

// A toast drawn by a component that isn't the app shell (the item picker): rendered in the host's slot, never in place.
// No host (a component rendered alone, in a test) → nothing: a toast is never drawn anywhere but the host.
export function ToastPortal({ host, children }) {
  return host ? createPortal(children, host) : null;
}
