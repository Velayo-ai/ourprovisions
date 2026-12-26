// calm-front-door.js — CALM HOME, Amendment 3 (Dan 2026-12-23, "Home is the front door"; prompt 17adf35 / handoff
// 56283a2): a calm-on build only (REACT_APP_FEATURE_CALM_HOME=on, with Events and one add, as the exp/calm-home
// preview). Two people: this walk's user (the house's first member) and the pair (OP_PAIR_USER in its own Chrome, as
// others.js), phone view 390×844.
//   A  where the app opens:  a new open with items left → Home (#/home); a link to a door (#/plan, no history state) →
//      that door; a manual reload on the app's own #/shop → stays on the List; the app's own #/shop restored by Back
//      → Home (or a NOTE when Chrome restores the page from memory: no new load); a shared recipe link (/g/<code>)
//      → as today (D4a: the List while anything is left); this person's trip under way → List; the pair's trip
//      under way → still Home
//   A  coming back: hidden 61 min → Home at the top; 59 min → stays; 61 min with a sheet open → stays (the clock is
//      moved in the page, the hide / show is a visibilitychange)
//   B  the list line opens the List; its tap area ≥ 44 px and clear of "Open list →"'s; one button in the section
//   D  "All set.": this user wraps up everything → their Home says "All set." · "Shopped today." with "Add items →"
//      (a text action, as "Open list →") and no filled button; the pair's Home turns too, without a reload; the pair adds one item → both
//      show its line; it leaves → both "All set." again
// Trips the house closed in the last 7 days before the walk are aged 8 days first (else Home would already say
// "All set."). Tidy: the walk's items off the List, the recipe and its gift gone, sessions ended.
// Run it after a reset, under the lock, with a pair: OP_LOCAL_PORT=3010 OP_HOUSE="Harness A" OP_PAIR_PORT=… \
//   OP_PAIR_PROFILE=… OP_PAIR_USER=harness-a2 node local/calm-front-door.js
const path = require("path");
const { spawnSync } = require("child_process");
const lib = require("../lib.js");
const { restFor } = require("./rest.js");
const REMOTE = process.argv[2] === "remote";
const BASE = REMOTE ? (process.env.OP_BASE_URL || lib.DEV_URL) : require("./use-local.js").LOCAL_URL;
const HOUSE = process.env.OP_HOUSE || "Harness A";
const { sleep, log, connect, firstPage } = lib;
const VP = { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true };

let checks = 0, fails = 0;
const check = (name, ok, detail = "") => { checks++; if (!ok) fails++; log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`); };
const waitFor = async (fn, ms = 8000, step = 250) => { const t0 = Date.now(); let v; while (Date.now() - t0 < ms) { v = await fn(); if (v) return v; await sleep(step); } return v; };
const ITEMS = ["Carrots", "Apples", "Bananas"];

// The pair's own harness Chrome (others.js openPair): started, signed in as OP_PAIR_USER if it isn't.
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
  // A NEW OPEN: a fresh navigation with no hash (a query only busts the cache) — what the Home Screen icon does.
  const open = async (pg = p, hash = "") => { await pg.goto(`${BASE}?fd=${Date.now()}${hash}`, { waitUntil: "networkidle2" }); await sleep(3500); };
  const where = (pg = p) => pg.evaluate(() => ({ hash: location.hash, home: !!document.querySelector(".home.calm"), list: !!document.querySelector(".list-item, .op-list-filter, .shop-empty"),
    state: history.state, nav: (performance.getEntriesByType("navigation")[0] || {}).type }));
  const listSec = (pg = p) => pg.evaluate(() => {
    const s = document.querySelector(".home.calm .calm-list"); if (!s) return null;
    const t = (e) => (e ? e.textContent.replace(/\s+/g, " ").trim() : null);
    return { state: s.getAttribute("data-state"), title: t(s.querySelector(".calm-title")), sub: t(s.querySelector(".calm-sub")),
      buttons: [...s.querySelectorAll("button")].map((x) => ({ cls: x.className, text: t(x), after: getComputedStyle(x, "::after").content })), fills: document.querySelectorAll(".home.calm .calm-fill").length };
  });
  await open();
  check("a calm-on build (data-op-calm-home = op-calm-home:on)", await p.evaluate(() => document.querySelector("[data-op-calm-home]")?.getAttribute("data-op-calm-home") === "op-calm-home:on"));
  const { rest, rpc } = restFor(p);
  const hh = (await rest("GET", `households?select=id&name=eq.${encodeURIComponent(HOUSE)}&deleted_at=is.null`))[0];
  if (!hh) { log(`FAIL  no household "${HOUSE}"`); process.exit(1); }
  const HH = hh.id;
  const me = await rpc("get_current_user_id", {}).catch(() => null);
  const rows = await rest("GET", `catalog_items?select=id,name&is_global=eq.true&deleted_at=is.null&name=in.(${ITEMS.map((n) => `"${n}"`).join(",")})`);
  const cid = {}; rows.forEach((r) => { cid[r.name] = cid[r.name] || r.id; });
  if (ITEMS.some((n) => !cid[n])) { log(`FAIL  no seed item ${ITEMS.filter((n) => !cid[n]).join(", ")}`); process.exit(1); }
  let pair = null, mealId = null;
  const endMySessions = () => rest("PATCH", `shopping_sessions?household_id=eq.${HH}&user_id=eq.${me}&ended_at=is.null`, { ended_at: new Date().toISOString() }).catch(() => {});
  try {
    // set-up: no trip of mine open, recent trips aged past the 7 days, three items on the List
    await endMySessions();
    const week = new Date(Date.now() - 7 * 24 * 3600e3).toISOString(), aged = new Date(Date.now() - 8 * 24 * 3600e3).toISOString();
    await rest("PATCH", `provision_cycles?household_id=eq.${HH}&closed_at=gt.${week}&deleted_at=is.null`, { closed_at: aged }).catch((e) => log(`NOTE  aging the house's recent trips: ${e.message}`));
    for (const n of ITEMS) { await rpc("remove_list_item", { p_household_id: HH, p_catalog_item_id: cid[n] }).catch(() => {}); await rpc("adjust_list_item_quantity", { p_household_id: HH, p_catalog_item_id: cid[n], p_delta: 1, p_price_per_unit: null }); }

    // ── A: where the app opens ──
    await open();
    let w = await where();
    check("A rule 3: a new open with 3 things left → Home (#/home), not the List", w.home && w.hash === "#/home", JSON.stringify(w));
    check("A: the hash the app wrote carries its mark (history.state)", !!(w.state && w.state.opOwnHash === 1), JSON.stringify(w.state));
    await open(p, "#/plan");
    w = await where();
    check("A rule 1: a link to a door (#/plan, no state) → Plan", w.hash === "#/plan" && !w.home, JSON.stringify(w));
    // the List by its door: the app's own #/shop, then a manual reload — may stay where it was
    await open();
    await p.evaluate(() => [...document.querySelectorAll(".helm-door")].find((x) => x.querySelector(".helm-label")?.textContent.trim() === "List")?.click());
    await sleep(1500);
    w = await where();
    check("A: the List door writes #/shop with the mark", w.hash === "#/shop" && !!(w.state && w.state.opOwnHash === 1), JSON.stringify(w));
    await p.reload({ waitUntil: "networkidle2" }); await sleep(3500);
    w = await where();
    check("A: a manual reload on the app's own #/shop stays on the List", w.hash === "#/shop" && !w.home && w.nav === "reload", JSON.stringify(w));
    // a restored tab: away to another page, then Back — a new load (back_forward) with the app's mark → Home
    await p.goto("about:blank"); await sleep(500);
    await p.goBack({ waitUntil: "networkidle2" }).catch(() => null); await sleep(3500);
    w = await where();
    if (w.nav === "back_forward" && w.hash !== "#/shop") check("A: the app's own leftover #/shop on a restored tab is not a link → Home", w.home && w.hash === "#/home", JSON.stringify(w));
    else if (w.nav === "back_forward") check("A: the app's own leftover #/shop on a restored tab is not a link → Home", false, JSON.stringify(w));
    else log(`NOTE  A: Back restored the page from memory (${JSON.stringify(w)}) — no new load, nothing to decide`);
    // a shared recipe link: as today (D4a) — the List while anything is left to buy
    const meal = (await rest("POST", "meals", { household_id: HH, name: "Front door soup", base_servings: 1, created_by: me }))[0];
    mealId = meal && meal.id;
    const gift = mealId ? await rpc("give_meal", { p_meal_id: mealId, p_note: null }).catch((e) => ({ error: e.message })) : null;
    const code = gift && (gift.code || (Array.isArray(gift) && gift[0]?.code) || null);
    if (code) {
      await p.goto(new URL(`g/${code}`, BASE).href, { waitUntil: "networkidle2" }); await sleep(4500);
      w = await where();
      check("A rule 1: a shared recipe link lands as today (D4a: the List, 3 things left)", w.hash.startsWith("#/shop") && !w.home, JSON.stringify(w));
      for (let i = 0; i < 2; i++) { await lib.clickText(p, /^(Not now|Close|Maybe later|Skip)\b/).catch(() => null); await sleep(600); }
    } else check("A rule 1: a shared recipe link (give_meal gave a code)", false, JSON.stringify(gift));
    // this person's trip under way → List; the pair's → still Home
    await open(p, "#/shop");
    await p.evaluate(() => document.querySelector('.list-item .shop-check[aria-checked="false"]')?.click()); await sleep(4500);
    const mine = await waitFor(async () => (await rest("GET", `shopping_sessions?select=id&household_id=eq.${HH}&user_id=eq.${me}&ended_at=is.null&deleted_at=is.null`)).length > 0, 6000);
    await open();
    w = await where();
    check("A rule 2: my trip under way (my own open session) → a new open lands on the List", !!mine && !w.home && w.hash === "#/shop", JSON.stringify({ mine: !!mine, ...w }));
    // put it back: unchecked, my session ended
    await p.evaluate(() => document.querySelector('.list-item .shop-check[aria-checked="true"], .cart-tray .shop-check[aria-checked="true"]')?.click()).catch(() => {}); await sleep(1500);
    await rest("PATCH", `list_items?household_id=eq.${HH}&status=eq.bought&deleted_at=is.null`, { status: "pending" }).catch(() => {});
    await endMySessions();
    pair = await openPair();
    // the pair's open place on this site may be its own (on the dev site it was "My Household", 2026-12-23: every pair
    // check read the wrong place): the walk's house, as the app remembers it (lib/rememberedHousehold activeKeyFor)
    await pair.q.evaluate((hh) => localStorage.setItem(`activeHouseholdId:${window.Clerk.user.id}`, hh), HH);
    await open(pair.q);
    const pairPlace = await pair.q.evaluate(() => (document.querySelector('button[aria-label="Manage place"]')?.innerText || "").trim());
    check(`the pair is in ${HOUSE}`, pairPlace.toLowerCase() === HOUSE.toLowerCase(), pairPlace);
    const { rest: qrest, rpc: qrpc } = restFor(pair.q);
    const pairId = await qrpc("get_current_user_id", {}).catch(() => null);
    // the pair checks one off on their List, as a person would: their trip is under way
    await open(pair.q, "#/shop");
    await pair.q.evaluate(() => document.querySelector('.list-item .shop-check[aria-checked="false"]')?.click()); await sleep(4500);
    const theirs = await waitFor(async () => (await qrest("GET", `shopping_sessions?select=id&household_id=eq.${HH}&user_id=eq.${pairId}&ended_at=is.null&deleted_at=is.null`)).length > 0, 6000);
    await open();
    w = await where();
    check("A: another member's trip under way doesn't count → Home", !!theirs && w.home && w.hash === "#/home", JSON.stringify({ theirs: !!theirs, ...w }));
    await rest("PATCH", `list_items?household_id=eq.${HH}&status=eq.bought&deleted_at=is.null`, { status: "pending" }).catch(() => {});
    await qrest("PATCH", `shopping_sessions?household_id=eq.${HH}&user_id=eq.${pairId}&ended_at=is.null`, { ended_at: new Date().toISOString() }).catch(() => {});

    // ── A: coming back after a while (the clock moved in the page; hidden / shown by visibilitychange) ──
    const away = (mins, prep = null) => p.evaluate(async (mins, prep) => {
      const vis = (v) => { Object.defineProperty(document, "visibilityState", { configurable: true, get: () => v }); document.dispatchEvent(new Event("visibilitychange")); };
      if (prep === "sheet") document.querySelector(".op-list-filter")?.scrollIntoView();
      vis("hidden");
      const real = Date.now.bind(Date), shift = mins * 60 * 1000;
      Date.now = () => real() + shift;
      vis("visible");
      await new Promise((r) => setTimeout(r, 900));
      Date.now = real;
      delete document.visibilityState;
      return { hash: location.hash, home: !!document.querySelector(".home.calm") };
    }, mins, prep);
    await open(p, "#/plan");
    let r = await away(59);
    check("A: hidden 59 min, then shown → stays (Plan)", r.hash === "#/plan" && !r.home, JSON.stringify(r));
    r = await away(61);
    check("A: hidden 61 min, then shown → Home", r.hash === "#/home" && r.home, JSON.stringify(r));
    const top = await p.evaluate(() => Math.round(window.scrollY + (document.querySelector(".phone-scroll")?.scrollTop || 0)));
    check("A: … at the top", top === 0, String(top));
    await open(p, "#/plan");
    // Plan's + (the Meals feeder, a sheet), as week-card opens it
    const sheet = await p.evaluate(() => { const bt = document.querySelector('.plan-ctl .hdr-action[aria-label="Add a meal to this week"]') || document.querySelector(".plan-welcome-add"); bt?.click(); return !!bt; });
    await sleep(1200);
    const open1 = await p.evaluate(() => !!document.querySelector(".meals-feeder.open"));
    r = await away(61);
    check("A: hidden 61 min with a sheet open → nothing moves", sheet && open1 && r.hash === "#/plan", JSON.stringify({ sheet, open: open1, ...r }));
    await p.keyboard.press("Escape").catch(() => {}); await sleep(600);

    // ── B: the list line opens the List ──
    await open();
    const tap = await p.evaluate(() => {
      const t = document.querySelector(".home.calm .calm-list .calm-line-tap"), l = document.querySelector(".home.calm .calm-list .calm-link");
      if (!t || !l) return null;
      const a = t.getBoundingClientRect(), bl = l.getBoundingClientRect();
      return { h: Math.round(a.height * 10) / 10, gap: Math.round((bl.top - a.bottom) * 10) / 10, controls: [...document.querySelectorAll(".home.calm .calm-list button, .home.calm .calm-list [role=button], .home.calm .calm-list a")].filter((e) => e.textContent !== "How was the last trip?").length };
    });
    check("B: the line's tap area is ≥ 44 px and ends where Open list's begins; Open list the only control", !!tap && tap.h >= 44 && tap.gap >= -0.5 && tap.controls === 1, JSON.stringify(tap));
    await p.evaluate(() => document.querySelector(".home.calm .calm-list .calm-line-tap .calm-title")?.click()); await sleep(1500);
    w = await where();
    check("B: a tap on the line opens the List", w.hash === "#/shop" && !w.home, JSON.stringify(w));

    // ── D: "All set." — I wrap up everything; the pair's Home turns too, without a reload ──
    await open(pair.q);
    const pairBefore = await listSec(pair.q);
    await open(p, "#/shop");
    for (let i = 0; i < 6; i++) { const left = await p.evaluate(() => { const c = document.querySelector('.list-item .shop-check[aria-checked="false"]'); if (!c) return 0; c.click(); return 1; }); if (!left) break; await sleep(1200); await lib.clickText(p, /^(Skip|Not now)\b/).catch(() => null); }
    const done = await waitFor(() => p.$(".all-done-btn"), 15000);
    await p.evaluate(() => document.querySelector(".all-done-btn")?.click()); await sleep(2500);
    for (let i = 0; i < 3; i++) { await lib.clickText(p, /^(Skip|Not now|Done|Close)\b/).catch(() => null); await sleep(900); }
    await open();
    let s = await waitFor(async () => { const x = await listSec(); return x && x.state === "shopped" ? x : null; }, 8000) || await listSec();
    check("D: after my Wrap up — \"All set.\" · \"Shopped today.\", then \"Add items →\" as a text action like \"Open list →\" (Dan 2026-12-23), no filled button on Home (the question about the trip is trip-total's, P18)", !!done && s?.state === "shopped" && s.title === "All set." && s.sub === "Shopped today." && JSON.stringify(s.buttons.filter((x) => x.text !== "How was the last trip?")) === JSON.stringify([{ cls: "calm-link calm-add", text: "Add items", after: '"\u00a0\u2192"' }]) && s.fills === 0, JSON.stringify(s));
    let t = await waitFor(async () => { const x = await listSec(pair.q); return x && x.state === "shopped" ? x : null; }, 10000) || await listSec(pair.q);
    check("D: the pair's Home (open the whole time) turns to \"All set.\" without a reload", pairBefore?.state === "live" && t?.state === "shopped" && t.title === "All set.", JSON.stringify({ before: pairBefore?.state, after: t }));
    await qrpc("adjust_list_item_quantity", { p_household_id: HH, p_catalog_item_id: cid.Carrots, p_delta: 1, p_price_per_unit: null });
    s = await waitFor(async () => { const x = await listSec(); return x && x.state === "live" ? x : null; }, 10000) || await listSec();
    t = await waitFor(async () => { const x = await listSec(pair.q); return x && x.state === "live" ? x : null; }, 10000) || await listSec(pair.q);
    check("D: the pair adds one item → both Homes show its line", s?.state === "live" && t?.state === "live" && /^Carrots\b/.test(s.title || "") && /^Carrots\b/.test(t.title || ""), JSON.stringify({ me: s?.title, pair: t?.title }));
    await qrpc("remove_list_item", { p_household_id: HH, p_catalog_item_id: cid.Carrots });
    s = await waitFor(async () => { const x = await listSec(); return x && x.state === "shopped" ? x : null; }, 10000) || await listSec();
    t = await waitFor(async () => { const x = await listSec(pair.q); return x && x.state === "shopped" ? x : null; }, 10000) || await listSec(pair.q);
    check("D: it leaves → both back to \"All set.\"", s?.state === "shopped" && t?.state === "shopped", JSON.stringify({ me: s?.state, pair: t?.state }));

    // ── Family news (SPEC_trip_records §4): my wrap-up is the pair's news, never mine; the pair swipes it away, it stays gone ──
    const rec = ((await rest("GET", `trip_records?select=id,store_name,wrapped_by&household_id=eq.${HH}&order=wrapped_at.desc&limit=1`).catch(() => [])) || [])[0] || null;
    const prof = ((await rpc("get_household_member_profiles", { p_household_id: HH }).catch(() => [])) || []).find((x) => x.user_id === me);
    const first = String(prof?.full_name || "").trim().split(/\s+/)[0] || "";
    const want = first ? `${first} went shopping${rec?.store_name ? ` at ${rec.store_name}` : ""}.` : null;
    const news = (pg) => pg.evaluate(() => {
      const n = document.querySelector(".home.calm .calm-news"); if (!n) return null;
      const d = document.querySelector(".home.calm .home-date").getBoundingClientRect(), l = document.querySelector(".home.calm .calm-label").getBoundingClientRect(), r = n.getBoundingClientRect();
      const s = getComputedStyle(n);
      return { id: n.getAttribute("data-news-id"), text: n.textContent.trim(), between: d.bottom <= r.top && r.bottom <= l.top, font: s.fontFamily.split(",")[0].replace(/["']/g, ""), px: parseFloat(s.fontSize) };
    });
    const pn = await waitFor(async () => { const x = await news(pair.q); return x && rec && x.id === rec.id ? x : null; }, 26000) || await news(pair.q);
    check(`news: the pair's Home (no reload) says "${want}" between the date and Shopping list, Newsreader 18`, !!rec && rec.wrapped_by === me && !!pn && pn.text === want && pn.id === rec.id && pn.between && pn.font === "Newsreader" && pn.px === 18, JSON.stringify({ rec, pn, want }));
    await open();
    // (this user may see the pair's own trip from earlier today: that's news for them; never this trip of theirs)
    const myNews = await news(p);
    const mineBy = myNews ? (((await rest("GET", `trip_records?select=wrapped_by&id=eq.${myNews.id}`).catch(() => [])) || [])[0] || {}).wrapped_by : null;
    check("news: my own Home never shows my own trip", !!rec && (!myNews || (myNews.id !== rec.id && mineBy !== me)), JSON.stringify({ myNews, mineBy }));
    // the band (Dan 2026-12-23): 44 px, edge to edge, square, the deck's sand, "Clear" in the quiet brown (≥ 4.5:1); the
    // line itself where it was (its text 20 px under the date, 24 px over "Shopping list")
    const band = await pair.q.evaluate(() => {
      const n = document.querySelector(".home.calm .calm-news"); if (!n) return null;
      const sw = n.closest(".calm-news-wrap").firstElementChild, panel = sw.firstElementChild, label = panel.querySelector("span");
      const r = sw.getBoundingClientRect(), ns = getComputedStyle(n), lines = Math.round((n.getBoundingClientRect().height - parseFloat(ns.paddingTop) - parseFloat(ns.paddingBottom)) / parseFloat(ns.lineHeight));
      const textTop = n.getBoundingClientRect().top + parseFloat(ns.paddingTop), textBottom = n.getBoundingClientRect().bottom - parseFloat(ns.paddingBottom);
      const d = document.querySelector(".home.calm .home-date").getBoundingClientRect(), l = document.querySelector(".home.calm .calm-label").getBoundingClientRect();
      const lum = (c) => { const v = c.match(/\d+(\.\d+)?/g).slice(0, 3).map((x) => x / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
      const ps = getComputedStyle(panel), ls = getComputedStyle(label), a = lum(ps.backgroundColor), b = lum(ls.color);
      return { h: Math.round(r.height * 10) / 10, lines, left: Math.round(r.left), right: Math.round(r.right), vw: document.documentElement.clientWidth,
        radius: getComputedStyle(sw).borderTopLeftRadius + "/" + ps.borderTopLeftRadius, bg: ps.backgroundColor, ink: ls.color,
        contrast: Math.round(((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)) * 100) / 100,
        above: Math.round((textTop - d.bottom) * 10) / 10, below: Math.round((l.top - textBottom) * 10) / 10, top: r.top };
    });
    check("news band: 44 px for one line, edge to edge, square, sand #F1E7D8 with \"Clear\" in #6F5A45 (≥ 4.5:1); the line still 20 px under the date and 24 over Shopping list",
      !!band && (band.lines !== 1 || Math.abs(band.h - 44) <= 0.5) && band.left === 0 && band.right === band.vw && band.radius === "0px/0px"
        && band.bg === "rgb(241, 231, 216)" && band.ink === "rgb(111, 90, 69)" && band.contrast >= 4.5 && Math.abs(band.above - 20) <= 1 && Math.abs(band.below - 24) <= 1, JSON.stringify(band));
    // the swipe starts 3 px inside the band's top edge: the whole 44 px is the swipe area
    const bx = await pair.q.evaluate(() => { const r = document.querySelector(".home.calm .calm-news-wrap")?.firstElementChild?.getBoundingClientRect(); return r ? { x: r.left + r.width * 0.8, y: r.top + 3 } : null; });
    if (bx) { await pair.q.mouse.move(bx.x, bx.y); await pair.q.mouse.down(); for (let i = 1; i <= 12; i++) { await pair.q.mouse.move(bx.x - i * 18, bx.y); await sleep(16); } await pair.q.mouse.up(); await sleep(1000); }
    const goneNow = !(await news(pair.q));
    const kept = await pair.q.evaluate(() => localStorage.getItem("op_news_cleared") || "");
    await open(pair.q);
    await sleep(2500);
    const goneAfter = !(await news(pair.q));
    check("news: the pair swipes it away (Clear) — gone, and still gone after a reload (kept on that phone)", !!bx && goneNow && goneAfter && !!rec && kept.includes(rec.id), JSON.stringify({ swiped: !!bx, goneNow, goneAfter, kept: kept.slice(-120) }));
  } catch (e) {
    check("the walk ran to the end", false, e.message);
  } finally {
    for (const n of ITEMS) await rpc("remove_list_item", { p_household_id: HH, p_catalog_item_id: cid[n] }).catch(() => {});
    await endMySessions();
    if (mealId) {
      await rpc("revoke_meal_gifts", { p_meal_id: mealId }).catch((e) => log(`NOTE  revoke gift: ${e.message}`));
      await rest("PATCH", `meals?id=eq.${mealId}`, { deleted_at: new Date().toISOString() }).catch((e) => log(`NOTE  meal delete: ${e.message}`));
    }
    if (pair) {
      await pair.q.goto("about:blank").catch(() => {}); pair.pb.disconnect();
      spawnSync("node", ["chrome.js", "stop"], { cwd: path.join(__dirname, ".."), env: { ...process.env, OP_PORT: process.env.OP_PAIR_PORT, OP_PROFILE: process.env.OP_PAIR_PROFILE }, timeout: 60000 });
    }
    const left = (await rest("GET", `list_items?select=id&household_id=eq.${HH}&deleted_at=is.null&quantity=gt.0`).catch(() => [])) || [];
    check("tidied: nothing on the list", left.length === 0, `list ${left.length}`);
    await p.goto(BASE + "#/home", { waitUntil: "networkidle2" }).catch(() => {});
  }
  log(`${checks - fails}/${checks} ${fails ? "FAIL" : "ALL PASS"}`);
  b.disconnect();
})().catch((e) => { console.error(e); process.exit(1); });
