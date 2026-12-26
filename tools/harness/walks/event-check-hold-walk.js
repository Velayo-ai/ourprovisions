// event-check-hold-walk.js — a check-off is never shown undone by a list read that began before it landed (2026-12-26: "Butter", an
// event's row, showed unchecked for a moment after the signal came back). Each round holds back a real list read that already
// has the OLD statuses (its contributors request is kept waiting), lets the check land, then lets the read finish; an event
// row and a home row are tapped side by side and watched every 15 ms.
//   1  a normal signal           2  checked with no signal, sent when it is back
//   3  someone else's uncheck right after mine: shown by the first read that began after my check landed
//   4  a refused check goes back at once, with an old read still out; 5  and a refused one that had waited for signal
//   7  on then quickly off, both still being sent
//   6  checked with signal, unchecked right after losing it: the uncheck still reaches the server
// Creates and deletes its own event; clears the house's list. Phone view, one house, the other person is a REST call.
//   OP_HOUSE="Harness B" OP_USER=B node -r ./local/use-local.js walks/event-check-hold-walk.js
const lib = require("../lib");
const houses = require("../houses");
const { restFor } = require("../local/rest");
const { log, sleep, connect, firstPage, applyView } = lib;
const BASE = lib.DEV_URL;
const day = (n) => { const t = new Date(); t.setHours(12, 0, 0, 0); t.setDate(t.getDate() + n); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`; };
let pass = 0, total = 0;
const check = (name, ok, detail = "") => { total++; if (ok) pass++; log(`${ok ? "PASS" : "FAIL"}  ${name}${!ok && detail ? "  — " + String(detail).slice(0, 500) : ""}`); };
const waitFor = async (fn, ms = 10000, step = 50) => { const t0 = Date.now(); let v; while (Date.now() - t0 < ms) { v = await fn(); if (v) return v; await sleep(step); } return v; };

(async () => {
  const h = houses.current();
  if (!h || !h.id) throw new Error(`OP_HOUSE must name a pool house (got ${process.env.OP_HOUSE})`);
  const HH = h.id, NAME = `ECH ${Date.now().toString(36)}`;
  const b = await connect(); const p = await firstPage(b); await applyView(p);
  const go = async () => { await p.goto(`${BASE}?ech=${Date.now()}#/shop`, { waitUntil: "networkidle2" }); await p.waitForFunction(() => window.Clerk && window.Clerk.user, { timeout: 30000 }); await p.waitForSelector('button[aria-label="Manage place"]', { visible: true, timeout: 30000 }); await sleep(1500); };
  await go();
  if ((await p.evaluate(() => document.querySelector(".app-root")?.getAttribute("data-op-events"))) !== "op-events:on") throw new Error("not an events build");
  const { rest, rpc } = restFor(p);
  const EV = "Butter", HOME = "Broccoli", KEEP = "Rice";   // KEEP stays unchecked on the home's list, so the list never empties
  const cid = Object.fromEntries((await rest("GET", `catalog_items?select=id,name&is_global=eq.true&deleted_at=is.null&name=in.("${EV}","${HOME}","${KEEP}")`)).map((r) => [r.name, r.id]));
  const put = (n, place) => rpc("adjust_list_item_quantity", { p_household_id: place, p_catalog_item_id: cid[n], p_delta: 1, p_price_per_unit: null });
  const remove = (n, place) => rpc("remove_list_item", { p_household_id: place, p_catalog_item_id: cid[n] });
  const row = async (n, place) => (await rest("GET", `list_items?select=id,status&household_id=eq.${place}&catalog_item_id=eq.${cid[n]}&deleted_at=is.null`))[0];
  const tap = (n) => p.evaluate((x) => { const r = [...document.querySelectorAll(".list-item")].find((y) => (y.querySelector(".li-name")?.childNodes[0]?.textContent || "").trim() === x); const c = r && r.querySelector("button.shop-check"); if (c) c.click(); return !!c; }, n);
  // the box as it is now, and every change of it since watch() (ms since then). In cart is kept open: a checked row moves there.
  const now = (n) => p.evaluate((x) => window.__ech.read(x), n);
  const watch = () => p.evaluate((names) => {
    if (window.__ech) clearInterval(window.__ech.t);
    const read = (x) => { const r = [...document.querySelectorAll(".list-item")].find((y) => (y.querySelector(".li-name")?.childNodes[0]?.textContent || "").trim() === x); const c = r && r.querySelector("button.shop-check"); return c ? c.getAttribute("aria-checked") === "true" : null; };
    const t0 = performance.now(), log = Object.fromEntries(names.map((n) => [n, []]));
    const look = () => { const tr = document.querySelector(".tray-head"); if (tr && tr.getAttribute("aria-expanded") !== "true") tr.click(); names.forEach((n) => { const v = read(n), l = log[n]; if (v !== null && (!l.length || l[l.length - 1][1] !== v)) l.push([Math.round(performance.now() - t0), v]); }); };
    look(); window.__ech = { t: setInterval(look, 15), log, read };
  }, [EV, HOME]);
  const seen = () => p.evaluate(() => window.__ech.log);
  // times it went from checked to unchecked
  const backs = (l) => l.filter(([, v], i) => i > 0 && !v && l[i - 1][1]).length;

  // The network: `reads` = list reads sent; holdRead keeps the NEXT read's contributors request (its list answer is in by then);
  // holdSend keeps the checks' writes; refuse answers them 403.
  const net = { reads: 0, holdRead: false, read: null, holdSend: false, sends: [], landed: 0, readsAtLanding: 0, refuse: false };
  const isRead = (r) => r.method() === "POST" && /rpc\/get_list_items_for_household/.test(r.url());
  const isContrib = (r) => r.method() === "GET" && /\/list_item_contributors\?/.test(r.url());
  const isSend = (r) => r.method() === "PATCH" && /\/list_items\?/.test(r.url());
  const letSend = (r) => (net.refuse ? r.respond({ status: 403, contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" }, body: JSON.stringify({ code: "42501", message: "refused by the walk" }) }) : r.continue()).catch(() => {});
  p.on("request", (r) => {
    if (isRead(r)) net.reads++;
    if (isContrib(r) && net.holdRead && !net.read) { net.read = r; return; }
    if (isSend(r)) { if (net.holdSend) { net.sends.push(r); return; } letSend(r); return; }
    r.continue().catch(() => {});
  });
  p.on("response", (r) => { if (isSend(r.request())) { net.landed++; net.readsAtLanding = net.reads; } });
  await p.setRequestInterception(true);
  const holdOldRead = async () => { net.read = null; net.holdRead = true; net.landed = 0; };
  const releaseRead = async () => { net.holdRead = false; const r = net.read; net.read = null; if (r) await r.continue().catch(() => {}); };
  let ev = null, E = null, H = null;
  const fresh = async () => {   // both unchecked, seen by the app
    await rest("PATCH", `list_items?id=in.(${E.id},${H.id})`, { status: "pending", status_changed_at: new Date().toISOString() });
    await go(); await waitFor(() => p.evaluate((x) => [...document.querySelectorAll(".list-item .li-name")].some((y) => y.textContent.startsWith(x)), EV), 15000);
    await watch(); await waitFor(async () => (await now(EV)) === false && (await now(HOME)) === false, 8000);
    await p.evaluate(() => { const b = [...document.querySelectorAll("button")].find((x) => x.offsetParent && /^(Skip|Not now)\b/.test(x.textContent.trim())); if (b) b.click(); });
  };
  try {
    const made = await rpc("create_event", { p_name: NAME, p_starts_on: day(1), p_ends_on: day(1), p_host_household_id: HH });
    ev = typeof made === "string" ? made : made?.household_id || (await rest("GET", `households?select=id&name=eq.${encodeURIComponent(NAME)}&deleted_at=is.null`))[0].id;
    await put(EV, ev); await put(HOME, HH); await put(KEEP, HH);
    E = await row(EV, ev); H = await row(HOME, HH);

    // 1 — a normal signal
    await fresh(); await holdOldRead();
    let old = await waitFor(() => net.read, 25000);
    await watch(); let hit = (await tap(EV)) && (await tap(HOME));
    await waitFor(() => net.landed >= 2, 10000); await sleep(400);
    let srv = [(await row(EV, ev)).status, (await row(HOME, HH)).status];
    await releaseRead(); await sleep(1500);
    let l = await seen();
    check("1: (the case: an old read held, both checks landed, then the read let through)", !!old && hit && srv.every((x) => x === "bought"), JSON.stringify({ old: !!old, hit, srv }));
    check("1: normal signal, the event's row: never shown unchecked again", backs(l[EV]) === 0 && (await now(EV)) === true, JSON.stringify(l[EV]));
    check("1: normal signal, the home's row: the same", backs(l[HOME]) === 0 && (await now(HOME)) === true, JSON.stringify(l[HOME]));

    // 2 — after no signal
    await fresh(); await p.setOfflineMode(true); await sleep(800);
    await watch(); hit = (await tap(EV)) && (await tap(HOME)); await sleep(1000);
    net.holdSend = true; net.sends = []; await holdOldRead(); await p.setOfflineMode(false);
    old = await waitFor(() => net.read && net.sends.length >= 1, 40000);
    net.holdSend = false; for (const r of net.sends.splice(0)) letSend(r);
    await waitFor(async () => (await row(EV, ev)).status === "bought" && (await row(HOME, HH)).status === "bought", 15000, 300); await sleep(600);
    srv = [(await row(EV, ev)).status, (await row(HOME, HH)).status];
    await releaseRead(); await sleep(1500);
    l = await seen();
    check("2: (the case: checked with no signal, sent when it was back, an old read out meanwhile)", !!old && hit && srv.every((x) => x === "bought"), JSON.stringify({ old: !!old, hit, srv }));
    check("2: after no signal, the event's row: never shown unchecked again", backs(l[EV]) === 0 && (await now(EV)) === true, JSON.stringify(l[EV]));
    check("2: after no signal, the home's row: the same", backs(l[HOME]) === 0 && (await now(HOME)) === true, JSON.stringify(l[HOME]));

    // 3 — someone else unchecks it right after
    await fresh(); await holdOldRead(); await waitFor(() => net.read, 25000);
    await watch(); await tap(EV); await waitFor(() => net.landed >= 1, 10000); await sleep(100);
    const at = net.readsAtLanding;
    await rest("PATCH", `list_items?id=eq.${E.id}`, { status: "pending", status_changed_at: new Date().toISOString() });
    await releaseRead();
    let shownAt = null;
    await waitFor(async () => { if ((await now(EV)) === false && (await row(EV, ev)).status === "pending" && net.reads > at) { shownAt = net.reads; return true; } return false; }, 30000);
    check("3: someone else's uncheck shows with the first read that began after my check landed", shownAt === at + 1, JSON.stringify({ readsAtLanding: at, shownAt, log: (await seen())[EV] }));
    await sleep(2500); check("3: and it stays unchecked", (await now(EV)) === false);

    // 4 — refused, with an old read out
    await fresh(); await holdOldRead(); await waitFor(() => net.read, 25000);
    net.refuse = true; await watch(); await tap(EV); await waitFor(() => net.landed >= 1, 10000);
    const back = await waitFor(async () => (await now(EV)) === false, 1000, 20);
    check("4: a refused check goes back at once, not waiting for a read", !!back, JSON.stringify((await seen())[EV]));
    await releaseRead(); await sleep(1200); net.refuse = false;
    l = await seen(); check("4: and stays back", l[EV].length === 3 && (await now(EV)) === false, JSON.stringify(l[EV]));

    // 5 — refused after waiting for signal
    await fresh(); await p.setOfflineMode(true); await sleep(800); await watch(); await tap(EV); await sleep(800);
    net.refuse = true; net.landed = 0; await p.setOfflineMode(false);
    await waitFor(() => net.landed >= 1, 40000); const t0 = Date.now(), r0 = net.reads;
    const gone = await waitFor(async () => (await now(EV)) === false, 25000, 20);
    check("5: a check refused after waiting for signal goes back by the next read", !!gone && net.reads <= r0 + 1, JSON.stringify({ ms: Date.now() - t0, reads: net.reads - r0 }));
    log(`NOTE  5: back ${Date.now() - t0} ms after the refusal, ${net.reads - r0} reads later`);
    net.refuse = false;

    // 7 — on, then quickly off, both still being sent: the first one's answer, then a read, don't bring the ✓ back
    await fresh(); net.holdSend = true; net.sends = []; net.landed = 0; await watch();
    await tap(EV); await waitFor(() => net.sends.length >= 1, 5000); await tap(EV); await waitFor(() => net.sends.length >= 2, 5000);
    const two = net.sends.splice(0); await letSend(two[0]); await waitFor(() => net.landed >= 1, 8000);
    const r7 = net.reads; await waitFor(() => net.reads >= r7 + 2, 30000);   // a whole read began and ended since
    if (two[1]) await letSend(two[1]); net.holdSend = false; for (const r of net.sends.splice(0)) letSend(r);
    await waitFor(() => net.landed >= 2, 8000); const r8 = net.reads; await waitFor(() => net.reads >= r8 + 2, 30000);
    l = await seen();
    check("7: on then quickly off, the event's row: off stays on screen, and is what the server has", two.length === 2 && l[EV].length === 3 && (await now(EV)) === false && (await row(EV, ev)).status === "pending", JSON.stringify({ sent: two.length, log: l[EV], server: (await row(EV, ev)).status }));

    // 6 — checked with signal, then the signal goes and it is unchecked before any newer read
    for (const [n, id, place] of [[EV, "the event's", ev], [HOME, "the home's", HH]]) {
      await fresh(); await holdOldRead(); await waitFor(() => net.read, 25000);
      await tap(n); await waitFor(() => net.landed >= 1, 10000); await sleep(300);
      await p.setOfflineMode(true); await sleep(300); await tap(n); await sleep(500); await releaseRead(); await sleep(500);
      await p.setOfflineMode(false);
      const off = await waitFor(async () => (await row(n, place)).status === "pending", 20000, 500); await sleep(3000);
      check(`6: ${id} row, checked with signal and unchecked just after losing it: the uncheck isn't lost`, !!off && (await now(n)) === false, JSON.stringify({ server: (await row(n, place)).status, shown: await now(n) }));
    }
  } finally {
    net.refuse = false; net.holdSend = false; await releaseRead();
    await p.setOfflineMode(false).catch(() => {}); await p.setRequestInterception(false).catch(() => {});
    if (ev) {
      await rpc("delete_household", { p_household_id: ev }).catch((e) => log(`delete: ${e.message}`));
      check("tidy: the event is deleted", (await rest("GET", `households?select=id&id=eq.${ev}&deleted_at=is.null`).catch(() => ["?"])).length === 0);
    }
    for (const n of [HOME, KEEP]) await remove(n, HH).catch(() => {});
    await p.goto("about:blank").catch(() => {}); b.disconnect();
  }
  log(`${pass}/${total} ${pass === total ? "ALL PASS" : "FAIL"}`);
  process.exit(pass === total ? 0 : 1);
})().catch((e) => { log(`FAIL  event-check-hold: ${e.message.split("\n")[0]}`); log(`${pass}/${total + 1} FAIL`); process.exit(1); });
