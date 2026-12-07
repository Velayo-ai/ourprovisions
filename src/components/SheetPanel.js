import { useSheetDrag } from "../hooks/useSheetDrag";

// SheetPanel — the container of a bottom sheet: dialog semantics + swipe-down
// to dismiss, in one element (2026-10-05). It is the first shared sheet piece
// in the app; until now every sheet was an inline scrim > container pair with
// the dialog attributes typed out on each (c0ab68b). This is deliberately a
// thin container, not a whole <BottomSheet> with scrim and handle: the sheets
// differ in their chrome, and the scrim's own onClick (backdrop tap) stays on
// the call site exactly as it was. The panel stops click propagation, so a tap
// inside never reaches the scrim.
//
// Why a component and not just the hook at the call site: useSheetDrag keeps
// the drag offset and the "leaving" slide as state, and that state has to die
// with the sheet. Calling the hook in ProvisionsApp (always mounted) would
// leave the sheet translated off-screen on its NEXT open; a container that
// mounts with the sheet resets it for free.
//
// Capped to the screen (2026-10-05, the Profile sheet at XXL on a 320px
// screen ran 546px tall and clipped off the top — handle, name and Close
// gone, nothing to scroll them back): max-height leaves 24px of scrim above
// the sheet plus the notch (dvh, so Safari's toolbars count), the panel
// scrolls inside itself, and overscroll never chains to the page. A sheet
// taller than the screen opens at scrollTop 0. The drag hook arms only at the
// top and flips touch-action so the scroll is native once scrolled.
//
// Usage — the Profile sheet today; the Shop Add sheet can move over the same
// way (className="add-sheet", the scrim untouched):
//   <SheetPanel onClose={close} label="Account and preferences" style={…}>
//     <SheetClose onClose={close} />
//     …
//   </SheetPanel>
const CAP = {
  // 100dvh is the layout viewport, which in iOS standalone already starts BELOW the status bar
  // (proven on the phone 2026-10-17). --op-inset-top is the height of the bar ABOVE the viewport
  // and is never subtracted from layout inside it — the 2026-10-16 subtraction here was wrong.
  // On a desktop the phone frame's height (--op-frame-h, set only there — 2026-11-30); a phone keeps 100dvh.
  // While the keyboard is up, the visible height (--op-vv-h, set by useKeyboardLift; dvh never shrinks for the keyboard).
  maxHeight: "calc(min(var(--op-frame-h, 100dvh), var(--op-vv-h, 100dvh)) - 24px)",
  overflowY: "auto",
  overscrollBehavior: "contain",
};

// `labelledBy` (2026-10-18, the recipe view): the id of an element INSIDE the
// sheet that names it — used when the name is household content (a meal title).
// Session replay copies every attribute and masks only text, so a name must
// never ride in aria-label; aria-labelledby points at the masked element
// instead (the 10-16 rule). When given, `label` is not written.
export function SheetPanel({ onClose, label, labelledBy, className, style, children }) {
  const drag = useSheetDrag(onClose);
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={labelledBy ? undefined : label}
      aria-labelledby={labelledBy}
      className={className}
      style={{ ...CAP, ...style, ...drag.style }}
      onClick={(e) => e.stopPropagation()}
      {...drag.handlers}
    >
      {children}
    </div>
  );
}

export default SheetPanel;
