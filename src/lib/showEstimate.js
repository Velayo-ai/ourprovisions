// "Show estimate & goal" (SPEC_category_estimates G11, Dan 2026-12-26): this phone's own setting, on from the start.
//
// Builds before this one wrote "false" on every phone at first open, so a saved "off" doesn't say anyone chose it. A phone
// without the marker is on, whatever is saved; the first save leaves the marker, and from then on what is saved is the
// person's choice and is kept. Both keys are this phone's only and outlive a sign-out.
export const SHOW_KEY = "op_showPrices";
export const ON_ONCE_KEY = "op_estimate_on_once";

export function readShowEstimate(store = window.localStorage) {
  try { return !store.getItem(ON_ONCE_KEY) || store.getItem(SHOW_KEY) !== "false"; } catch (e) { return true; }
}

// The choice first: if only one of the two is kept, the phone is asked on again rather than left off unasked.
export function writeShowEstimate(on, store = window.localStorage) {
  try { store.setItem(SHOW_KEY, on ? "true" : "false"); store.setItem(ON_ONCE_KEY, "1"); } catch (e) { /* storage unavailable: it lives in memory for this session */ }
}
