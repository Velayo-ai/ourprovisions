// src/lib/pollPace.js — how often the app may read, one rule for every poll (Dan 2026-12-25: one forgotten Chrome window
// sent about 82 % of prod's requests overnight).
//
//   normal   on screen, touched in the last 30 minutes: every poll at its own pace. A visible window that isn't focused
//            (a second screen) is normal too.
//   slow     on screen, untouched for IDLE_AFTER_MS: one list check a minute, no other read. The next touch refreshes.
//   stopped  hidden: no reads.
//
// SENDS NEVER ASK THIS FILE. A queued check, add, removal, Wrap up or Ask landing goes out and retries hidden or untouched
// exactly as before (makeListPoll runs the flush first, then asks whether to read).
//
// COMING BACK (shown again, or the first touch after slow) is one refresh of everything: each poll's owner subscribes with
// subscribeRefresh. The session token is renewed before the first read, so no read goes out on an expired one, and the
// ordinary ticks wait for it. Refreshes never stack: one at a time, REFRESH_GAP_MS apart, and any number of returns
// meanwhile make one more.
import { getAuthHealth, isPollingOpen, subscribeAuthHealth } from "./authHealth";

export const IDLE_AFTER_MS = 30 * 60 * 1000;
export const SLOW_LIST_MS = 60 * 1000;
export const REFRESH_GAP_MS = 2000;
// A token request or a read that never answers (a radio not up yet) holds the ordinary polls no longer than this.
export const REFRESH_CAP_MS = 8000;
const TICK_SLACK_MS = 1000;   // the list tick is every 2 s: without this a late one would make it 62 s

// `=== "hidden"`, never `!== "visible"`: anything else ("prerender", no document) reads as on screen.
export const isPageHidden = () => typeof document !== "undefined" && document.visibilityState === "hidden";

// The rule itself, pure.
export function paceFor({ hidden, sinceTouchMs }) {
  if (hidden) return "stopped";
  return sinceTouchMs >= IDLE_AFTER_MS ? "slow" : "normal";
}

let lastTouchAt = Date.now();   // the app opening counts as a touch
let renewing = false;           // back, and the token isn't renewed yet: ordinary ticks wait
let running = false;
let again = false;
let owed = false;               // came back with no signal: the refresh runs when it returns
let lastRefreshAt = -Infinity;
let gapTimer = null;
let renewToken = null;
let mouseAt = null;
const refreshers = new Set();

export const pollPace = () => paceFor({ hidden: isPageHidden(), sinceTouchMs: Date.now() - lastTouchAt });

// Every poll but the list's.
export const readsOpen = () => !renewing && pollPace() === "normal" && isPollingOpen();
// The list's 2 s poll. The flush runs whatever the pace; the list is read at the pace, once a minute while slow, and the
// trip only at the normal one.
export function makeListPoll({ flush, readList, readCycle }) {
  let lastReadAt = Date.now();   // made right after the place's first read
  const read = () => { lastReadAt = Date.now(); return readList(); };
  return {
    tick() {
      if (!isPollingOpen()) return;
      flush();
      if (renewing) return;
      const pace = pollPace();
      if (pace === "normal") { read(); readCycle(); }
      else if (pace === "slow" && Date.now() - lastReadAt >= SLOW_LIST_MS - TICK_SLACK_MS) read();
    },
    refresh: () => Promise.all([read(), readCycle()]),
  };
}

export function subscribeRefresh(fn) {
  refreshers.add(fn);
  return () => refreshers.delete(fn);
}
// fn() resolves once a fresh token is held (useProvisions: Clerk's getToken, which asks only when the cached one is spent).
export function setTokenRenewal(fn) {
  renewToken = fn;
  return () => { if (renewToken === fn) renewToken = null; };
}

const settledWithin = (p, ms) => new Promise((resolve) => {
  const t = setTimeout(resolve, ms);
  Promise.resolve(p).catch(() => {}).then(() => { clearTimeout(t); resolve(); });
});
const call = async (fn) => fn();   // a throw becomes a rejection

async function refresh() {
  if (isPageHidden()) return;                                       // the next return asks again
  if (getAuthHealth().online === false || !isPollingOpen()) { owed = true; return; }
  owed = false;
  running = true;
  lastRefreshAt = Date.now();
  if (renewToken) {
    renewing = true;
    await settledWithin(call(renewToken), REFRESH_CAP_MS);
    renewing = false;
  }
  if (!isPageHidden()) await settledWithin(Promise.allSettled([...refreshers].map(call)), REFRESH_CAP_MS);
  running = false;
  if (again) { again = false; requestRefresh(); }
}

function requestRefresh() {
  if (running) { again = true; return; }
  if (gapTimer) return;
  const wait = lastRefreshAt + REFRESH_GAP_MS - Date.now();
  if (wait > 0) { gapTimer = setTimeout(() => { gapTimer = null; refresh(); }, wait); return; }
  refresh();
}

export function noteTouch() {
  const wasSlow = pollPace() === "slow";
  lastTouchAt = Date.now();
  if (wasSlow) requestRefresh();
}

if (typeof window !== "undefined" && typeof document !== "undefined") {
  // Capture, so a handler that stops the event doesn't hide the touch. Not `scroll`: the app scrolls by itself (a list
  // growing above the reader); a person's scroll is a wheel, a touch, a key or the scrollbar's mouse.
  const opts = { capture: true, passive: true };
  ["pointerdown", "touchstart", "touchmove", "wheel", "keydown", "input"].forEach((t) => window.addEventListener(t, noteTouch, opts));
  // Browsers send a mousemove when the page moves under a still mouse (a row arriving): only a new place on screen counts.
  window.addEventListener("mousemove", (e) => {
    const at = `${e.screenX},${e.screenY}`;
    const moved = mouseAt !== null && mouseAt !== at;
    mouseAt = at;
    if (moved) noteTouch();
  }, opts);
  document.addEventListener("visibilitychange", () => {
    if (isPageHidden()) return;
    lastTouchAt = Date.now();
    requestRefresh();
  });
  // Signal back after a return without it. The store also hears it from the ticks, where iOS sends no `online`.
  subscribeAuthHealth(() => {
    if (owed && getAuthHealth().online && !getAuthHealth().rejectedAt) { owed = false; requestRefresh(); }
  });
}
