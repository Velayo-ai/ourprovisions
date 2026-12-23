// swipe-undo.js — SPEC_swipe_remove_undo's seven cases (2026-12-13), phone view, REAL touch (lib.touchDrag), two sessions.
//   A  the harness Chrome (the walk's house, OP_HOUSE): swipes on the List with a finger, goes off grid as in airplane mode (navigator.onLine false + its database requests failed).
//   B  the house's second member in its own harness Chrome (the pair: OP_PAIR_PORT / OP_PAIR_PROFILE / OP_PAIR_USER;
//      tier.js gives it to Harness A). Its adds and its quantity change go through the app's own RPC with B's token.
// Cases:
//   1 online, your own item: toast "{Item} off the list", gone on A and (a poll later) on B; Undo → the SAME row id back
//     at its quantity, its contributors intact, back on B
//   2 online, B's item: no dialog; the toast says "· added by {B}" (inside .op-name); it expires → removed on both
//   3 off grid: swipe → gone + toast; Undo → back; reconnected, A sends NO list_items write; the row is live
//   4 off grid: swipe, no Undo, reconnect → removed on the server; B sees it go
//   5 off grid: swipe; B changes that row's quantity; A reconnects → NOT removed (stale); A shows B's quantity
//   6 an Ask pick: no dialog; the toast says "· picked by {kid}"
//   7 (Events build) a lone event row and a merged row: the swipe still opens their details
// Amendment A1 (098 undo_list_removal; prompt 84072bd: "an Undo is not a revive"):
//   1b an Ask-picked row: swipe → Undo → "Picked by {kid}" back (the row and the server's picked_by_labels)
//   1c a meal-added row: swipe → Undo → its "For {meal}" line back (the row and its list_item_meals link)
//   1d / 1e (Events build) the same two through the item details sheet's Remove → Undo (a merged row's sheet)
// Leftovers from a crashed run: the walk's items off the list and any "SWU …" event the walk made, before and after.
// Flag-on build (one add), signed in; local, or `remote` for the dev URL.
const lib = require("../lib.js");
const { restFor } = require("./rest.js");
const REMOTE = process.argv[2] === "remote";
const BASE = REMOTE ? lib.DEV_URL : require("./use-local.js").LOCAL_URL;
const HOUSE = process.env.OP_HOUSE || "Harness A";
const { sleep, log, connect, firstPage } = lib;
if (!process.env.OP_PAIR_PORT) { log("FAIL  swipe-undo needs the house's second member (OP_PAIR_PORT: tier.js gives it to Harness A)"); process.exit(1); }

let checks = 0, fails = 0;
const check = (name, ok, detail = "") => { checks++; if (!ok) fails++; log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`); };
const ITEMS = { own: "Carrots", theirs: "Garlic", offUndo: "Lemons", offSend: "Onions", stale: "Pasta", pick: "Rice", event: "Spinach", meal: "Tomatoes" };
const PHONE = { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const waitFor = async (fn, ms = 10000, step = 200) => { const t0 = Date.now(); let v; while (Date.now() - t0 < ms) { v = await fn(); if (v) return v; await sleep(step); } return v; };

// The row on the List (never the In cart tray) by its name.
const rowNames = (pg) => pg.evaluate(() => [...document.querySelectorAll(".list-item")]
  .filter((r) => !r.closest(".tray-body") && r.offsetParent)
  .map((r) => (r.querySelector(".li-name")?.childNodes[0]?.textContent || "").trim()));
const onList = async (pg, name) => (await rowNames(pg)).includes(name);
const rowText = (pg, name) => pg.evaluate((name) => {
  const r = [...document.querySelectorAll(".list-item")].find((x) => !x.closest(".tray-body") && x.offsetParent && (x.querySelector(".li-name")?.childNodes[0]?.textContent || "").trim() === name);
  return r ? r.innerText.replace(/\s+/g, " ").trim() : null;
}, name);
// A finger's swipe: from 70% across the row, 160 px left, in steps (SwipeToRemove's touch handlers, as on a phone).
async function swipe(pg, name) {
  const box = await pg.evaluate((name) => {
    const r = [...document.querySelectorAll(".list-item")].find((x) => !x.closest(".tray-body") && x.offsetParent && (x.querySelector(".li-name")?.childNodes[0]?.textContent || "").trim() === name);
    if (!r) return null;
    r.scrollIntoView({ block: "center" });
    return true;
  }, name);
  if (!box) return false;
  await sleep(400);
  const b = await pg.evaluate((name) => {
    const r = [...document.querySelectorAll(".list-item")].find((x) => !x.closest(".tray-body") && x.offsetParent && (x.querySelector(".li-name")?.childNodes[0]?.textContent || "").trim() === name);
    const q = r.getBoundingClientRect();
    return { x: q.left + q.width * 0.7, y: q.top + q.height / 2 };
  }, name);
  await lib.touchDrag(pg, b.x, b.y, b.x - 160, b.y, 10);
  await sleep(700);   // SwipeToRemove's 400 ms slide, then onRemove
  return true;
}
const toast = (pg) => pg.evaluate(() => {
  const t = document.querySelector(".op-toast");
  if (!t) return null;
  const span = t.querySelector(":scope > span");
  const btn = t.querySelector("button");
  return { text: (span?.innerText || "").replace(/\s+/g, " ").trim(), action: btn ? btn.textContent.trim() : null, masked: !!span?.classList.contains("op-name") };
});
const tapUndo = (pg) => pg.evaluate(() => { const b = [...document.querySelectorAll(".op-toast button")].find((x) => /undo/i.test(x.innerText)); if (b) b.click(); return !!b; });
const confirmDialog = (pg) => pg.evaluate(() => !!document.querySelector('[role="dialog"][aria-label="Remove from list?"]'));
// The item details sheet's Remove (the sheet is a merged / event row's: E23).
const removeInDetails = (pg) => pg.evaluate(() => { const b = document.querySelector('[role="dialog"][aria-label="Item details"] .op-details-remove'); if (b) b.click(); return !!b; });
const detailsOpen = (pg) => pg.evaluate(() => !!document.querySelector('[role="dialog"][aria-label="Item details"]'));

async function openPair(HH, rpc) {
  const path = require("path");
  const { spawnSync } = require("child_process");
  const puppeteer = require("puppeteer-core");
  const dir = path.join(__dirname, "..");
  const env = { ...process.env, OP_PORT: process.env.OP_PAIR_PORT, OP_PROFILE: process.env.OP_PAIR_PROFILE };
  spawnSync("node", ["chrome.js", "start"], { cwd: dir, env, timeout: 60000 });
  const open = async () => {
    const pb = await puppeteer.connect({ browserURL: `http://127.0.0.1:${process.env.OP_PAIR_PORT}`, defaultViewport: PHONE });
    const q = await firstPage(pb);
    await q.goto(`${BASE}?pair=${Date.now()}#/shop`, { waitUntil: "networkidle2" });
    await q.waitForFunction(() => window.Clerk && window.Clerk.loaded, { timeout: 30000 });
    return { pb, q };
  };
  let { pb, q } = await open();
  if (!(await q.evaluate(() => !!window.Clerk.user))) {
    pb.disconnect();
    spawnSync("node", [...(REMOTE ? [] : ["-r", "./local/use-local.js"]), "signin.js"], { cwd: dir, env: { ...env, OP_USER: process.env.OP_PAIR_USER, OP_HOUSE: HOUSE }, timeout: 180000 });
    ({ pb, q } = await open());
  }
  const clerk = await q.evaluate(() => window.Clerk.user.id);
  const me = (await rpc("get_household_member_profiles", { p_household_id: HH })).find((x) => x.clerk_id === clerk);
  if (!me) throw new Error(`the pair (${process.env.OP_PAIR_USER}) is not a member of ${HOUSE}`);
  const key = "activeHouseholdId:" + clerk;
  if ((await q.evaluate((k) => localStorage.getItem(k), key)) !== HH) {
    await q.evaluate((k, v) => localStorage.setItem(k, v), key, HH);
    await q.goto(`${BASE}?pair=${Date.now()}#/shop`, { waitUntil: "networkidle2" });
    await q.waitForFunction(() => window.Clerk && window.Clerk.loaded && window.Clerk.user, { timeout: 30000 });
    await sleep(2000);
  }
  return { pb, q, NAME: (me.full_name || "").trim().split(/\s+/)[0] || "Someone" };
}

(async () => {
  const b = await connect(); const p = await firstPage(b);
  await p.setViewport(PHONE);
  await p.evaluateOnNewDocument(() => {
    window.__opOff = false;
    Object.defineProperty(Navigator.prototype, "onLine", { configurable: true, get() { return !window.__opOff; } });
  });
  const A = restFor(p);
  await p.goto(`${BASE}?swu=${Date.now()}#/shop`, { waitUntil: "networkidle2" }); await sleep(2500);
  const HH = (await A.rest("GET", `households?select=id&name=eq.${encodeURIComponent(HOUSE)}&deleted_at=is.null`))[0]?.id;
  if (!HH) { log(`FAIL  no household "${HOUSE}"`); process.exit(1); }
  const names = Object.values(ITEMS);
  let cid = {};
  const cat = await A.rest("GET", `catalog_items?select=id,name&is_global=eq.true&deleted_at=is.null&name=in.(${names.map(encodeURIComponent).join(",")})`);
  cid = Object.fromEntries(cat.map((c) => [c.name, c.id]));
  if (names.some((n) => !cid[n])) { log(`FAIL  seed items missing: ${names.filter((n) => !cid[n]).join(", ")}`); process.exit(1); }
  const live = async (n, hh = HH) => (await A.rest("GET", `list_items?select=id,quantity,deleted_at,updated_at&household_id=eq.${hh}&catalog_item_id=eq.${cid[n]}`))[0] || null;
  const tidy = async () => {
    for (const n of names) await A.rpc("remove_list_item", { p_household_id: HH, p_catalog_item_id: cid[n] }).catch(() => {});
    const meals = await A.rest("GET", `meals?select=id,name&household_id=eq.${HH}&name=like.SWU*&deleted_at=is.null`).catch(() => []);
    for (const m of meals) await A.rest("PATCH", `meals?id=eq.${m.id}`, { deleted_at: new Date().toISOString() }).catch((e) => log(`NOTE  meal clean-up: ${e.message}`));
    const evs = await A.rest("GET", "households?select=id,name&name=like.SWU*&deleted_at=is.null").catch(() => []);
    for (const e of evs) { await A.rpc("delete_household", { p_household_id: e.id }).catch(() => {}); log(`NOTE  deleted a leftover event "${e.name}"`); }
  };
  let pb = null, q = null, NAME = "B", eventId = null;
  const writes = [];   // A's list_items writes (case 3)
  // A's list_items writes (case 3: none may REACH the server after the reconnect). A request made off grid is logged too,
  // then fails in the page (requestfailed): only an answered one (a response) counts as sent.
  const isWrite = (r) => !["GET", "OPTIONS", "HEAD"].includes(r.method()) && /\/rest\/v1\/list_items\b/.test(r.url());
  p.on("request", (r) => { if (isWrite(r)) writes.push({ at: Date.now(), m: r.method(), u: r.url(), r, status: null }); });
  p.on("response", (res) => { const w = writes.find((x) => x.r === res.request()); if (w) w.status = res.status(); });
  p.on("requestfailed", (r) => { const w = writes.find((x) => x.r === r); if (w) w.status = "failed: " + (r.failure()?.errorText || "?"); });
  // Off grid as a phone in airplane mode: navigator.onLine false with its offline / online events (the app's own signal),
  // and every request to the database failed at once. Not Chrome's offline emulation: under it the page could still read
  // navigator.onLine true, and a request made off grid was HELD and sent after the reconnect (2026-12-13: case 5's swipe
  // PATCH, made at 44.541, went out at 59.462, past the stale check), which no phone in airplane mode does.
  let OFF = false;
  await p.setRequestInterception(true);
  p.on("request", (r) => { if (r.isInterceptResolutionHandled && r.isInterceptResolutionHandled()) return; if (OFF && /supabase\.co\//.test(r.url())) r.abort("internetdisconnected").catch(() => {}); else r.continue().catch(() => {}); });
  const offline = async (on) => {
    OFF = on;
    await p.evaluate((on) => { window.__opOff = on; window.dispatchEvent(new Event(on ? "offline" : "online")); }, on);
    await sleep(1200);
  };
  const showW = (ws) => JSON.stringify(ws.map((w) => ({ m: w.m, id: (w.u.match(/id=eq\.([0-9a-f-]{8})/) || [])[1], status: w.status, at: new Date(w.at).toISOString().slice(11, 23) })));
  try {
    await tidy();
    let B;
    ({ pb, q, NAME } = await openPair(HH, A.rpc));
    B = restFor(q);
    log(`NOTE  A: the harness account on ${HOUSE}; B: ${process.env.OP_PAIR_USER} ("${NAME}")`);
    // set-up: A adds its own items (Carrots ×2), B adds Garlic, Pasta goes on at 1
    const addA = (n, d = 1) => A.rpc("adjust_list_item_quantity", { p_household_id: HH, p_catalog_item_id: cid[n], p_delta: d });
    const addB = (n, d = 1) => B.rpc("adjust_list_item_quantity", { p_household_id: HH, p_catalog_item_id: cid[n], p_delta: d });
    await addA(ITEMS.own, 2); await addB(ITEMS.theirs); await addA(ITEMS.offUndo); await addA(ITEMS.offSend); await addA(ITEMS.stale);
    await p.goto(`${BASE}?swu=${Date.now()}#/shop`, { waitUntil: "networkidle2" }); await sleep(3000);
    await q.goto(`${BASE}?pair=${Date.now()}#/shop`, { waitUntil: "networkidle2" }); await sleep(3000);
    const setA = await waitFor(async () => { const r = await rowNames(p); return [ITEMS.own, ITEMS.theirs, ITEMS.offUndo, ITEMS.offSend, ITEMS.stale].every((n) => r.includes(n)) ? r : null; }, 10000);
    check("set-up: the walk's five items are on A's List", !!setA, JSON.stringify(await rowNames(p)));

    // ── 1: online, your own item ──
    const r1 = await live(ITEMS.own);
    const contribsBefore = await A.rest("GET", `list_item_contributors?select=user_id,quantity_added&list_item_id=eq.${r1.id}&order=user_id`).catch((e) => `read refused: ${e.message}`);
    await swipe(p, ITEMS.own);
    const t1 = await waitFor(() => toast(p), 3000, 100);
    check(`1 the toast: "${ITEMS.own} off the list" with Undo`, t1 && t1.text === `${ITEMS.own} off the list` && t1.action === "Undo", JSON.stringify(t1));
    check("1 no dialog", !(await confirmDialog(p)));
    check("1 off A's List at once", !(await onList(p, ITEMS.own)));
    const gone1 = await waitFor(async () => !(await onList(q, ITEMS.own)), 10000);
    check("1 gone on B after a poll", !!gone1);
    const s1 = await live(ITEMS.own);
    check("1 removed on the server", !!s1 && !!s1.deleted_at, JSON.stringify(s1));
    check("1 Undo tapped", await tapUndo(p));
    const back1 = await waitFor(async () => { const s = await live(ITEMS.own); return s && !s.deleted_at ? s : null; }, 8000);
    check("1 Undo: the SAME row id back, live, at its quantity (2)", !!back1 && back1.id === r1.id && back1.quantity === 2, JSON.stringify(back1));
    const contribsAfter = await A.rest("GET", `list_item_contributors?select=user_id,quantity_added&list_item_id=eq.${r1.id}&order=user_id`).catch((e) => `read refused: ${e.message}`);
    check("1 Undo: its contributors intact (Added by)", JSON.stringify(contribsAfter) === JSON.stringify(contribsBefore) && Array.isArray(contribsAfter) && contribsAfter.length > 0, `${JSON.stringify(contribsBefore)} → ${JSON.stringify(contribsAfter)}`);
    check("1 Undo: back on A's List", !!(await waitFor(() => onList(p, ITEMS.own), 6000)));
    check("1 Undo: back on B's List", !!(await waitFor(() => onList(q, ITEMS.own), 10000)));

    // ── 2: online, B's item ──
    await swipe(p, ITEMS.theirs);
    const t2 = await waitFor(() => toast(p), 3000, 100);
    check(`2 no dialog for B's item`, !(await confirmDialog(p)));
    check(`2 the toast: "${ITEMS.theirs} off the list · added by ${NAME}", in .op-name`, t2 && t2.text === `${ITEMS.theirs} off the list · added by ${NAME}` && t2.action === "Undo" && t2.masked, JSON.stringify(t2));
    await sleep(6800);
    check("2 the toast expires (6 s)", !(await toast(p)));
    const s2 = await live(ITEMS.theirs);
    check("2 stays removed: the server", !!s2 && !!s2.deleted_at, JSON.stringify(s2));
    check("2 stays removed: A's List", !(await onList(p, ITEMS.theirs)));
    check("2 stays removed: B's List", !!(await waitFor(async () => !(await onList(q, ITEMS.theirs)), 10000)));

    // ── 3: off grid, swipe, Undo → nothing ever sent ──
    await offline(true);
    const w3 = writes.length;
    await swipe(p, ITEMS.offUndo);
    const t3 = await waitFor(() => toast(p), 3000, 100);
    check("3 off grid: off A's List, with the toast and Undo", !(await onList(p, ITEMS.offUndo)) && t3 && t3.action === "Undo", JSON.stringify(t3));
    check("3 Undo tapped", await tapUndo(p));
    check("3 Undo: back on A's List", !!(await waitFor(() => onList(p, ITEMS.offUndo), 4000)));
    await offline(false); await sleep(7800);
    const id3 = (await live(ITEMS.offUndo))?.id;
    const all3 = writes.slice(w3).filter((w) => id3 && w.u.includes(id3));
    log(`NOTE  3 A's writes for it: ${showW(all3)}`);
    const sent3 = all3.filter((w) => typeof w.status === "number");
    check("3 no list_items write for it ever reached the server (off grid, then reconnected)", sent3.length === 0, showW(sent3));
    const s3 = await live(ITEMS.offUndo);
    check("3 live on the server, untouched", !!s3 && !s3.deleted_at, JSON.stringify(s3));
    check("3 still on A's List", await onList(p, ITEMS.offUndo));

    // ── 4: off grid, swipe, no Undo, reconnect → removed ──
    await offline(true);
    const w4 = writes.length;
    log(`NOTE  4 off grid: navigator.onLine ${await p.evaluate(() => navigator.onLine)}`);
    await swipe(p, ITEMS.offSend);
    check("4 off grid: off A's List", !(await onList(p, ITEMS.offSend)));
    await sleep(6800);
    const q4 = await p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("op_list_removals:")).map((k) => localStorage.getItem(k)).join(""));
    check("4 queued on this phone (op_list_removals)", q4.length > 2 && q4 !== "{}", q4.slice(0, 160));
    check("4 still off A's List after the toast", !(await onList(p, ITEMS.offSend)));
    await offline(false);
    const s4 = await waitFor(async () => { const s = await live(ITEMS.offSend); return s && s.deleted_at ? s : null; }, 20000, 500);
    check("4 reconnected: removed on the server", !!s4, JSON.stringify(await live(ITEMS.offSend)));
    log(`NOTE  4 A's writes: ${showW(writes.slice(w4))}`);
    check("4 B sees it go", !!(await waitFor(async () => !(await onList(q, ITEMS.offSend)), 10000)));
    check("4 never back on A's List", !(await onList(p, ITEMS.offSend)));

    // ── 5: off grid, swipe; B changes the row; reconnect → not removed (stale) ──
    await offline(true);
    const w5 = writes.length;
    await swipe(p, ITEMS.stale);
    check("5 off grid: off A's List", !(await onList(p, ITEMS.stale)));
    await sleep(1500);
    await addB(ITEMS.stale, 2);   // B: 1 → 3, after A's swipe
    await sleep(6000);
    await offline(false);
    await sleep(12000);
    const s5 = await live(ITEMS.stale);
    log(`NOTE  5 A's writes: ${showW(writes.slice(w5))}`);
    check("5 reconnected: NOT removed (the row changed after the swipe), B's quantity 3", !!s5 && !s5.deleted_at && s5.quantity === 3, JSON.stringify(s5));
    const r5 = await waitFor(async () => { const t = await rowText(p, ITEMS.stale); return t && /×3/.test(t) ? t : null; }, 10000);
    check("5 A shows it again, at B's quantity (×3)", !!r5, JSON.stringify(await rowText(p, ITEMS.stale)));

    // ── 6: an Ask pick ──
    const kid = (await A.rest("GET", `asks?select=id,label&household_id=eq.${HH}&pick_target=eq.1&deleted_at=is.null&limit=1`))[0];
    const picked = async () => { const s = (await A.rest("GET", `list_items?select=id,deleted_at,picked_by_labels&household_id=eq.${HH}&catalog_item_id=eq.${cid[ITEMS.pick]}`))[0]; return s && kid && !s.deleted_at && (s.picked_by_labels || []).includes(kid.label) ? s : null; };
    const pickedRow = async () => { const t = await rowText(p, ITEMS.pick); return t && kid && t.includes(`Picked by ${kid.label}`) ? t : null; };
    if (!kid) check("6 a one-pick ask on the house", false, "none");
    else {
      await A.rpc("land_ask_picks", { p_household_id: HH, p_ask_id: kid.id, p_catalog_item_ids: [cid[ITEMS.pick]] });
      const on6 = await waitFor(() => onList(p, ITEMS.pick), 10000);
      check(`6 the pick (${kid.label}) is on A's List`, !!on6);
      await swipe(p, ITEMS.pick);
      const t6 = await waitFor(() => toast(p), 3000, 100);
      check("6 no dialog for an Ask pick", !(await confirmDialog(p)));
      check(`6 the toast: "${ITEMS.pick} off the list · picked by ${kid.label}", in .op-name`, t6 && t6.text === `${ITEMS.pick} off the list · picked by ${kid.label}` && t6.masked, JSON.stringify(t6));
      // 1b (A1): Undo puts "Picked by" back — an Undo is not a revive
      check("1b Undo tapped (an Ask pick)", await tapUndo(p));
      check(`1b Undo: live with "Picked by ${kid.label}" on the server (picked_by_labels)`, !!(await waitFor(picked, 8000, 300)), JSON.stringify((await A.rest("GET", `list_items?select=id,deleted_at,picked_by_labels&household_id=eq.${HH}&catalog_item_id=eq.${cid[ITEMS.pick]}`))[0]));
      check(`1b Undo: A's row says "Picked by ${kid.label}"`, !!(await waitFor(pickedRow, 8000, 300)), JSON.stringify(await rowText(p, ITEMS.pick)));
    }

    // ── 1c / 1e (A1): a meal-added row — swipe → Undo, then the details sheet's Remove → Undo: its meal line back ──
    const mealName = `SWU Pancakes ${Date.now().toString(36)}`;
    const meal = (await A.rest("POST", "meals", { household_id: HH, name: mealName, base_servings: 1 }))[0];
    await A.rest("POST", "meal_ingredients", { meal_id: meal.id, catalog_item_id: cid[ITEMS.meal], quantity_per_serving: 1 });
    await A.rpc("add_meal_to_list", { p_meal_id: meal.id, p_servings: 1 });
    await p.goto(`${BASE}?swu=${Date.now()}#/shop`, { waitUntil: "networkidle2" }); await sleep(3000);
    const linked = async () => {
      const s = (await A.rest("GET", `list_items?select=id,deleted_at&household_id=eq.${HH}&catalog_item_id=eq.${cid[ITEMS.meal]}`))[0];
      if (!s || s.deleted_at) return null;
      const l = await A.rest("GET", `list_item_meals?select=meal_id&list_item_id=eq.${s.id}&meal_id=eq.${meal.id}`);
      return l.length ? s : null;
    };
    const mealRow = async () => { const t = await rowText(p, ITEMS.meal); return t && t.includes(`For ${mealName}`) ? t : null; };
    check(`1c set-up: ${ITEMS.meal} on A's List "For ${mealName}"`, !!(await waitFor(mealRow, 10000, 300)) && !!(await linked()), JSON.stringify(await rowText(p, ITEMS.meal)));
    await swipe(p, ITEMS.meal);
    check("1c swiped off A's List, with Undo", !(await onList(p, ITEMS.meal)) && !!(await waitFor(() => toast(p), 3000, 100)));
    check("1c Undo tapped", await tapUndo(p));
    check("1c Undo: its meal link back on the server (list_item_meals)", !!(await waitFor(linked, 8000, 300)));
    check(`1c Undo: A's row says "For ${mealName}"`, !!(await waitFor(mealRow, 8000, 300)), JSON.stringify(await rowText(p, ITEMS.meal)));

    // ── 7: event rows (the Events build) ──
    const bundle = await p.evaluate(async () => { const s = [...document.scripts].find((x) => /main\.[a-f0-9]+\.js/.test(x.src)); return s ? (await (await fetch(s.src)).text()).includes("op-events:on") : false; });
    if (!bundle) log("NOTE  7 skipped: Events is off in this build");
    else {
      const d = (n) => { const x = new Date(Date.now() + n * 864e5); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`; };
      eventId = await A.rpc("create_event", { p_name: `SWU ${Date.now().toString(36)} Weekend`, p_starts_on: d(0), p_ends_on: d(1), p_host_household_id: HH });
      await A.rpc("adjust_list_item_quantity", { p_household_id: eventId, p_catalog_item_id: cid[ITEMS.event], p_delta: 1 });
      await A.rpc("adjust_list_item_quantity", { p_household_id: eventId, p_catalog_item_id: cid[ITEMS.own], p_delta: 1 });   // merged with home's Carrots
      await p.goto(`${BASE}?swu=${Date.now()}#/shop`, { waitUntil: "networkidle2" }); await sleep(3500);
      check("7 the lone event row is on A's List", !!(await waitFor(() => onList(p, ITEMS.event), 10000)));
      await swipe(p, ITEMS.event); await sleep(900);
      check("7 a swipe on the lone event row opens its details (no toast, no dialog)", (await detailsOpen(p)) && !(await confirmDialog(p)));
      await p.keyboard.press("Escape").catch(() => {}); await sleep(600);
      if (await detailsOpen(p)) { await p.evaluate(() => document.querySelector('[role="dialog"][aria-label="Item details"] [aria-label="Close"]')?.click()); await sleep(600); }
      await swipe(p, ITEMS.own); await sleep(900);
      check("7 a swipe on the merged row opens its details", await detailsOpen(p));
      await p.keyboard.press("Escape").catch(() => {}); await sleep(600);
      const s7 = await live(ITEMS.own);
      check("7 nothing removed by those swipes (home's row still live)", !!s7 && !s7.deleted_at, JSON.stringify(s7));

      // 1d / 1e (A1): the item details sheet's Remove → Undo (E23: the sheet is a merged / event row's; a swipe opens it
      // with Remove). The pick and the meal's item go on the event too, so each is a merged row.
      await A.rpc("adjust_list_item_quantity", { p_household_id: eventId, p_catalog_item_id: cid[ITEMS.pick], p_delta: 1 });
      await A.rpc("adjust_list_item_quantity", { p_household_id: eventId, p_catalog_item_id: cid[ITEMS.meal], p_delta: 1 });
      await p.goto(`${BASE}?swu=${Date.now()}#/shop`, { waitUntil: "networkidle2" }); await sleep(3500);
      const viaSheet = async (tag, name, serverBack, rowBack, what) => {
        await swipe(p, name); await sleep(600);
        check(`${tag} a swipe on the merged ${name} row opens the details with Remove`, !!(await waitFor(() => detailsOpen(p), 5000, 200)));
        check(`${tag} Remove in the details sheet`, await removeInDetails(p));
        check(`${tag} off A's List`, !!(await waitFor(async () => !(await onList(p, name)), 5000, 200)));
        check(`${tag} Undo tapped`, !!(await waitFor(() => tapUndo(p), 3000, 150)));
        check(`${tag} Undo: ${what} back on the server`, !!(await waitFor(serverBack, 8000, 300)));
        check(`${tag} Undo: A's row shows ${what}`, !!(await waitFor(rowBack, 8000, 300)), JSON.stringify(await rowText(p, name)));
        await sleep(6500);   // the toast gone before the next
      };
      if (kid) await viaSheet("1d", ITEMS.pick, picked, pickedRow, `"Picked by ${kid.label}"`);
      await viaSheet("1e", ITEMS.meal, linked, mealRow, `"For ${mealName}"`);
    }
  } catch (e) {
    check("the walk ran to the end", false, e.stack || e.message);
  } finally {
    if (OFF) await offline(false).catch(() => {});
    if (eventId) await A.rpc("delete_household", { p_household_id: eventId }).catch((e) => log(`NOTE  event clean-up: ${e.message}`));
    await tidy().catch((e) => log(`NOTE  tidy: ${e.message}`));
    const left = await A.rest("GET", `list_items?select=id&household_id=eq.${HH}&deleted_at=is.null&catalog_item_id=in.(${Object.values(ITEMS).map((n) => cid[n]).filter(Boolean).join(",")})`).catch(() => null);
    check("clean-up: none of the walk's items left on the list", Array.isArray(left) && left.length === 0, JSON.stringify(left));
    if (pb) pb.disconnect();
    b.disconnect();
    log(`${checks - fails}/${checks} ${fails ? "FAIL" : "ALL PASS"}`);
    process.exit(fails ? 1 : 0);
  }
})();
