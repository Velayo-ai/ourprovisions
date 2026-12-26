// help-links.js — help and legal links (SPEC_account_deletion A14, 2026-12-24). Phone view.
//   signed in:  Profile → the Help group sits between the preferences and Sign out, three rows ≥ 44 px, inside the
//               sheet at 390×844 and at 320×568 with the largest text (the sheet scrolls to Sign out)
//   a tap:      opens velayo.ai's page in a new tab, the app stays put; off grid: no tab, "Needs signal for now"
//   signed out: (a clean browser context) "Privacy · Terms · Support" on one line under Sign In / Sign Up; the same taps
// Read only: nothing in the house changes. Shots to out/help/.
//   OP_LOCAL_PORT=3010 OP_HOUSE="Harness B" node local/help-links.js   |   node local/help-links.js remote
const fs = require("fs"), path = require("path");
const lib = require("../lib.js");
const REMOTE = process.argv[2] === "remote";
const BASE = REMOTE ? (process.env.OP_BASE_URL || lib.DEV_URL) : require("./use-local.js").LOCAL_URL;
const { sleep, log, connect, firstPage } = lib;
const VP = { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const OUT = path.join(__dirname, "..", "out", "help"); fs.mkdirSync(OUT, { recursive: true });
let checks = 0, fails = 0;
const check = (name, ok, detail = "") => { checks++; if (!ok) fails++; log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`); };
const waitFor = async (fn, ms = 8000, step = 150) => { const t0 = Date.now(); let v; while (Date.now() - t0 < ms) { v = await fn(); if (v) return v; await sleep(step); } return v; };
const toast = (pg) => pg.evaluate(() => (document.querySelector(".op-toast")?.textContent || "").trim());

// Tap a link; the tab it opens (its address, then closed), or null after 2.5 s with none. said: the toast seen meanwhile
// (it's up for 2.5 s, so it is read while waiting, not after).
let said = "";
async function tapOpens(b, pg, sel) {
  const before = new Set(b.targets());
  await pg.evaluate((s) => document.querySelector(s).scrollIntoView({ block: "center" }), sel); await sleep(150);
  said = ""; await pg.tap(sel);
  const t = await waitFor(async () => { said = said || (await toast(pg)); return b.targets().find((x) => !before.has(x) && x.type() === "page") || null; }, 2500);
  if (!t) return null;
  const url = await waitFor(async () => (/^https/.test(t.url()) ? t.url() : null), 8000);
  const np = await t.page(); if (np) await np.close().catch(() => {});
  return url || t.url();
}
const rowsIn = (pg) => pg.evaluate(() => {
  const sheet = document.querySelector('[role="dialog"][aria-label="Account and preferences"]');
  if (!sheet) return null;
  const sr = sheet.getBoundingClientRect(), txt = sheet.textContent;
  return { order: [txt.indexOf("Show estimate & goal"), txt.indexOf("Help & support"), txt.indexOf("Privacy policy"), txt.indexOf("Terms of service"), txt.indexOf("Sign out")],
    rows: [...sheet.querySelectorAll(".op-help-row")].map((a) => { const r = a.getBoundingClientRect(); return { h: Math.round(r.height), inside: r.left >= sr.left && r.right <= sr.right }; }),
    top: Math.round(sr.top), wide: sheet.scrollWidth > sheet.clientWidth };
});

(async () => {
  const b = await connect(); const p = await firstPage(b);
  await p.setViewport(VP);
  await p.goto(`${BASE}?hl=${Date.now()}#/home`, { waitUntil: "networkidle2" });
  await p.waitForSelector('button[aria-label="Open profile"]', { visible: true, timeout: 20000 });
  const openProfile = async () => { await p.evaluate(() => document.querySelector('button[aria-label="Open profile"]').click()); await p.waitForSelector(".op-help-row", { timeout: 6000 }); await sleep(400); };
  await openProfile();
  let r = await rowsIn(p);
  check("Profile: Help & support, Privacy policy, Terms of service, after the preferences and before Sign out", !!r && r.order.every((x, i) => x >= 0 && (i === 0 || x > r.order[i - 1])), JSON.stringify(r?.order));
  check("Profile: three rows, each ≥ 44 px tall and inside the sheet", r?.rows.length === 3 && r.rows.every((x) => x.h >= 44 && x.inside) && !r.wide, JSON.stringify(r?.rows));
  await p.screenshot({ path: path.join(OUT, "profile-390.png") });
  const u = await tapOpens(b, p, '.op-help-row[href$="/support"]');
  check("a tap opens velayo.ai/support in a new tab; the app stays where it was", /^https:\/\/velayo\.ai\/support/.test(u || "") && (await p.evaluate(() => !!document.querySelector(".op-help-row"))), String(u));
  await p.bringToFront();
  await p.setOfflineMode(true); await waitFor(() => p.evaluate(() => navigator.onLine === false), 3000); await sleep(400);
  const off = await tapOpens(b, p, '.op-help-row[href$="/privacy"]');
  check('off grid: a tap opens nothing and says "Needs signal for now"', off === null && said === "Needs signal for now", `${off} / ${said}`);
  await p.screenshot({ path: path.join(OUT, "profile-offgrid.png") });
  await p.setOfflineMode(false);
  // the smallest phone at the largest text
  await p.setViewport({ ...VP, width: 320, height: 568 });
  const kept = await p.evaluate(() => { const k = localStorage.getItem("op_list_text_size"); localStorage.setItem("op_list_text_size", "4"); return k; });
  await p.goto(`${BASE}?hl=${Date.now()}#/home`, { waitUntil: "networkidle2" });
  await p.waitForSelector('button[aria-label="Open profile"]', { visible: true, timeout: 20000 });
  await openProfile();
  r = await rowsIn(p);
  const out = await p.evaluate(() => { const s = document.querySelector('[role="dialog"][aria-label="Account and preferences"]'); s.scrollTop = s.scrollHeight; const x = [...s.querySelectorAll("button")].find((y) => /Sign out/.test(y.textContent)).getBoundingClientRect(); return x.bottom <= window.innerHeight && x.top >= 0; });
  const scale = await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--op-text-scale").trim());
  check("320×568 at a large text size: the rows stay inside, the sheet scrolls to Sign out", Number(scale) > 1 && r.rows.every((x) => x.h >= 44 && x.inside) && !r.wide && r.top >= 0 && out, JSON.stringify({ scale, ...r }));
  await p.screenshot({ path: path.join(OUT, "profile-320-xxl.png") });
  await p.evaluate((k) => { if (k === null) localStorage.removeItem("op_list_text_size"); else localStorage.setItem("op_list_text_size", k); }, kept);
  await p.setViewport(VP); await p.goto("about:blank");

  // signed out, in a context of its own (the harness's session isn't touched)
  const ctx = await (b.createBrowserContext ? b.createBrowserContext() : b.createIncognitoBrowserContext());
  try {
    const s = await ctx.newPage(); await s.setViewport(VP);
    await s.goto(`${BASE}?hl=${Date.now()}`, { waitUntil: "networkidle2" });
    await s.waitForSelector(".home-welcome-btn.ghost:not([disabled])", { timeout: 25000 });
    await s.waitForFunction(() => !document.querySelector(".op-splash"), { timeout: 20000 });   // it covers the page, taps too
    const line = () => s.evaluate(() => {
      const n = document.querySelector(".home-welcome-links"), btn = document.querySelector(".home-welcome-actions").getBoundingClientRect();
      const a = [...n.querySelectorAll("a")].map((x) => x.getBoundingClientRect());
      return { text: n.textContent, under: n.getBoundingClientRect().top >= btn.bottom, oneLine: new Set(a.map((x) => Math.round(x.top))).size === 1, h: a.map((x) => Math.round(x.height)), fits: a.every((x) => x.left >= 0 && x.right <= window.innerWidth) };
    });
    let l = await line();
    check("signed out: Privacy · Terms · Support on one line under the buttons, each ≥ 44 px tall", l.text === "Privacy·Terms·Support" && l.under && l.oneLine && l.fits && l.h.every((h) => h >= 44), JSON.stringify(l));
    const v = await tapOpens(b, s, '.home-welcome-links a[href$="/terms"]');
    check("signed out: a tap opens velayo.ai/terms in a new tab", /^https:\/\/velayo\.ai\/terms/.test(v || ""), String(v));
    await s.bringToFront();
    await s.setOfflineMode(true); await waitFor(() => s.evaluate(() => navigator.onLine === false), 3000); await sleep(400);
    const o = await tapOpens(b, s, '.home-welcome-links a[href$="/privacy"]');
    check('signed out, off grid: opens nothing and says "Needs signal for now"', o === null && said === "Needs signal for now", `${o} / ${said}`);
    await s.setOfflineMode(false); await sleep(3000);   // the splash and the toast are gone by now
    await s.screenshot({ path: path.join(OUT, "signedout-390.png") });
    await s.setViewport({ ...VP, width: 320, height: 568 }); await sleep(300);
    l = await line();
    check("signed out at 320 px: still one line, inside the screen", l.oneLine && l.fits, JSON.stringify(l));
  } finally { await ctx.close().catch(() => {}); }
  log(`${checks - fails}/${checks} ${fails ? "FAIL" : "ALL PASS"}`);
  b.disconnect(); process.exit(fails ? 1 : 0);
})().catch((e) => { log(`FAIL  help-links: ${e.message.split("\n")[0]}`); log(`${checks - fails}/${checks + 1} FAIL`); process.exit(1); });
