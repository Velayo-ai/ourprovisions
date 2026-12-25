// event-pill-grace-walk.js — a household event past its last day, in its 2 grace days, on its host's List (E22, Dan
// 2026-12-25; lib/events inCombinedWindow). Events builds only, phone view, one house; the event ended yesterday.
//   has_items (get_my_households): false for an empty list, true for an item to buy, true for one in the cart, false
//      once it is removed, false once it is wrapped up
//   1  nothing on the event's list: no pill
//   2  something to buy: the pill shows
//   3  its last item in the cart and a real 30 s presence read later: the pill is still there, still picked, and
//      Wrap up on All closes the event's trip (one close, one record with the item)
//   4  wrapped up: the pill goes at the next read, no reload
//   5  the picked pill goes away when someone removes the last item: the List shows the home's items again
// The other person is a REST call. Clean-up, always: the event deleted, the house's list cleared.
//   OP_HOUSE="Harness B" OP_USER=B node -r ./local/use-local.js walks/event-pill-grace-walk.js
const lib = require("../lib");
const houses = require("../houses");
const { restFor } = require("../local/rest");
const { log, sleep, connect, firstPage, applyView } = lib;
const BASE = lib.DEV_URL;
const day = (n) => { const t = new Date(); t.setHours(12, 0, 0, 0); t.setDate(t.getDate() + n); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`; };
let pass = 0, total = 0;
const check = (name, ok, detail = "") => { total++; if (ok) pass++; log(`${ok ? "PASS" : "FAIL"}  ${name}${!ok && detail ? "  — " + String(detail).slice(0, 400) : ""}`); };
const waitFor = async (fn, ms = 10000, step = 200) => { const t0 = Date.now(); let v; while (Date.now() - t0 < ms) { v = await fn(); if (v) return v; await sleep(step); } return v; };

(async () => {
  const h = houses.current();
  if (!h || !h.id) throw new Error(`OP_HOUSE must name a pool house (got ${process.env.OP_HOUSE})`);
  const HH = h.id;
  const b = await connect(); const p = await firstPage(b); await applyView(p);
  const go = async () => {
    await p.goto(`${BASE}?epg=${Date.now()}#/shop`, { waitUntil: "networkidle2" });
    await p.waitForFunction(() => window.Clerk && window.Clerk.user, { timeout: 30000 });
    await p.waitForSelector('button[aria-label="Manage place"]', { visible: true, timeout: 30000 }); await sleep(1500);
  };
  await go();
  if ((await p.evaluate(() => document.querySelector(".app-root")?.getAttribute("data-op-events"))) !== "op-events:on") throw new Error("not an events build");
  const { rest, rpc } = restFor(p);
  const cid = {};
  (await rest("GET", 'catalog_items?select=id,name&is_global=eq.true&deleted_at=is.null&name=in.("Milk","Bread","Rice")')).forEach((r) => { cid[r.name] = cid[r.name] || r.id; });
  let ev = null;
  const put = (name, place) => rpc("adjust_list_item_quantity", { p_household_id: place, p_catalog_item_id: cid[name], p_delta: 1, p_price_per_unit: null });
  const remove = (name, place) => rpc("remove_list_item", { p_household_id: place, p_catalog_item_id: cid[name] });
  const has = async () => (await rpc("get_my_households", {})).find((r) => r.household_id === ev)?.has_items;
  const status = async (name, place) => (await rest("GET", `list_items?select=status&household_id=eq.${place}&catalog_item_id=eq.${cid[name]}&deleted_at=is.null`))[0]?.status || null;
  const pill = () => p.evaluate((id) => { const x = [...document.querySelectorAll('.op-list-filter button[data-filter="event"]')].find((e) => e.textContent === id); return x ? (x.getAttribute("aria-pressed") === "true" ? "picked" : "shown") : null; }, NAME);
  const pick = (which) => p.evaluate((w, n) => [...document.querySelectorAll(".op-list-filter button")].find((e) => (w === "event" ? e.textContent === n : e.dataset.filter === w))?.click(), which, NAME);
  const rows = () => p.evaluate(() => [...document.querySelectorAll(".list-item")].map((r) => (r.querySelector(".li-name")?.firstChild?.textContent || "?").trim()));
  const tick = (n) => p.evaluate((x) => { const r = [...document.querySelectorAll(".list-item")].find((y) => (y.querySelector(".li-name")?.textContent || "").trim().startsWith(x)); const c = r && r.querySelector('.shop-check[aria-checked="false"]'); if (c) c.click(); return !!c; }, n);
  const dismiss = async () => { for (let i = 0; i < 2; i++) { if (!(await lib.clickText(p, /^(Skip|Not now)\b/).catch(() => null))) break; await sleep(300); } };
  // the presence read now, not in 30 s: opening Places asks for it (at most once in 5 s)
  const readNow = async () => { await sleep(5200); await p.evaluate(() => document.querySelector('button[aria-label="Manage place"]').click()); await sleep(1800); await p.evaluate(() => document.querySelector('.op-places-sheet button[aria-label="Close"]')?.click()); await sleep(600); };
  const NAME = `EPG ${Date.now().toString(36)}`;
  let reads = 0;
  p.on("response", (r) => { if (/rpc\/get_my_households/.test(r.url()) && r.request().method() === "POST" && r.ok()) reads++; });
  try {
    const made = await rpc("create_event", { p_name: NAME, p_starts_on: day(1), p_ends_on: day(1), p_host_household_id: HH });
    ev = typeof made === "string" ? made : made?.household_id || (await rest("GET", `households?select=id&name=eq.${encodeURIComponent(NAME)}&deleted_at=is.null`))[0].id;
    await rpc("update_event_dates", { p_household_id: ev, p_starts_on: day(-1), p_ends_on: day(-1) });
    await put("Milk", HH);

    check("has_items: false for an empty list", (await has()) === false);
    await go(); await waitFor(async () => (await rows()).length > 0);
    check("1: the day after, nothing on its list: no pill", (await pill()) === null && (await rows()).includes("Milk"), JSON.stringify([await pill(), await rows()]));

    await put("Rice", ev);
    check("has_items: true for an item to buy", (await has()) === true);
    await remove("Rice", ev);
    check("has_items: false once it is removed", (await has()) === false);

    await put("Bread", ev); await go(); await waitFor(pill);
    check("2: something to buy: the pill shows", (await pill()) === "shown", await pill());

    await tick("Milk"); await sleep(1500); await dismiss();
    await pick("event"); await sleep(500);
    await tick("Bread"); await waitFor(async () => (await status("Bread", ev)) === "bought"); await dismiss();
    check("has_items: true with its last item in the cart", (await status("Bread", ev)) === "bought" && (await has()) === true);
    const r0 = reads; await sleep(33000);
    check("3: a real 30 s presence read later, the pill is still there and still picked", reads > r0 && (await pill()) === "picked", JSON.stringify({ reads: reads - r0, pill: await pill() }));
    await pick("all"); await sleep(600);
    const since = encodeURIComponent(new Date(Date.now() - 1500).toISOString());
    await waitFor(() => p.evaluate(() => { const e = document.querySelector(".all-done-btn"); return !!e && !e.disabled; }), 12000);
    await p.evaluate(() => document.querySelector(".all-done-btn").click());
    const closes = async (place) => (await rest("GET", `provision_cycles?select=id&household_id=eq.${place}&closed_at=gte.${since}`)).length;
    await waitFor(async () => (await closes(ev)) > 0, 20000, 500); await sleep(1500);
    const recs = await rest("GET", `trip_records?select=cart_items&household_id=eq.${ev}&created_at=gte.${since}`);
    check("3: Wrap up on All closes the event's trip: one close, one record with its item", (await closes(ev)) === 1 && recs.length === 1 && recs[0].cart_items === 1, JSON.stringify({ closes: await closes(ev), recs }));
    check("3: and the home's", (await closes(HH)) === 1);

    check("has_items: false once it is wrapped up", (await has()) === false);
    await readNow();
    check("4: wrapped up: the pill goes at the next read, no reload", (await pill()) === null, await pill());

    await put("Milk", HH); await put("Rice", ev); await go(); await waitFor(pill); await pick("event"); await sleep(500);
    const before = [await pill(), await rows()];
    await remove("Rice", ev); await readNow();
    await waitFor(async () => (await rows()).includes("Milk"), 5000);
    check("5: the picked pill goes with its last item: the List shows the home's items", before[0] === "picked" && !before[1].includes("Milk") && (await pill()) === null && (await rows()).includes("Milk"), JSON.stringify({ before, pill: await pill(), rows: await rows() }));
  } finally {
    if (ev) {
      await rpc("delete_household", { p_household_id: ev }).catch((e) => log(`delete: ${e.message}`));
      check("tidy: the event is deleted", (await rest("GET", `households?select=id&id=eq.${ev}&deleted_at=is.null`).catch(() => ["?"])).length === 0);
    }
    await remove("Milk", HH).catch(() => {});
    await p.goto("about:blank").catch(() => {}); b.disconnect();
  }
  log(`${pass}/${total} ${pass === total ? "ALL PASS" : "FAIL"}`);
  process.exit(pass === total ? 0 : 1);
})().catch((e) => { log(`FAIL  event-pill-grace: ${e.message.split("\n")[0]}`); log(`${pass}/${total + 1} FAIL`); process.exit(1); });
