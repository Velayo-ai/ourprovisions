// trip-records.js — TRIP RECORDS (SPEC_trip_records §1–3, migration 102; prompt 17adf35, 2026-12-23). Each finished list
// leaves one trip_records row, written by record_trip just before the Wrap up archives the cart. The record's total is
// compared with the List's own figure just before the Wrap up (All done's "About $…", the checked rows' subtotals).
// Phone view 390×844, signed in, prices shown; an Events build (the dev preview's flags); local or `remote`.
//   online   three home items (Carrots ×1 @ 2.49, Apples ×2 @ 4.99, Bananas unpriced), all checked, the store named on the
//            session: one record — 3 in the cart, 2 priced, the total 12.47 (All done shows no money line: B11 needs every item priced), the goal = the
//            house's own (120.50), by me, my session, the store's name; the cycle closed
//   offline  two items checked online, then offline: Wrap up queued (the trip leaves the screen); 15 s later the
//            signal comes back: one record whose wrapped_at is the TAP (within 3 s), not the reconnect
//   All      an event in 5 days with its own goal ($80) and two priced items, two home items; from All, everything
//            checked, Wrap up: two records sharing my session — the home's with the house goal, the event's with ITS
//            goal; their totals add up to All done's figure
//   expiry   one item checked (a session starts), the session aged past 8 hours, the List opened again: the app ends
//            it; no record, the cycle still open
// Tidy: the event deleted, the walk's items off the List, the goal and the prices setting as found. Records stay (no
// client can delete one, T3); each belongs to its own closed cycle.
// Run it after a reset, under the lock: OP_LOCAL_PORT=3010 OP_HOUSE="Harness B" node local/trip-records.js
const lib = require("../lib.js");
const { restFor } = require("./rest.js");
const REMOTE = process.argv[2] === "remote";
const BASE = REMOTE ? (process.env.OP_BASE_URL || lib.DEV_URL) : require("./use-local.js").LOCAL_URL;
const HOUSE = process.env.OP_HOUSE || "Harness B";
const { sleep, log, connect, firstPage } = lib;

let checks = 0, fails = 0;
const check = (name, ok, detail = "") => { checks++; if (!ok) fails++; log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`); };
const waitFor = async (fn, ms = 8000, step = 200) => { const t0 = Date.now(); let v; while (Date.now() - t0 < ms) { v = await fn(); if (v) return v; await sleep(step); } return v; };
const money = (s) => { const m = String(s || "").match(/\$\s*(\d+(?:\.\d+)?)/); return m ? Number(m[1]) : NaN; };
const cents = (n) => Math.round(Number(n) * 100);
const plus = (d) => { const t = new Date(); t.setDate(t.getDate() + d); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`; };

(async () => {
  const b = await connect(); const p = await firstPage(b);
  await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const shop = async () => { await p.goto(`${BASE}?tr=${Date.now()}#/shop`, { waitUntil: "networkidle2" }); await sleep(2500); };
  await shop();
  const { rest, rpc } = restFor(p);
  const hh = (await rest("GET", `households?select=id,budget_goal&name=eq.${encodeURIComponent(HOUSE)}&deleted_at=is.null`))[0];
  if (!hh) { log(`FAIL  no household "${HOUSE}"`); process.exit(1); }
  const HH = hh.id, GOAL0 = hh.budget_goal;
  const me = (await rpc("get_current_user_id", {}).catch(() => null)) || null;
  const names = ["Carrots", "Apples", "Bananas", "Eggs", "Bread", "Butter", "Milk", "Rice", "Paper towels", "Orange juice"];
  const rows = await rest("GET", `catalog_items?select=id,name&is_global=eq.true&deleted_at=is.null&name=in.(${names.map((n) => `"${n}"`).join(",")})`);
  const cid = {}; rows.forEach((r) => { cid[r.name] = cid[r.name] || r.id; });
  const missing = names.filter((n) => !cid[n]); if (missing.length) { log(`FAIL  no seed item ${missing.join(", ")}`); process.exit(1); }
  const prices0 = await p.evaluate(() => localStorage.getItem("op_showPrices"));
  let eventId = null;
  const used = new Set();
  const put = async (place, name, qty, price) => {
    used.add(`${place}:${name}`);
    await rpc("remove_list_item", { p_household_id: place, p_catalog_item_id: cid[name] }).catch(() => {});
    await rpc("adjust_list_item_quantity", { p_household_id: place, p_catalog_item_id: cid[name], p_delta: qty, p_price_per_unit: null });
    await rest("PATCH", `list_items?household_id=eq.${place}&catalog_item_id=eq.${cid[name]}`, { price_per_unit: price });
  };
  const records = (place) => rest("GET", `trip_records?select=id,cycle_id,session_id,wrapped_by,wrapped_at,store_name,cart_items,priced_items,cart_total,goal&household_id=eq.${place}&order=created_at.desc`);
  const mySession = async () => (await rest("GET", `shopping_sessions?select=id,started_at,ended_at,store_name_raw,cycle_id&household_id=eq.${HH}&user_id=eq.${me}&deleted_at=is.null&order=started_at.desc&limit=1`))[0] || null;
  const openCycle = async (place) => (await rest("GET", `provision_cycles?select=id,closed_at&household_id=eq.${place}&closed_at=is.null&deleted_at=is.null`))[0] || null;
  const dismiss = async () => { for (let i = 0; i < 2; i++) { const t = await lib.clickText(p, /^(Skip|Not now)\b/).catch(() => null); if (!t) break; await sleep(600); } };
  // Check every row in the aisle, one at a time (each collapses into the cart after its hold).
  const checkAll = async () => {
    for (let i = 0; i < 12; i++) {
      const left = await p.evaluate(() => { const c = document.querySelector('.list-item .shop-check[aria-checked="false"]'); if (!c) return 0; c.click(); return 1; });
      if (!left) break;
      await sleep(900); await dismiss();
    }
    return waitFor(() => p.$(".all-done"), 15000);
  };
  // All done's money line can land a beat after the card (the 12-23 dev run read it at once on the first trip: NaN);
  // wait for a figure, up to 5 s, and return NaN only if none ever shows.
  const allDoneFigure = async () => {
    const read = async () => money(await p.evaluate(() => document.querySelector(".all-done-money")?.textContent || ""));
    const got = await waitFor(async () => { const v = await read(); return Number.isFinite(v) ? { v } : null; }, 5000);
    return got ? got.v : NaN;
  };
  const tapWrap = async () => { const t = Date.now(); await p.evaluate(() => document.querySelector(".all-done-btn")?.click()); return t; };
  const settle = async () => { await sleep(2500); for (let i = 0; i < 3; i++) { await lib.clickText(p, /^(Skip|Not now|Done|Close)\b/).catch(() => null); await sleep(900); } };

  try {
    await p.evaluate(() => localStorage.setItem("op_showPrices", "true"));
    await rest("PATCH", `households?id=eq.${HH}`, { budget_goal: 120.5 });
    const before = (await records(HH)).length;

    // ── online ──
    await put(HH, "Carrots", 1, 2.49); await put(HH, "Apples", 2, 4.99); await put(HH, "Bananas", 1, null);
    await shop();
    await p.evaluate(() => document.querySelector('.op-list-filter button[data-filter="home"]')?.click()); await sleep(600);
    await p.evaluate(() => document.querySelector('.list-item .shop-check[aria-checked="false"]')?.click()); await sleep(1500); await dismiss();
    const s1 = await waitFor(async () => { const s = await mySession(); return s && !s.ended_at ? s : null; }, 6000);
    if (s1) await rest("PATCH", `shopping_sessions?id=eq.${s1.id}`, { store_name_raw: "Walk Market" });
    const cyc1 = await openCycle(HH);
    const done1 = await checkAll();
    // B11: All done's money line shows only when EVERY item is priced; Bananas is unpriced, so none shows here and
    // the record's total is the priced rows' sum (2.49 + 2 × 4.99 = 12.47). (The first dev run, 12-23, expected a figure.)
    const moneyLine1 = await p.evaluate(() => !!document.querySelector(".all-done-money"));
    check("online: All done shows, no money line (B11: Bananas unpriced)", !!done1 && !moneyLine1, JSON.stringify({ done: !!done1, moneyLine: moneyLine1 }));
    const tap1 = await tapWrap(); await settle();
    const r1 = await waitFor(async () => { const r = await records(HH); return r.length > before ? r : null; }, 10000);
    const rec1 = r1 && r1[0];
    check("online: one record, 3 in the cart, 2 priced, the total 12.47 (the priced rows)", !!rec1 && r1.length === before + 1 && rec1.cart_items === 3 && rec1.priced_items === 2 && cents(rec1.cart_total) === 1247, JSON.stringify(rec1));
    check("online: the goal is the house's own (120.50), by me, my session, the store's name", !!rec1 && cents(rec1.goal) === 12050 && rec1.wrapped_by === me && !!s1 && rec1.session_id === s1.id && rec1.store_name === "Walk Market", JSON.stringify({ goal: rec1?.goal, by: rec1?.wrapped_by === me, sess: rec1?.session_id === s1?.id, store: rec1?.store_name }));
    const c1 = cyc1 && (await rest("GET", `provision_cycles?select=closed_at&id=eq.${cyc1.id}`))[0];
    check("online: the record's cycle is the one the Wrap up closed, at the tap (±3 s)", !!rec1 && !!cyc1 && rec1.cycle_id === cyc1.id && !!c1?.closed_at && Math.abs(Date.parse(rec1.wrapped_at) - tap1) < 3000, JSON.stringify({ cycle: rec1?.cycle_id === cyc1?.id, closed: c1?.closed_at, dt: rec1 && Date.parse(rec1.wrapped_at) - tap1 }));

    // ── offline, then the signal back ──
    await put(HH, "Eggs", 1, 3.29); await put(HH, "Bread", 1, 2.5);
    await shop();
    await p.evaluate(() => document.querySelector('.op-list-filter button[data-filter="home"]')?.click()); await sleep(600);
    const done2 = await checkAll(); await sleep(1500);
    const fig2 = await allDoneFigure();
    const cyc2 = await openCycle(HH);
    const before2 = (await records(HH)).length;
    await p.setOfflineMode(true); await sleep(800);
    const tap2 = await tapWrap(); await sleep(1500);
    const gone = await p.evaluate(() => !document.querySelector(".all-done") || !document.querySelector(".all-done-btn"));
    check("offline: All done 5.79, the Wrap up taken offline (the finished trip leaves the screen)", !!done2 && cents(fig2) === 579 && gone, JSON.stringify({ fig2, gone }));
    const none = (await records(HH)).length === before2;
    await sleep(15000);
    const back = Date.now(); await p.setOfflineMode(false);
    const r2 = await waitFor(async () => { const r = await records(HH); return r.length > before2 ? r : null; }, 30000, 1000);
    const rec2 = r2 && r2[0];
    check("offline: nothing recorded while offline; one record once the signal is back", none && !!rec2 && r2.length === before2 + 1 && rec2.cycle_id === cyc2?.id, JSON.stringify({ none, rec: !!rec2 }));
    check("offline: wrapped_at is the TAP (±3 s), not the reconnect 15 s later; 2 / 2 / 5.79", !!rec2 && Math.abs(Date.parse(rec2.wrapped_at) - tap2) < 3000 && back - Date.parse(rec2.wrapped_at) > 12000 && rec2.cart_items === 2 && rec2.priced_items === 2 && cents(rec2.cart_total) === cents(fig2),
      JSON.stringify({ dTap: rec2 && Date.parse(rec2.wrapped_at) - tap2, dBack: rec2 && back - Date.parse(rec2.wrapped_at), rec: rec2 && [rec2.cart_items, rec2.priced_items, rec2.cart_total] }));

    // ── All, with an event shopped ──
    eventId = await rpc("create_event", { p_name: "Walk dinner", p_starts_on: plus(5), p_ends_on: plus(5), p_host_household_id: HH });
    await rest("PATCH", `households?id=eq.${eventId}`, { budget_goal: 80 }).catch((e) => log(`NOTE  event goal: ${e.message}`));
    const evGoal = (await rest("GET", `households?select=budget_goal&id=eq.${eventId}`))[0]?.budget_goal;
    await put(eventId, "Paper towels", 1, 6.99); await put(eventId, "Orange juice", 2, 3.49);
    await put(HH, "Butter", 1, 4.29); await put(HH, "Milk", 1, 3.19);
    await shop();
    await p.evaluate(() => document.querySelector('.op-list-filter button[data-filter="all"]')?.click()); await sleep(1500);
    const shown = await p.evaluate(() => document.querySelectorAll(".list-item").length);
    const done3 = await checkAll(); await sleep(1500);
    const fig3 = await allDoneFigure();
    const evBefore = (await records(eventId)).length, homeBefore = (await records(HH)).length;
    await tapWrap(); await settle();
    const ev = await waitFor(async () => { const r = await records(eventId); return r.length > evBefore ? r[0] : null; }, 15000, 800);
    const home3 = (await records(HH))[0];
    check(`All: four rows shown, All done ${fig3} (4.29 + 3.19 + 6.99 + 2 × 3.49 = 21.45)`, shown >= 4 && !!done3 && cents(fig3) === 2145, JSON.stringify({ shown, fig3 }));
    check("All: a record for the home and one for the event, sharing my session", !!ev && (await records(HH)).length === homeBefore + 1 && !!home3 && !!home3.session_id && ev.session_id === home3.session_id,
      JSON.stringify({ ev: !!ev, home: (await records(HH)).length - homeBefore, same: ev?.session_id === home3?.session_id }));
    check(`All: the event's goal is ITS own (${evGoal}), the home's the house's (120.50)`, !!ev && evGoal != null && cents(ev.goal) === cents(evGoal) && cents(home3?.goal) === 12050, JSON.stringify({ ev: ev?.goal, home: home3?.goal }));
    check("All: home 2 / 2 / 7.48, event 2 / 2 / 13.97; together = All done's figure", !!ev && home3.cart_items === 2 && cents(home3.cart_total) === 748 && ev.cart_items === 2 && cents(ev.cart_total) === 1397 && cents(home3.cart_total) + cents(ev.cart_total) === cents(fig3),
      JSON.stringify({ home: home3 && [home3.cart_items, home3.cart_total], ev: ev && [ev.cart_items, ev.cart_total] }));

    // ── a session left to expire: no record ──
    await put(HH, "Rice", 1, 1.99); await put(HH, "Bread", 1, 2.5);
    await shop();
    await p.evaluate(() => document.querySelector('.op-list-filter button[data-filter="home"]')?.click()); await sleep(600);
    await p.evaluate(() => document.querySelector('.list-item .shop-check[aria-checked="false"]')?.click()); await sleep(4500); await dismiss();
    const s4 = await waitFor(async () => { const s = await mySession(); return s && !s.ended_at ? s : null; }, 6000);
    const cyc4 = await openCycle(HH); const before4 = (await records(HH)).length;
    if (s4) await rest("PATCH", `shopping_sessions?id=eq.${s4.id}`, { started_at: new Date(Date.now() - 9 * 3600 * 1000).toISOString() });
    await shop(); await sleep(3000);
    const s4b = s4 && (await rest("GET", `shopping_sessions?select=ended_at&id=eq.${s4.id}`))[0];
    const c4 = cyc4 && (await rest("GET", `provision_cycles?select=closed_at&id=eq.${cyc4.id}`))[0];
    check("expiry: the aged session is ended by the app, no record written, the cycle still open", !!s4 && !!s4b?.ended_at && (await records(HH)).length === before4 && !!c4 && !c4.closed_at,
      JSON.stringify({ session: !!s4, ended: s4b?.ended_at || null, records: (await records(HH)).length - before4, cycleOpen: !!c4 && !c4.closed_at }));
  } catch (e) {
    check("the walk ran to the end", false, e.message);
  } finally {
    await p.setOfflineMode(false).catch(() => {});
    if (eventId) await rpc("delete_household", { p_household_id: eventId }).catch((e) => log(`NOTE  event delete: ${e.message}`));
    for (const k of used) { const [place, name] = k.split(":"); if (place === eventId) continue; await rpc("remove_list_item", { p_household_id: place, p_catalog_item_id: cid[name] }).catch(() => {}); }
    await rest("PATCH", `households?id=eq.${HH}`, { budget_goal: GOAL0 }).catch(() => {});
    await p.evaluate((v) => { if (v === null) localStorage.removeItem("op_showPrices"); else localStorage.setItem("op_showPrices", v); }, prices0).catch(() => {});
    log(`${checks - fails}/${checks} ${fails ? "FAIL" : "ALL PASS"}`);
    b.disconnect();
    process.exit(fails ? 1 : 0);
  }
})().catch((e) => { console.error(e); process.exit(1); });
