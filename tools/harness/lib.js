// Shared bits for the harness: the credentials file, the Chrome connection, small helpers.
// Nothing here prints a credential.
const puppeteer = require("puppeteer-core");
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..", "..");
const ENV_FILE = path.join(ROOT, ".env.test.local");
const OUT = path.join(__dirname, "out");
// OP_PORT / OP_PROFILE run a second harness Chrome beside the first (e.g. a long idle walk in the background):
// OP_PORT=9334 OP_PROFILE=profile-idle node chrome.js start, then the same two on every command for it.
const PROFILE = path.join(__dirname, process.env.OP_PROFILE || "profile");
const PORT = Number(process.env.OP_PORT) || 9333;
// The harness Chrome binary. Windows: as it always was. macOS (2026-12-05, the travel Mac): the app bundle's binary, or
// CHROME_PATH; Linux: google-chrome on PATH, or CHROME_PATH. OP_CHROME wins everywhere.
const CHROME = process.env.OP_CHROME || (process.platform === "win32"
  ? "C:/Program Files/Google/Chrome/Application/chrome.exe"
  : process.env.CHROME_PATH || (process.platform === "darwin"
    ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
    : "google-chrome"));
// Not "HeadlessChrome": Clerk refuses to load under it. A browser-level flag, never per session.
const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";
// OP_BASE_URL points a walk at another dev-database deployment (e.g. the exp/one-add branch alias).
const DEV_URL = process.env.OP_BASE_URL || "https://dev.ourprovisions.velayo.ai/";
const PHONE_VIEWPORT = { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
// OP_VIEW=desktop: a desktop mouse viewport (no touch, a fine pointer with hover, a desktop Chrome user agent) — the
// app draws its phone frame. Walks that take it call lib.applyView(page) after their own setViewport.
const DESKTOP = process.env.OP_VIEW === "desktop";
const DESKTOP_VIEW = { width: 1280, height: 800, deviceScaleFactor: 1, isMobile: false, hasTouch: false };
const DESKTOP_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36";
const VIEWPORT = DESKTOP ? DESKTOP_VIEW : PHONE_VIEWPORT;
// Puts a page in the chosen view: desktop → viewport, UA, hover + fine pointer (CDP; puppeteer's emulateMediaFeatures
// allows neither); phone → nothing (the walk's own viewport stands).
async function applyView(page) {
  if (!DESKTOP) return;
  await page.setViewport(DESKTOP_VIEW);
  await page.setUserAgent(DESKTOP_UA);
  const cdp = await page.createCDPSession();
  await cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "hover", value: "hover" }, { name: "pointer", value: "fine" }] });
  // Headless Chrome 158 (2026-11-30) ignores that: a desktop walk then ran as a pointer-less, hover-less page and the
  // app's desktop rules never applied. Say so outright: start the harness Chrome as a desktop (OP_CHROME_FLAGS, README).
  // A tab opened with newPage() (the reset leaves one) takes the launch flags' pointer / hover only once it navigates.
  if (/^about:blank/.test(page.url())) await page.goto("data:text/html,<title>desktop</title>").catch(() => {});
  const st = await page.evaluate(() => ({ desk: matchMedia("(hover: hover) and (pointer: fine)").matches, hover: matchMedia("(hover: hover)").matches, fine: matchMedia("(pointer: fine)").matches, url: location.href.slice(0, 40), w: innerWidth })).catch((e) => ({ desk: false, err: e.message.slice(0, 80) }));
  const desk = st.desk;
  if (!desk) throw new Error(`OP_VIEW=desktop, but this Chrome reports no hover / fine pointer (${JSON.stringify(st)})` + ' — start it with OP_CHROME_FLAGS="--blink-settings=primaryPointerType=4,availablePointerTypes=4,primaryHoverType=2,availableHoverTypes=2" (OP_PORT / OP_PROFILE for a second one)');
}

fs.mkdirSync(OUT, { recursive: true });

// A value from .env.test.local by name. Thrown, never printed, when missing.
function env(name) {
  const raw = fs.readFileSync(ENV_FILE, "utf8").replace(/^\uFEFF/, "");
  for (const line of raw.split(/\r?\n/)) {
    const i = line.indexOf("=");
    if (i > 0 && line.slice(0, i).trim() === name) return line.slice(i + 1).trim();
  }
  throw new Error(`${name} is not in .env.test.local`);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (s) => console.log(new Date().toISOString().slice(11, 19), s);

// Connect to the running harness Chrome (chrome.js start), retrying while it comes up.
async function connect() {
  for (let i = 0; i < 20; i++) {
    try { return await puppeteer.connect({ browserURL: `http://127.0.0.1:${PORT}`, defaultViewport: VIEWPORT }); }
    catch (e) { await sleep(1000); }
  }
  throw new Error(`no Chrome on :${PORT} — run: node chrome.js start`);
}

async function firstPage(browser) {
  const pages = await browser.pages();
  return pages[0] || (await browser.newPage());
}

// The page's visible text, inputs masked, buttons named — for logs and dumps.
const bodyText = (page, n = 300) => page.evaluate((n) => document.body.innerText.replace(/\s+/g, " ").slice(0, n), n);

// Click the first button (or `scope` element) whose text matches `re`; returns its text or null.
const clickText = (page, re, scope = "button") => page.evaluate((src, flags, scope) => {
  const r = new RegExp(src, flags);
  const b = [...document.querySelectorAll(scope)].find((b) => r.test(b.innerText.replace(/\s+/g, " ").trim()));
  if (!b) return null;
  b.click();
  return b.innerText.replace(/\s+/g, " ").trim().slice(0, 40);
}, re.source, re.flags, scope);

const shot = (page, name) => page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: false });

// A field's placeholder against the room it has: its width in the field's own font (canvas) vs the content box.
// The field must be empty. { w, avail, ph } — it fits untruncated when w <= avail.
const placeholderFit = (p, sel) => p.evaluate((sel) => {
  const i = document.querySelector(sel); const cs = getComputedStyle(i); const ps = getComputedStyle(i, "::placeholder");
  // the text's real width: a hidden span in the placeholder's own font (the loaded web font, not a canvas fallback)
  const sp = document.createElement("span");
  sp.style.cssText = `position:absolute;visibility:hidden;white-space:pre;font:${ps.fontStyle} ${ps.fontWeight} ${ps.fontSize} ${ps.fontFamily};letter-spacing:${ps.letterSpacing}`;
  sp.textContent = i.placeholder; document.body.appendChild(sp);
  const w = sp.getBoundingClientRect().width; sp.remove();
  return { w: Math.ceil(w), font: `${ps.fontSize} ${ps.fontFamily}`, avail: Math.floor(i.getBoundingClientRect().width - parseFloat(cs.borderLeftWidth) - parseFloat(cs.borderRightWidth) - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)), ph: i.placeholder,
    box: { width: Math.round(i.getBoundingClientRect().width), pl: cs.paddingLeft, pr: cs.paddingRight, vw: innerWidth } };
}, sel);
// ── "Did it work" apart from "was it fast" (2026-11-30) ──
// A wait for the app to do something gets FUNC_MS (15 s) before it fails: a slow-but-working app passes. How long it
// actually took is recorded per wait (its max in this run) and compared with that wait's baseline, measured with the
// walk alone (timings-baseline.json, written by `node tier.js --baseline`; the set is OP_TIMING_SET, "<target> <build>",
// which tier.js passes): over 2× the baseline (and at least
// SLOW_FLOOR_MS over it, so a 40 → 90 ms jitter isn't news) prints "SLOW …" — a note in the report, never a FAIL.
// At exit the walk prints one "TIMINGS {json}" line (runwalk / tier.js read it). Observation windows (watching that
// something does NOT appear for n s) are not waits and keep their length.
const FUNC_MS = 15000;
const SLOW_FLOOR_MS = 500;
const SPEED = new Map();
const WALK_ID = process.env.OP_WALK_ID || path.basename(process.argv[1] || "walk").replace(/\.js$/, "");
const WALK_VIEW = process.env.OP_TIMING_VIEW || (DESKTOP ? "desktop" : "phone");
const speed = (name, ms) => { SPEED.set(name, Math.max(SPEED.get(name) || 0, ms)); };
// the walk-file line that called the helper which called site(): "L123"
function site() {
  const frames = new Error().stack.split("\n").slice(1).map((l) => l.match(/[\\/]([^\\/:]+\.js):(\d+):\d+\)?$/)).filter(Boolean).filter((m) => m[1] !== "lib.js");
  return frames[1] ? `L${frames[1][2]}` : frames[0] ? `L${frames[0][2]}` : "L?";
}
// page.waitForSelector with the functional limit, timed under the selector's name
async function waitSel(page, sel, opts = {}, name = sel) {
  const t = Date.now();
  const h = await page.waitForSelector(sel, { ...opts, timeout: Math.max(opts.timeout || 0, FUNC_MS) });
  speed(name, Date.now() - t);
  return h;
}
// a poll loop's limit: never under FUNC_MS
const funcMs = (ms) => Math.max(ms || 0, FUNC_MS);
function slowLines() {
  let base = {};
  const set = process.env.OP_TIMING_SET || `${process.env.OP_RESET === "local" ? "local" : "remote"} one-add`;
  try { base = JSON.parse(fs.readFileSync(path.join(__dirname, "timings-baseline.json"), "utf8")).sets[set].walks[`${WALK_ID}:${WALK_VIEW}`] || {}; } catch (e) { base = {}; }
  const out = [];
  for (const [name, ms] of SPEED) {
    const b = base[name];
    if (b != null && ms > 2 * b && ms - b >= SLOW_FLOOR_MS) out.push(`SLOW ${WALK_ID}:${WALK_VIEW} ${name} ${(ms / 1000).toFixed(1)} s (baseline ${(b / 1000).toFixed(1)} s, over 2×)`);
  }
  return out;
}
process.on("exit", () => {
  if (!SPEED.size) return;
  try {
    for (const l of slowLines()) fs.writeSync(1, l + "\n");
    fs.writeSync(1, `TIMINGS ${JSON.stringify({ walk: `${WALK_ID}:${WALK_VIEW}`, ms: Object.fromEntries(SPEED) })}\n`);
  } catch (e) { /* stdout gone: nothing to say */ }
});
// A REAL touch (2026-12-12): Chrome's own touch pipeline over CDP (Input.dispatchTouchEvent), so the page gets
// genuine touch pointer events with the browser's implicit capture: what a finger does. p.mouse has no implicit
// capture, and synthetic PointerEvents skip the browser, so neither can find a lost-pointer-capture bug (the Ask
// wagon's swipe, 12-12). Playwright WebKit has only a tap. Needs a viewport with hasTouch.
//   const t = await touch(p); await t.start(x, y); await t.move(x2, y2, 4); …; await t.end();
async function touch(page) {
  const c = await page.target().createCDPSession();
  let at = null;
  const send = (type, pts) => c.send("Input.dispatchTouchEvent", { type, touchPoints: pts });
  return {
    async start(x, y) { at = { x, y }; await send("touchStart", [{ x, y }]); },
    async move(x, y, steps = 1) {
      const from = at;
      for (let i = 1; i <= steps; i++) { await send("touchMove", [{ x: from.x + (x - from.x) * i / steps, y: from.y + (y - from.y) * i / steps }]); await sleep(16); }
      at = { x, y };
    },
    async end() { await send("touchEnd", []); await c.detach().catch(() => {}); },
  };
}
// One touch drag from (x0, y0) to (x1, y1) in `steps` moves, then the finger lifts.
async function touchDrag(page, x0, y0, x1, y1, steps = 8) {
  const t = await touch(page); await t.start(x0, y0); await t.move(x1, y1, steps); await t.end();
}
// A second tab that stands in for another phone on screen. Chrome calls a background tab hidden, and a hidden app
// doesn't read (lib/pollPace, 2026-12-25), so the tab is told it is visible. Call it before the first goto.
const onScreen = (page) => page.evaluateOnNewDocument(() => { Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true }); });

// "Show estimate & goal" as this phone's own choice (src/lib/showEstimate: it starts on, G11). Set on the app's page; the
// next load reads it.
const estimate = (page, on) => page.evaluate((v) => { localStorage.setItem("op_showPrices", v); localStorage.setItem("op_estimate_on_once", "1"); }, on ? "true" : "false");

module.exports = { onScreen, placeholderFit, ROOT, ENV_FILE, OUT, PROFILE, PORT, CHROME, UA, DEV_URL, VIEWPORT, DESKTOP, DESKTOP_VIEW, applyView, env, sleep, log, connect, firstPage, bodyText, clickText, shot,
  FUNC_MS, SLOW_FLOOR_MS, speed, site, waitSel, funcMs, touch, touchDrag, estimate };
