// poll-pace.js — the app stops reading while hidden and slows down untouched (lib/pollPace; Dan 2026-12-25, prompt
// 62045f5). Two people: A (this walk, a real hidden tab: another tab brought in front of it, so Chrome sends its own
// visibilitychange and slows the timers as it does for a person) and B, the pair, through the database as itself.
//   1  A hidden 2 minutes: no reads after the first 5 s. Meanwhile B adds an item, checks one off, renames the place
//   2  A comes back: all three within 2 s; what was on screen stays until then; no "Loading…", no Off grid, no refused read
//   3  A checks an item with no signal, hides, the signal returns: the check reaches B with A still hidden, and A reads
//      nothing. Back again: no Off grid
//   4  eight quick hides and shows: the full catalog is read three times at most
//   5  untouched for 30 minutes (the page's clock moved on 31): one list read a minute and nothing else; the next mouse
//      move refreshes and the 2 s pace is back
// `measure` instead: requests a minute on Home — on screen, hidden, untouched — and no checks (works on any build).
// The name, the list and the clock are put back. Run under the lock after a reset, with a pair (as place-rename):
//   OP_LOCAL_PORT=3010 OP_HOUSE="Harness A" OP_PAIR_PORT=… OP_PAIR_PROFILE=… OP_PAIR_USER=A2 node local/poll-pace.js
const path = require("path");
const { spawnSync } = require("child_process");
const lib = require("../lib.js");
const houses = require("../houses.js");
const { restFor } = require("./rest.js");
const REMOTE = process.argv.includes("remote");
const MEASURE = process.argv.includes("measure");
const BASE = REMOTE ? (process.env.OP_BASE_URL || lib.DEV_URL) : require("./use-local.js").LOCAL_URL;
const HOUSE = process.env.OP_HOUSE || "Harness A";
const { sleep, log, connect, firstPage } = lib;
const VP = { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true };

let checks = 0, fails = 0;
const check = (name, ok, detail = "") => { checks++; if (!ok) fails++; log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`); };
const waitFor = async (fn, ms = 8000, step = 200) => { const t0 = Date.now(); let v; while (Date.now() - t0 < ms) { v = await fn(); if (v) return v; await sleep(step); } return v; };

// The pair's own Chrome, signed in as OP_PAIR_USER (place-rename.js openPair).
async function openPair() {
  if (!process.env.OP_PAIR_PORT || !process.env.OP_PAIR_USER) throw new Error("no pair (OP_PAIR_PORT / OP_PAIR_USER): this walk needs the second member");
  const puppeteer = require("puppeteer-core");
  const dir = path.join(__dirname, "..");
  const env = { ...process.env, OP_PORT: process.env.OP_PAIR_PORT, OP_PROFILE: process.env.OP_PAIR_PROFILE };
  spawnSync("node", ["chrome.js", "start"], { cwd: dir, env, timeout: 60000 });
  const open = async () => {
    const pb = await puppeteer.connect({ browserURL: `http://127.0.0.1:${process.env.OP_PAIR_PORT}`, defaultViewport: VP });
    const q = await firstPage(pb);
    await q.goto(`${BASE}?pair=${Date.now()}#/home`, { waitUntil: "networkidle2" });
    await q.waitForFunction(() => window.Clerk && window.Clerk.loaded, { timeout: 30000 });
    return { pb, q };
  };
  let { pb, q } = await open();
  if (!(await q.evaluate(() => !!window.Clerk.user))) {
    pb.disconnect();
    spawnSync("node", [...(REMOTE ? [] : ["-r", "./local/use-local.js"]), "signin.js"], { cwd: dir, env: { ...env, OP_USER: process.env.OP_PAIR_USER, OP_HOUSE: HOUSE }, timeout: 180000 });
    ({ pb, q } = await open());
  }
  if (!(await q.evaluate(() => !!window.Clerk.user))) throw new Error(`the pair (${process.env.OP_PAIR_USER}) could not sign in`);
  return { pb, q };
}

(async () => {
  const b = await connect(); const p = await firstPage(b);
  await p.setViewport(VP);
  const HH = (houses.load().houses[HOUSE] || {}).id;
  if (!HH) throw new Error(`${HOUSE} isn't in houses.json`);
  // Every request the app makes to the database, as it leaves: what it was, and what came back.
  const reqs = [];
  p.on("request", (r) => {
    const m = r.url().match(/\.supabase\.co\/rest\/v1\/(rpc\/)?([a-z_]+)(\?.*)?$/);
    if (!m || r.method() === "OPTIONS") return;
    const read = r.method() === "GET" || r.method() === "HEAD" || (!!m[1] && /^get_/.test(m[2]));
    const e = { at: Date.now(), read, what: m[2], catalog: m[2] === "catalog_items" && /is_global=eq\.true/.test(m[3] || ""), status: null };
    reqs.push(e);
    r.__e = e;
  });
  p.on("response", (r) => { const e = r.request().__e; if (e) e.status = r.status(); });
  const between = (from, to = Date.now()) => reqs.filter((r) => r.at >= from && r.at < to);
  const reads = (from, to) => between(from, to).filter((r) => r.read);
  const isList = (r) => /^get_list_items_for_household/.test(r.what);
  const tally = (list) => { const n = {}; list.forEach((r) => { n[r.what] = (n[r.what] || 0) + 1; }); return JSON.stringify(n); };

  const front = await b.newPage(); await front.goto("about:blank"); await p.bringToFront();
  const hide = async () => { await front.bringToFront(); return p.evaluate(() => document.visibilityState); };
  const show = async () => { await p.bringToFront(); return Date.now(); };

  const { rest, rpc } = restFor(p);
  const open = async (door) => { await p.goto(`${BASE}?pp=${Date.now()}#/${door}`, { waitUntil: "domcontentloaded" }); await waitFor(() => p.evaluate((h) => (document.querySelector('button[aria-label="Manage place"]')?.textContent || "").trim() === h, HOUSE), 15000); await sleep(5000); };
  const untouched = () => p.evaluate(() => { const real = Date.now.bind(Date); window.__realNow = window.__realNow || real; Date.now = () => window.__realNow() + 31 * 60000; });

  if (MEASURE) {
    await rpc("get_my_households", {});
    await open("home");
    const perMin = async (label, secs) => { const t = Date.now(); await sleep(secs * 1000); const l = between(t); log(`MEASURE  ${label}: ${(l.length * 60 / secs).toFixed(1)} requests a minute over ${secs} s — ${tally(l)}`); };
    await perMin("Home, on screen", 60);
    log(`tab is now ${await hide()}`); await sleep(5000);
    await perMin("Home, hidden", 60);
    await show(); await sleep(4000);
    await untouched(); await sleep(4000);
    await perMin("Home, untouched for 31 minutes", 120);
    await front.close(); await p.goto("about:blank"); b.disconnect();
    log("1/1 ALL PASS"); process.exit(0);
  }

  const NAMES = ["Apples", "Bananas", "Carrots", "Milk"];
  const rename = (r, name) => r("PATCH", `households?id=eq.${HH}`, { name });
  let pair = null;
  try {
    const ids = Object.fromEntries((await rest("GET", `catalog_items?select=id,name&is_global=eq.true&deleted_at=is.null&name=in.(${NAMES.join(",")})`)).map((r) => [r.name, r.id]));
    if (NAMES.some((n) => !ids[n])) throw new Error(`seed items missing: ${NAMES.filter((n) => !ids[n]).join(", ")}`);
    pair = await openPair();
    const B = restFor(pair.q);
    await B.rest("GET", "users?select=id&limit=1");
    const add = (r, n) => r("adjust_list_item_quantity", { p_household_id: HH, p_catalog_item_id: ids[n], p_delta: 1 });
    const row = async (n) => (await B.rest("GET", `list_items?select=id,status&household_id=eq.${HH}&catalog_item_id=eq.${ids[n]}&deleted_at=is.null`))[0] || null;
    for (const n of ["Apples", "Bananas", "Carrots"]) await add(rpc, n);
    await p.bringToFront();
    await open("shop");

    // What A sees, and a recorder on every frame while it's on screen.
    const see = () => p.evaluate(() => ({
      place: (document.querySelector('button[aria-label="Manage place"]')?.textContent || "").trim(),
      open: [...document.querySelectorAll(".list-item .li-name")].filter((e) => !e.closest(".cart-tray, .tray")).map((e) => e.textContent.trim()),
      text: document.body.innerText,
      offGrid: !!document.querySelector('[aria-label="Off grid"]') || /Off grid|OFFLINE/.test(document.body.innerText),
    }));
    const watch = () => p.evaluate(() => {
      window.__w = { frames: 0, blank: 0, loading: 0, offGrid: 0, signedOut: 0, on: true };
      const f = () => { const w = window.__w; if (!w.on) return; if (document.visibilityState === "visible") {
        const t = document.body.innerText; w.frames += 1;
        if (!document.querySelector(".list-item")) w.blank += 1;
        if (/Loading/i.test(t)) w.loading += 1;
        if (document.querySelector('[aria-label="Off grid"]') || /Off grid|OFFLINE/.test(t)) w.offGrid += 1;
        if (!window.Clerk?.user || /Sign in/i.test(t)) w.signedOut += 1; }
        requestAnimationFrame(f); };
      requestAnimationFrame(f);
    });
    const watched = () => p.evaluate(() => { window.__w.on = false; return window.__w; });
    const clean = (w) => w.frames > 5 && !w.blank && !w.loading && !w.offGrid && !w.signedOut;

    let s = await see();
    check("setup: A's List shows the three items, on screen", ["Apples", "Bananas", "Carrots"].every((n) => s.open.some((x) => x.startsWith(n))), JSON.stringify(s.open));
    const t0 = Date.now(); await sleep(10000);
    const normal = reads(t0).filter(isList).length;
    check("setup: on screen, the list is read about every 2 s", normal >= 4 && normal <= 6, `${normal} in 10 s`);

    // 1. hidden two minutes
    const state = await hide(); const tHide = Date.now();
    check("1: the tab is really hidden", state === "hidden", state);
    await sleep(60000);
    const other = `Rename one ${String(Date.now()).slice(-5)}`;
    await add(B.rpc, "Milk");
    await B.rest("PATCH", `list_items?id=eq.${(await row("Apples")).id}`, { status: "bought", status_changed_at: new Date().toISOString() });
    await rename(B.rest, other);
    await sleep(Math.max(0, tHide + 120000 - Date.now()));
    const hiddenReads = reads(tHide + 5000);
    check("1: hidden 2 minutes, no reads after the first 5 s", hiddenReads.length === 0, hiddenReads.length ? tally(hiddenReads) : `${reads(tHide, tHide + 5000).length} in the first 5 s`);

    // 2. back
    await watch();
    const tBack = await show();
    const got = await waitFor(async () => { const v = await see(); return v.place === other && v.open.some((x) => x.startsWith("Milk")) && !v.open.some((x) => x.startsWith("Apples")) ? v : null; }, 15000, 50);
    const took = Date.now() - tBack;
    check("2: back → the item added, the one checked off and the new name, within 2 s", !!got && took <= 2000, `${took} ms`);
    await sleep(4000);
    let w = await watched();
    check("2: the list stayed on screen: never blank, no Loading, no Off grid, still signed in", clean(w), JSON.stringify(w));
    const bad = between(tBack).filter((r) => r.status >= 400 || r.status === null);
    check("2: no read was refused or lost (the token was renewed first)", bad.length === 0, bad.length ? JSON.stringify(bad) : `${between(tBack).length} requests, all answered`);

    // 3. a check with no signal, sent while hidden
    await p.setOfflineMode(true); await sleep(800);
    await p.evaluate((name) => { const r = [...document.querySelectorAll(".list-item")].find((e) => (e.querySelector(".li-name")?.textContent || "").trim().startsWith(name)); r.querySelector('button.shop-check').click(); }, "Bananas");
    await sleep(1500);
    check("3: checked off with no signal; the server doesn't have it yet", (await row("Bananas")).status === "pending");
    await hide(); await sleep(3000);
    await p.setOfflineMode(false); const tSignal = Date.now();
    const sent = await waitFor(async () => (await row("Bananas")).status === "bought", 30000, 500);
    check("3: the signal returns with A hidden: the check reaches B", !!sent && (await p.evaluate(() => document.visibilityState)) === "hidden", `${((Date.now() - tSignal) / 1000).toFixed(1)} s`);
    await sleep(12000);
    const quiet = reads(tSignal).filter((r) => isList(r) || r.catalog || r.what === "get_my_households" || r.what === "asks");
    check("3: and A read nothing while it did", quiet.length === 0, `sent and looked up: ${tally(between(tSignal))}`);
    await watch(); await show(); await sleep(6000);
    w = await watched(); s = await see();
    // Off grid was on screen when A hid it, so its first frames may still show it, until the refresh answers.
    check("3: back: the list is there and Off grid is gone", !w.blank && !w.loading && !w.signedOut && !s.offGrid && w.offGrid < w.frames / 2, JSON.stringify(w));

    // 4. quick hides and shows
    await sleep(3000);
    const tQuick = Date.now();
    for (let i = 0; i < 8; i++) { await hide(); await sleep(150); await show(); await sleep(150); }
    const quickMs = Date.now() - tQuick;
    await sleep(4000);
    const cat = reads(tQuick).filter((r) => r.catalog).length;
    // one at the first return, one every 2 s at most after it, and the 20 s poll may land in here once
    check("4: eight quick hides and shows don't stack up", cat >= 1 && cat <= Math.ceil(quickMs / 2000) + 2, `${cat} catalog reads for 8 returns in ${quickMs} ms`);

    // 5. untouched
    await untouched(); await sleep(3000);
    const tSlow = Date.now(); await sleep(122000);
    const slow = reads(tSlow);
    const nList = slow.filter(isList).length;
    const rest5 = slow.filter((r) => !isList(r) && r.what !== "list_item_contributors");   // the list check's own second half
    check("5: untouched for 30 minutes: one list check a minute, nothing else", nList >= 1 && nList <= 3 && rest5.length === 0, `${nList} list checks in 2 min · ${tally(slow)}`);
    const tMove = Date.now();
    await p.mouse.move(100, 300); await p.mouse.move(140, 320);
    await sleep(10000);
    const after = reads(tMove);
    check("5: the next touch refreshes everything and the pace is back", after.filter(isList).length >= 4 && after.some((r) => r.catalog) && after.some((r) => r.what === "get_my_households"), tally(after));
  } finally {
    await p.setOfflineMode(false).catch(() => {});
    await rename(rest, HOUSE).catch((e) => log(`could not put the name back: ${e.message}`));
    check("tidy: the place has its own name again", ((await rest("GET", `households?select=name&id=eq.${HH}`).catch(() => []))[0] || {}).name === HOUSE);
    await front.close().catch(() => {});
    await p.goto("about:blank").catch(() => {});
    if (pair) { await pair.q.goto("about:blank").catch(() => {}); pair.pb.disconnect(); }
    b.disconnect();
  }
  log(`${checks - fails}/${checks} ${fails ? "FAIL" : "ALL PASS"}`);
  process.exit(fails ? 1 : 0);
})().catch((e) => { log(`FAIL  poll-pace: ${e.message.split("\n")[0]}`); log(`${checks - fails}/${checks + 1} FAIL`); process.exit(1); });
