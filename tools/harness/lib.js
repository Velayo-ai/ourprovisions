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
const CHROME = process.env.OP_CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe";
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
module.exports = { placeholderFit, ROOT, ENV_FILE, OUT, PROFILE, PORT, CHROME, UA, DEV_URL, VIEWPORT, DESKTOP, DESKTOP_VIEW, applyView, env, sleep, log, connect, firstPage, bodyText, clickText, shot };
