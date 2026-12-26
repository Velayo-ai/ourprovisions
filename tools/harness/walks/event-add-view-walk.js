// event-add-view-walk.js — the event pills are filters only (E24, Dan 2026-12-26): Add always saves to the home's list, so
// adding from an event's pill goes to All when the sheet closes, with the new item on screen and glowing; nothing added, the
// pill stays; from All or Home nothing changes. Phone view, one house, 14 items on the home's list so "on screen" means it.
//   1  event pill, open Add, close: still the event      2  event pill, add Greek yogurt, close: All, Greek yogurt on screen, saved to the home only
//   3  Done before a slow add has answered: the same      4  no signal: the add is refused, still the event; open and close, the same
//   5  the "Add items" link on an event's empty list: nothing added stays, an add goes to All
//   6  from Home, and from All: the filter doesn't move
// Creates and deletes its own event; clears the house's list.
//   OP_HOUSE="Harness B" OP_USER=B node -r ./local/use-local.js walks/event-add-view-walk.js
const lib = require("../lib");
const houses = require("../houses");
const { restFor } = require("../local/rest");
const { log, sleep, connect, firstPage, applyView } = lib;
const BASE = lib.DEV_URL;
const day = (n) => { const t = new Date(); t.setHours(12, 0, 0, 0); t.setDate(t.getDate() + n); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`; };
let pass = 0, total = 0;
const check = (name, ok, detail = "") => { total++; if (ok) pass++; log(`${ok ? "PASS" : "FAIL"}  ${name}${!ok && detail ? "  — " + String(detail).slice(0, 400) : ""}`); };
const waitFor = async (fn, ms = 10000, step = 100) => { const t0 = Date.now(); let v; while (Date.now() - t0 < ms) { v = await fn(); if (v) return v; await sleep(step); } return v; };

(async () => {
  const h = houses.current();
  if (!h || !h.id) throw new Error(`OP_HOUSE must name a pool house (got ${process.env.OP_HOUSE})`);
  const HH = h.id, NAME = `EAV ${Date.now().toString(36)}`;
  const b = await connect(); const p = await firstPage(b); await applyView(p);
  const go = async () => { await p.goto(`${BASE}?eav=${Date.now()}#/shop`, { waitUntil: "networkidle2" }); await p.waitForFunction(() => window.Clerk && window.Clerk.user, { timeout: 30000 }); await p.waitForSelector('button[aria-label="Manage place"]', { visible: true, timeout: 30000 }); await sleep(1500); };
  await go();
  if ((await p.evaluate(() => document.querySelector(".app-root")?.getAttribute("data-op-events"))) !== "op-events:on") throw new Error("not an events build");
  const { rest, rpc } = restFor(p);
  const seeds = (await rest("GET", "catalog_items?select=id,name&is_global=eq.true&deleted_at=is.null&order=name&limit=400"));
  const WANT = ["Greek yogurt", "Tomatoes", "Rice"];
  const more = (await rest("GET", `catalog_items?select=id,name&is_global=eq.true&deleted_at=is.null&name=in.(${WANT.map((n) => `"${n}"`).join(",")})`));
  const wid = Object.fromEntries(more.map((x) => [x.name, x.id]));
  if (WANT.some((n) => !wid[n])) throw new Error(`no ${WANT.filter((n) => !wid[n])} in the catalog`);
  const fill = seeds.filter((x) => !WANT.includes(x.name)).slice(0, 14);
  const put = (cid, place) => rpc("adjust_list_item_quantity", { p_household_id: place, p_catalog_item_id: cid, p_delta: 1, p_price_per_unit: null });
  const remove = (cid, place) => rpc("remove_list_item", { p_household_id: place, p_catalog_item_id: cid });
  const live = async (n, place) => (await rest("GET", `list_items?select=quantity&household_id=eq.${place}&catalog_item_id=eq.${wid[n]}&quantity=gt.0&deleted_at=is.null`)).length;
  const picked = () => p.evaluate(() => { const x = document.querySelector('.op-list-filter button[aria-pressed="true"]'); return x ? x.dataset.filter : null; });
  const pick = async (which) => { await waitFor(() => p.evaluate((w) => { const x = document.querySelector(`.op-list-filter button[data-filter="${w}"]`); if (x) x.click(); return !!x; }, which), 40000); await sleep(500); };
  const open = async () => { await p.evaluate(() => (document.querySelector(".list-header .hdr-action") || document.querySelector(".list-guide-row.teal, .list-set-add")).click()); await lib.waitSel(p, ".item-picker.open", { visible: true }); await sleep(500); };
  const close = async () => { await p.evaluate(() => document.querySelector(".item-picker .item-search-done").click()); };
  const tapAdd = async (n) => {
    await p.type('.item-picker.open input[name="list-pick-search"]', n, { delay: 10 }); await sleep(700);
    return p.evaluate((x) => { const row = [...document.querySelectorAll(".item-picker.open .pick-row")].find((r) => (r.querySelector(".pick-name")?.innerText || "").replace(/^★\s*/, "").replace(/, on the list$/, "").trim() === x); (row?.querySelector(".pick-hit") || row)?.click(); return !!row; }, n);
  };
  // the row's place on screen, clear of the header and the bar at the bottom; and whether it glowed since the last close
  const seen = (n) => p.evaluate((x) => { const r = [...document.querySelectorAll(".list-item")].find((y) => (y.querySelector(".li-name")?.childNodes[0]?.textContent || "").trim() === x); if (!r) return null; const a = r.getBoundingClientRect(); const top = document.elementFromPoint(a.left + a.width / 2, a.top + a.height / 2); return { ok: a.top >= 0 && a.bottom <= window.innerHeight && !!top && r.contains(top), top: Math.round(a.top), bottom: Math.round(a.bottom), h: window.innerHeight }; }, n);
  const glowed = (n) => waitFor(() => p.evaluate((x) => [...document.querySelectorAll(".list-item.op-arrive")].some((y) => (y.querySelector(".li-name")?.textContent || "").trim().startsWith(x)), n), 4000, 40);
  let ev = null;
  try {
    const made = await rpc("create_event", { p_name: NAME, p_starts_on: day(1), p_ends_on: day(1), p_host_household_id: HH });
    ev = typeof made === "string" ? made : made?.household_id || (await rest("GET", `households?select=id&name=eq.${encodeURIComponent(NAME)}&deleted_at=is.null`))[0].id;
    await Promise.all(fill.map((x) => put(x.id, HH)));
    await put(wid.Rice, ev); await go();

    await pick("event"); await open(); await close(); await sleep(900);
    check("1: event pill, opened and closed with nothing added: still on the event", (await picked()) === "event", await picked());

    await open(); let hit = await tapAdd("Greek yogurt"); await waitFor(async () => (await live("Greek yogurt", HH)) > 0); await sleep(300); await close();
    let g = await glowed("Greek yogurt"); await sleep(700); let s = await seen("Greek yogurt");
    check("2: event pill, Greek yogurt added, closed: the list is on All", hit && (await picked()) === "all", await picked());
    check("2: Greek yogurt is on screen, and it glowed", !!s?.ok && !!g, JSON.stringify({ s, g }));
    check("2: saved to the home's list, not the event's", (await live("Greek yogurt", HH)) === 1 && (await live("Greek yogurt", ev)) === 0);

    // 3 — the add's answer is held until after Done
    await pick("event"); await open();
    const held = []; let holding = true;
    await p.setRequestInterception(true);
    const onReq = (r) => { if (holding && r.method() === "POST" && /rpc\/adjust_list_item_quantity/.test(r.url())) held.push(r); else r.continue().catch(() => {}); };
    p.on("request", onReq);
    hit = await tapAdd("Tomatoes"); await waitFor(() => held.length > 0, 5000); await close(); await sleep(400);
    check("3: Done before a slow add has answered: All", hit && held.length === 1 && (await picked()) === "all", JSON.stringify({ held: held.length, on: await picked() }));
    holding = false; for (const r of held) await r.continue().catch(() => {});
    g = await glowed("Tomatoes"); p.off("request", onReq); await p.setRequestInterception(false); await sleep(700); s = await seen("Tomatoes");
    check("3: its row is on screen and glowed once it was in", !!s?.ok && !!g && (await live("Tomatoes", HH)) === 1, JSON.stringify({ s, g }));

    // 4 — no signal
    await pick("event"); await p.setOfflineMode(true); await sleep(800);
    await open(); await close(); await sleep(900);
    check("4: no signal, opened and closed: still on the event", (await picked()) === "event", await picked());
    await remove(wid.Tomatoes, HH).catch(() => {});
    await open(); hit = await tapAdd("Rice");
    const told = await waitFor(() => p.evaluate(() => /Adding items needs signal for now/.test(document.body.innerText)), 8000);
    await close(); await sleep(900);
    check("4: no signal, an add is refused and says so; nothing added: still on the event", hit && !!told && (await picked()) === "event", JSON.stringify({ hit, told, on: await picked() }));
    await p.setOfflineMode(false); await go();
    check("4: nothing reached the home's list", (await live("Rice", HH)) === 0);

    // 5 — the event's empty list
    await pick("event"); await remove(wid.Rice, ev);
    const link = await waitFor(() => p.evaluate(() => !!document.querySelector(".list-guide-row.teal, .list-set-add")), 25000);
    check("5: the event's list is empty, with its Add items link, the pill still picked", !!link && (await picked()) === "event", JSON.stringify({ link, on: await picked() }));
    await open(); await close(); await sleep(900);
    check("5: opened from it and closed: still on the event", (await picked()) === "event", await picked());
    await open(); hit = await tapAdd("Rice"); await waitFor(async () => (await live("Rice", HH)) > 0); await sleep(300); await close();
    g = await glowed("Rice"); await sleep(700); s = await seen("Rice");
    check("5: Rice added from it: on screen with the home's items, glowing, saved to the home only", hit && ["all", null].includes(await picked()) && !!s?.ok && !!g && (await live("Rice", HH)) === 1 && (await live("Rice", ev)) === 0, JSON.stringify({ on: await picked(), s, g }));

    // 6 — Home and All
    await put(wid.Tomatoes, ev); await go(); await remove(wid.Rice, HH); await remove(wid["Greek yogurt"], HH);
    for (const [f, n] of [["home", "Greek yogurt"], ["all", "Rice"]]) {
      await pick(f); await open(); hit = await tapAdd(n); await waitFor(async () => (await live(n, HH)) > 0); await sleep(300); await close(); await sleep(900);
      check(`6: from ${f === "home" ? "Home" : "All"}, ${n} added: the filter doesn't move`, hit && (await picked()) === f, await picked());
    }
  } finally {
    await p.setOfflineMode(false).catch(() => {}); await p.setRequestInterception(false).catch(() => {});
    if (ev) {
      await rpc("delete_household", { p_household_id: ev }).catch((e) => log(`delete: ${e.message}`));
      check("tidy: the event is deleted", (await rest("GET", `households?select=id&id=eq.${ev}&deleted_at=is.null`).catch(() => ["?"])).length === 0);
    }
    await Promise.all([...fill.map((x) => x.id), ...Object.values(wid)].map((c) => remove(c, HH).catch(() => {})));
    await p.goto("about:blank").catch(() => {}); b.disconnect();
  }
  log(`${pass}/${total} ${pass === total ? "ALL PASS" : "FAIL"}`);
  process.exit(pass === total ? 0 : 1);
})().catch((e) => { log(`FAIL  event-add-view: ${e.message.split("\n")[0]}`); log(`${pass}/${total + 1} FAIL`); process.exit(1); });
