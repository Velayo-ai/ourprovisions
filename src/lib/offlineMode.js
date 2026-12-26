// src/lib/offlineMode.js — offline is a mode, not a problem (SPEC_offline_calm_2026-11-23).
//
// One question for the whole app: are we offline right now? The answer drives ONE standing sign, a small
// neutral icon in the header (C2), and one calm note per trip (C3). No pill, no counts, no "Back online".
//
// RAW offline = the device says it's offline, or the most recent request failed for want of a network
// (one bar counts as offline, C5). It clears only after the next successful request.
// SHOWN offline turns on at once and turns off only after OFFLINE_HOLD_MS of steady signal since the last
// drop, so a signal dropping in and out never flicks the icon back and forth (C5).
export const OFFLINE_HOLD_MS = 10000;
// After the app is shown again, how long a failed request waits for the refresh's answer before Off grid shows.
export const RETURN_GRACE_MS = 3000;
// THE ACT-NOW CHECK (2026-11-28, idle → first tap). The SHOWN state is a display rule: it holds OFFLINE_HOLD_MS after
// signal returns so the icon never flickers. It must never refuse a tap. Before an action that would otherwise be
// refused, look again: the browser says offline → refuse; the last request answered → go; the last request failed →
// one small request (PROBE_MS at most), and its answer decides. Any HTTP answer at all is signal (no-cors: opaque).
export const PROBE_MS = 3000;
export function probeUrl() {
  const base = process.env.REACT_APP_SUPABASE_URL || "";   // inlined at build (CRA), so no typeof process
  if (base) return `${base.replace(/\/$/, "")}/auth/v1/health`;
  return typeof window !== "undefined" && window.location ? `${window.location.origin}/manifest.json` : null;
}
export async function probeNetwork({ url = probeUrl(), ms = PROBE_MS, fetchImpl = (typeof fetch === "function" ? fetch : null) } = {}) {
  if (!url || !fetchImpl) return false;
  const ctl = typeof AbortController === "function" ? new AbortController() : null;
  const timer = setTimeout(() => { if (ctl) ctl.abort(); }, ms);
  try {
    await fetchImpl(url, { method: "GET", mode: "no-cors", cache: "no-store", ...(ctl ? { signal: ctl.signal } : {}) });
    return true;
  } catch (e) {
    return false;
  } finally {
    clearTimeout(timer);
  }
}
// canActNow({ online, lastFailAt, lastOkAt, probe }) → Promise<boolean>; the provider's canReach, pure for jest.
export async function canActNow({ online, lastFailAt = 0, lastOkAt = 0, probe = probeNetwork }) {
  if (online === false) return false;
  if (!(lastFailAt > lastOkAt)) return true;
  return !!(await probe());
}

// The note: about 3 s, once per trip (C3). A trip ends at Wrap up; a note older than a trip's longest
// life (the 8 h session expiry, D11) counts as another trip's.
export const NOTE_MS = 3000;
export const NOTE_TRIP_MS = 8 * 60 * 60 * 1000;
export const NOTE_KEY = "op_offline_note_at";
// C10: the word is "Off grid" — it only ever means signal (plan names only ever mean what you pay for).
export const NOTE_COPY = "Off grid · everything's saved";

// prev = { shown, raw, steadySince } — steadySince = when raw last went from offline to online. Returns the
// next state plus clearAt: when to look again, set only while a clear is being held back.
export function nextOffline(prev, raw, now, holdMs = OFFLINE_HOLD_MS) {
  const shown = !!(prev && prev.shown);
  if (raw) return { shown: true, raw: true, steadySince: null, clearAt: null };
  if (!shown) return { shown: false, raw: false, steadySince: null, clearAt: null };
  const steadySince = prev.raw || prev.steadySince == null ? now : prev.steadySince;
  if (now - steadySince >= holdMs) return { shown: false, raw: false, steadySince: null, clearAt: null };
  return { shown: true, raw: false, steadySince, clearAt: steadySince + holdMs };
}

const defaultStorage = () => {
  try { return typeof window !== "undefined" ? window.localStorage : null; } catch (e) { return null; }
};

// The note shows on a switch to offline unless it already showed this trip.
export function noteDue(lastShownAt, now) {
  return !(typeof lastShownAt === "number" && lastShownAt > 0 && now - lastShownAt < NOTE_TRIP_MS);
}
export function readNoteShownAt(store = defaultStorage()) {
  if (!store) return null;
  try { const v = Number(store.getItem(NOTE_KEY)); return Number.isFinite(v) && v > 0 ? v : null; } catch (e) { return null; }
}
export function writeNoteShownAt(at, store = defaultStorage()) {
  if (!store) return;
  try { store.setItem(NOTE_KEY, String(at)); } catch (e) { /* storage unavailable: once per session instead */ }
}
// Wrap up ends the trip: the next trip that loses signal gets its own note.
export function clearNoteShownAt(store = defaultStorage()) {
  if (!store) return;
  try { store.removeItem(NOTE_KEY); } catch (e) { /* storage unavailable */ }
}

// The Velayo menu, off grid (C10; replaces C2's copy). Keyed on the household's MEMBER COUNT, never the
// plan. An unknown count (members not loaded, e.g. a cold start off grid) takes the one-member words,
// which claim no sharing.
export function offGridCopy({ memberCount = 0, householdName = "" } = {}) {
  if (memberCount > 1) {
    const name = (householdName || "").trim() || "your household";
    return `You're off grid, shopping on your own for now. Everything's kept on this phone and shared with ${name} when you're back in signal.`;
  }
  return "You're off grid. Everything's kept on this phone and syncs when you're back in signal.";
}
// The OurProvisions app row's status in the Velayo menu.
export const APP_ROW_STATUS = { online: "Active", offGrid: "Working off grid" };
// Changes waiting on this phone: shown with the many-member words only (one member has no one to share with).
export function changesLine(n) {
  if (!n || n < 1) return null;
  return `${n} ${n === 1 ? "change" : "changes"} will share when you're back.`;
}
// The known gap (spec, "Known gap"): what still rolls back offline, said once, plainly, in the sheet —
// never an error toast.
const NEEDS_SIGNAL = {
  add: "Adding items needs signal for now.",
  qty: "Changing quantities needs signal for now.",
  remove: "Removing items needs signal for now.",
  price: "Editing prices needs signal for now.",
  category: "Making categories needs signal for now.",   // SPEC_household_categories H6: not queued
  categoryEdit: "Changing categories needs signal for now.",   // the same card with a price on it (SPEC_category_estimates G6)
  categoryRename: "Renaming categories needs signal for now.",   // the Category sheet (2026-12-20): a rename isn't queued either
  link: "Needs signal for now",   // Help and legal links (SPEC_account_deletion A14): the page is on the website
};
export function needsSignalLine(kind) {
  return NEEDS_SIGNAL[kind] || null;
}

// C9 — the Velayo dots are the Harbor connection light. The beacon: a lighthouse turning clockwise
// (top-left → top-right → bottom), ~3 s a turn, each dot brightening as the one before it fades (a
// travelling beam), two turns, then rest. Never loops. (Revised 23:58: the first build was 1.5 s and ran
// counterclockwise.) BEACON_TAIL_MS covers the last dot's fade after the second turn.
export const BEACON_PASS_MS = 3000;
export const BEACON_PASSES = 2;
export const BEACON_MS = BEACON_PASS_MS * BEACON_PASSES;
export const BEACON_TAIL_MS = 600;
export const HARBOR_LABEL = { connected: "Connected to the Harbor", offline: "Off grid" };
// Low Power Mode, where detectable: iOS caps requestAnimationFrame at 30 fps in Low Power Mode, so a
// short sample whose frames average slower than ~24 ms reads as "save power: no sweep". Anything
// unmeasurable (a hidden tab runs no frames) also skips the sweep.
export function lowPowerFromFrames(deltas) {
  const d = (deltas || []).filter((x) => Number.isFinite(x) && x > 0);
  if (d.length < 3) return true;
  return d.reduce((a, b) => a + b, 0) / d.length > 24;
}
