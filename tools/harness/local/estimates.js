// estimates.js — EVERY ITEM COUNTS (SPEC_category_estimates, SPEC_calm_list; prompt 987f5ce, 2026-12-26). Phone view, a calm
// build; local or `remote`. Needs migration 107. The goal is $200 unless a case says otherwise.
//   OP_SET=solo
//     estimate  a new list, no prices typed: every + moves the line on the add sheet; Done: the List says the same; no price on
//               any row (Aisles, A–Z, In cart, an event's rows, a merged row)
//     family    14 set in Edit, wrapped up, added again: Edit says 14.00 in normal ink, the line counts it; cleared: grey again
//     grey      Save on New item and on Edit item without touching the price: nothing is saved as the family's (read back)
//     phone     G11: a phone with no choice starts on; one an older build saved as off starts on, once; off here stays off
//     off       the estimate off: no money on the List, the add sheet, New item, Edit item, the category cards, Home
//   OP_SET=pair   (Harness A + its pair)
//     category  a category made with a price: its item uses it; changed on this phone, the other follows
//     goal      set from the List, then from the add sheet: both phones show it
// Run it after a reset, under the lock: OP_SET=solo OP_HOUSE="Harness B" node local/estimates.js [remote]
const lib = require("../lib.js");
const nav = require("../oneadd-nav.js");
const { restFor } = require("./rest.js");
const REMOTE = process.argv[2] === "remote";
const BASE = REMOTE ? (process.env.OP_BASE_URL || lib.DEV_URL) : require("./use-local.js").LOCAL_URL;
const HOUSE = process.env.OP_HOUSE || "Harness B", SET = process.env.OP_SET || "solo";
const ONLY = process.env.OP_CASE ? process.env.OP_CASE.split(",") : null;
const { sleep, log, connect, firstPage } = lib;
let checks = 0, fails = 0;
const check = (name, ok, detail = "") => { checks++; if (!ok) fails++; log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`); };
const waitFor = async (fn, ms = 10000, every = 200) => { const t0 = Date.now(); let v; do { v = await fn(); if (v) return v; await sleep(every); } while (Date.now() - t0 < ms); return v; };
const TYPICAL = { Produce: 3, "Meat & Seafood": 8, Dairy: 4, Pantry: 4, Bakery: 4, Beverages: 5, Household: 7, Other: 4 };   // the spec's table, on purpose not the app's
const STAMP = String(Date.now()).slice(-5), CAT = `EST Boat ${STAMP}`, ITEM = `EST Rope ${STAMP}`;
const plus = (d) => { const t = new Date(); t.setDate(t.getDate() + d); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`; };
const EDIT = '[role=dialog][aria-label="Edit item"]', NEW = '[role=dialog][aria-label="New item"]', VF = '[role=dialog][aria-label="View and filter"]', CS = "[role=dialog].op-cat-sheet", GOAL = '[role=dialog][aria-label="Our goal"]';

(async () => {
  const b = await connect(); const p = await firstPage(b);
  await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const go = async (hash = "shop", pg = p) => { await pg.goto(`${BASE}?est=${Date.now()}#/${hash}`, { waitUntil: "domcontentloaded" });
    await pg.waitForSelector(hash === "shop" ? ".list-item, .list-guide, .list-set, .all-done" : ".calm-list .calm-title", { timeout: 30000 });
    await pg.waitForFunction(() => { const e = document.elementFromPoint(195, 300); return e && !e.closest("[class*=splash]"); }, { timeout: 20000 }).catch(() => {}); await sleep(900); };
  await go();
  const { rest, rpc } = restFor(p);
  const HH = (await rest("GET", `households?select=id&name=eq.${encodeURIComponent(HOUSE)}&deleted_at=is.null`))[0]?.id;
  if (!HH) { log(`FAIL  no household "${HOUSE}"`); process.exit(1); }
  const goal0 = (await rest("GET", `households?select=budget_goal&id=eq.${HH}`))[0].budget_goal;
  const goal = (g) => rest("PATCH", `households?id=eq.${HH}`, { budget_goal: g });
  const seeds = {}; const names = ["Carrots", "Eggs", "Bread", "Apples", "Milk"];
  (await rest("GET", `catalog_items?select=id,name,category,price_hint&is_global=eq.true&deleted_at=is.null&name=in.(${names.join(",")})`)).forEach((r) => { seeds[r.name] = seeds[r.name] || r; });
  const ours = (n) => { const s = seeds[n]; return Number(s.price_hint) > 0 ? Number(s.price_hint) : TYPICAL[s.category] ?? TYPICAL.Other; };
  // the family's prices an earlier walk left on this house's rows (a row keeps its price off the list too)
  const unprice = () => rest("PATCH", `list_items?household_id=eq.${HH}`, { price_per_unit: null });
  const wipe = async () => { await rest("PATCH", `list_items?household_id=eq.${HH}&deleted_at=is.null`, { deleted_at: new Date().toISOString() }); await unprice();
    for (const c of await rest("GET", `provision_cycles?select=id&household_id=eq.${HH}&closed_at=is.null&deleted_at=is.null`)) await rpc("close_cycle", { p_cycle_id: c.id, p_roll_item_ids: [] }); };
  const row = async (n) => (await rest("GET", `list_items?select=price_per_unit,quantity,deleted_at&household_id=eq.${HH}&catalog_item_id=eq.${seeds[n].id}`))[0] || null;
  const put = (n, place = HH) => rpc("adjust_list_item_quantity", { p_household_id: place, p_catalog_item_id: seeds[n].id, p_delta: 1, p_price_per_unit: null });

  // ── what's on screen ──
  const text = (sel, pg = p) => pg.evaluate((s) => document.querySelector(s)?.textContent.trim() || null, sel);
  const listLine = (pg = p) => text("#list-money-text", pg), sheetLine = (pg = p) => text("#sheet-money-text", pg);
  const says = (read, want, ms = 8000) => waitFor(async () => (await read()) === want, ms).then(() => read());
  // Any figure or "$" in the page, the money line apart.
  const moneyIn = (sel, less = ".list-money, .sheet-money, .item-search-sub") => p.evaluate((s, l) => { const e = document.querySelector(s); if (!e) return "nothing there"; const c = e.cloneNode(true); c.querySelectorAll(`style, ${l}`).forEach((x) => x.remove()); return (c.textContent.match(/\$[\d.]*|\b\d+\.\d\d\b/g) || []).join(" "); }, sel, less);
  const view = (v) => p.evaluate((x) => [...document.querySelectorAll(".shop-seg button")].find((e) => e.textContent.trim() === x)?.click(), v).then(() => sleep(600));
  const tick = async (n) => { await p.evaluate((x) => [...document.querySelectorAll(".list-item")].find((r) => (r.querySelector(".li-name")?.textContent || "").trim().startsWith(x))?.querySelector('.shop-check[aria-checked="false"]')?.click(), n); await sleep(1300); await lib.clickText(p, /^(Skip|Not now)\b/).catch(() => null); };
  const search = async (v) => { await p.evaluate(() => { const i = document.querySelector(".item-picker .item-search-field input"); i.focus(); i.select(); }); if (v) await p.keyboard.type(v, { delay: 8 }); else await p.keyboard.press("Backspace"); await sleep(500); };
  const inRow = (n, what) => p.evaluate((x, w) => { const r = [...document.querySelectorAll(".item-picker .pick-row")].find((e) => (e.querySelector(".pick-name")?.textContent || "").replace(/^★\s*/, "").replace(/, on the list$/, "").trim() === x); if (!r) return "no row";
    let el = r; if (w === "add") el = r.querySelector(".pick-hit") || r; else if (w === "Edit") { while (el && ![...el.querySelectorAll("button")].some((z) => z.textContent.trim() === "Edit")) el = el.parentElement; el = el && [...el.querySelectorAll("button")].find((z) => z.textContent.trim() === "Edit"); } else el = r.querySelector(`.pick-step-btn[aria-label="${w}"]`);
    if (!el) return `no ${w}`; el.click(); return "ok"; }, n, what);
  const priceField = (id) => p.evaluate((i) => { const f = document.getElementById(i); if (!f) return null; const box = f.closest(".modal-field"), line = box.querySelector(".op-price-line"); return { value: f.value, grey: box.querySelector(".op-price-ours")?.textContent || null, ink: getComputedStyle(f).color, line: line && getComputedStyle(line).visibility !== "hidden" ? line.textContent : null, label: box.querySelector("label")?.textContent, attr: f.hasAttribute("value") || /\d/.test(f.placeholder || "") }; }, id);
  const save = async (sel) => { await p.evaluate((s) => [...document.querySelectorAll(`${s} .modal-confirm`)].pop()?.click(), sel); await waitFor(async () => !(await p.$(sel)), 8000); await sleep(1500); };
  const openEdit = async (n) => { if (!(await p.$(".item-picker.open"))) await nav.openFeeder(p, BASE); await search(n); const r = await inRow(n, "Edit"); if (r !== "ok") throw new Error(`Edit ${n}: ${r}`); await p.waitForSelector(EDIT, { timeout: 5000 }); await sleep(1800); };
  const typePrice = async (id, digits) => { await p.focus(`#${id}`); await p.evaluate((i) => document.getElementById(i).select(), id); if (digits) await p.keyboard.type(digits, { delay: 20 }); else await p.keyboard.press("Backspace"); await sleep(200); };
  const openVF = async () => { if (!(await p.$(".item-picker.open"))) await nav.openFeeder(p, BASE); await p.evaluate(() => document.querySelector('.item-picker .pick-tool[aria-label="View and filter"]').click()); await p.waitForSelector(VF, { timeout: 5000 }); await sleep(500); };
  const closeAll = async () => { for (const s of [CS, EDIT, NEW, VF, GOAL]) if (await p.$(s)) { await p.evaluate((x) => { const d = document.querySelector(x); (d.querySelector(".sheet-close") || d.closest(".modal-overlay"))?.click(); }, s); await sleep(500); } await nav.closeFeeder(p); };
  const newItem = async (name, cat) => { if (!(await p.$(".item-picker.open"))) await nav.openFeeder(p, BASE); await search(""); await p.evaluate(() => { const c = document.querySelector(".item-picker .pick-create"); c.scrollIntoView({ block: "center" }); c.click(); }); await p.waitForSelector(`${NEW} input.modal-input`, { visible: true }); await p.type(`${NEW} input.modal-input`, name, { delay: 8 });
    const none = await priceField("new-item-price"); await p.evaluate((s, c) => [...document.querySelectorAll(`${s} .cat-pill`)].find((x) => x.textContent.includes(c))?.click(), NEW, cat); await sleep(300); return { none, picked: await priceField("new-item-price") }; };
  const setGoal = async (v) => { await p.waitForSelector(`${GOAL} #budget-goal-input`, { timeout: 5000 }); await p.focus("#budget-goal-input"); await p.evaluate(() => document.querySelector("#budget-goal-input").select()); await p.keyboard.type(String(v), { delay: 20 }); await p.evaluate((s) => document.querySelector(`${s} .bs-save`).click(), GOAL); await waitFor(async () => !(await p.$(GOAL)), 5000); };
  const run = async (name, fn) => { const t = Date.now(); try { await wipe(); await goal(200); await lib.estimate(p, true); await go(); await fn(); } catch (e) { check(`${name}: ran to the end`, false, e.message); await p.screenshot({ path: require("path").join(lib.OUT, `est-${name}.png`) }).catch(() => {}); } finally { await closeAll().catch(() => {}); log(`      ${name} ${((Date.now() - t) / 1000).toFixed(1)} s`); } };

  const CASES = {
    solo: {
      estimate: async () => {
        await nav.openFeeder(p, BASE);
        check("the add sheet, nothing on the list: \"$200 goal\"", (await says(sheetLine, "$200 goal")) === "$200 goal", await sheetLine());
        const want = (sum) => `Estimate $${Math.round(sum)} · $${200 - Math.round(sum)} remaining`; let sum = 0;
        for (const n of ["Carrots", "Eggs", "Bread"]) { sum += ours(n); await search(n); const r = await inRow(n, "add"); const t = await says(sheetLine, want(sum), 3000); check(`+ ${n}: the add sheet's line moves to "${want(sum)}"`, r === "ok" && t === want(sum), `${r} ${t}`); }
        sum += ours("Bread"); const again = await inRow("Bread", "One more"); check(`its + again, at once: "${want(sum)}" (${again})`, (await says(sheetLine, want(sum), 3000)) === want(sum), await sheetLine());
        await search(""); const m = await moneyIn(".item-picker"); check("no price on any add-sheet row", m === "", m);
        await nav.closeFeeder(p); check("Done: Our list says the same words", (await says(listLine, want(sum))) === want(sum), await listLine());
        for (const v of ["Aisles", "A–Z"]) { await view(v); const x = await moneyIn(".container"); check(`${v}: no price on any row`, x === "" && (await p.evaluate(() => document.querySelectorAll(".list-item").length)) === 3, x); }
        await view("Aisles"); await tick("Eggs"); await p.evaluate(() => { const h = document.querySelector(".tray-head"); if (h && h.getAttribute("aria-expanded") !== "true") h.click(); }); await sleep(800); await waitFor(async () => { await p.evaluate(() => { const h = document.querySelector(".tray-head"); if (h && h.getAttribute("aria-expanded") !== "true") h.click(); }); return p.evaluate(() => /Eggs/.test(document.querySelector(".tray-body")?.textContent || "")); }, 8000, 500);
        const tray = await p.evaluate(() => document.querySelector(".tray-body")?.textContent || ""); const x = await moneyIn(".container"); check("In cart: Eggs is there, with no price", /Eggs/.test(tray) && x === "", JSON.stringify({ tray, x })); check("…and the line hasn't changed", (await listLine()) === want(sum), await listLine());
        const ev = await rpc("create_event", { p_name: "Walk dinner", p_starts_on: plus(5), p_ends_on: plus(5), p_host_household_id: HH });
        try { await put("Carrots", ev); await put("Milk", ev); await go(); await p.evaluate(() => document.querySelector('.op-list-filter button[data-filter="all"]')?.click()); await sleep(1500);
          const all = await p.evaluate(() => [...document.querySelectorAll(".list-item")].map((r) => (r.querySelector(".li-name")?.textContent || "").trim())); const y = await moneyIn(".container"); check("All: a merged row (Carrots, home and event) and the event's Milk, no price", all.filter((n) => n.startsWith("Carrots")).length === 1 && all.some((n) => n.startsWith("Milk")) && y === "", JSON.stringify({ all, y }));
          await p.evaluate(() => document.querySelector('.op-list-filter button[data-filter="event"]')?.click()); await sleep(1200); const z = await moneyIn(".container"), e = await text(".list-money"); const es = `Estimate $${ours("Carrots") + ours("Milk")}`; check(`the event's own pill: "${es}" alone, no goal, no price on its rows`, z === "" && e === es, JSON.stringify({ e, z }));
        } finally { await rpc("delete_household", { p_household_id: ev }).catch((err) => log(`NOTE  event: ${err.message}`)); }
      },
      family: async () => {
        await put("Carrots"); await go(); const own = "Estimate $14 · $186 remaining", guess = `Estimate $${ours("Carrots")} · $${200 - ours("Carrots")} remaining`;
        await openEdit("Carrots"); const a = await priceField("edit-item-price"); check("Edit item: ours in grey, \"Our best guess. Type yours to change it.\"", a && a.value === "" && a.grey === ours("Carrots").toFixed(2) && a.line === "Our best guess. Type yours to change it." && a.label === "Price for one" && !a.attr, JSON.stringify(a));
        await typePrice("edit-item-price", "1400"); const t = await priceField("edit-item-price"); check("14 typed: the grey one and its line go", t.value === "14.00" && !t.grey && !t.line, JSON.stringify(t)); await save(EDIT);
        check("saved as the family's (read back)", Number((await row("Carrots")).price_per_unit) === 14, JSON.stringify(await row("Carrots"))); await search(""); check(`the add sheet's line counts it: "${own}"`, (await says(sheetLine, own)) === own, await sheetLine()); await nav.closeFeeder(p); check("…and Our list's", (await says(listLine, own)) === own, await listLine());
        await tick("Carrots"); await waitFor(() => p.$(".all-done-btn"), 15000); await p.evaluate(() => document.querySelector(".all-done-btn").click()); await waitFor(async () => { const r = await row("Carrots"); return !r || r.deleted_at || !r.quantity; }, 15000); await sleep(2500);
        await go(); await nav.openFeeder(p, BASE); await search("Carrots"); await inRow("Carrots", "add"); check(`wrapped up, then added again: "${own}"`, (await says(sheetLine, own)) === own, await sheetLine());
        await openEdit("Carrots"); const c = await priceField("edit-item-price"); check("…and Edit still says 14.00, in normal ink", c.value === "14.00" && !c.grey && !c.line && c.ink === "rgb(44, 26, 14)", JSON.stringify(c));
        await typePrice("edit-item-price", ""); const d = await priceField("edit-item-price"); check("cleared: ours in grey again", d.value === "" && d.grey === ours("Carrots").toFixed(2) && !!d.line, JSON.stringify(d)); await save(EDIT); await search(""); check(`…saved: "${guess}"`, (await says(sheetLine, guess)) === guess, await sheetLine());
        await openEdit("Carrots"); const e = await priceField("edit-item-price"); check("…and Edit opens on ours, in grey", e.value === "" && e.grey === ours("Carrots").toFixed(2), JSON.stringify(e));
      },
      grey: async () => {
        const f = await newItem(ITEM, "Household"); check("New item: no category yet, an empty price and no line; Household picked, 7.00 in grey", f.none && f.none.value === "" && !f.none.grey && !f.none.line && f.picked.grey === "7.00" && f.picked.value === "" && !!f.picked.line, JSON.stringify(f));
        await save(NEW); const it = () => rest("GET", `catalog_items?select=id,price_hint&household_id=eq.${HH}&name=eq.${encodeURIComponent(ITEM)}&deleted_at=is.null`).then((r) => r[0]);
        const made = await waitFor(it, 10000); const li = () => rest("GET", `list_items?select=price_per_unit&household_id=eq.${HH}&catalog_item_id=eq.${made.id}`).then((r) => r[0]);
        await waitFor(li, 10000); const l1 = await li(); check("saved untouched: no price kept with the item or its row (read back)", !!made && made.price_hint === null && !!l1 && l1.price_per_unit === null, JSON.stringify({ made, l1 })); 
        const w = "Estimate $7 · $193 remaining"; check(`…and it counts at ours: "${w}"`, (await says(sheetLine, w)) === w, await sheetLine());
        await openEdit(ITEM); const g = await priceField("edit-item-price"); check("Edit item: 7.00 in grey", g.grey === "7.00" && g.value === "", JSON.stringify(g)); await save(EDIT); await sleep(1500); const l2 = await li(), m2 = await it(); check("Edit saved untouched: still nothing kept (read back)", l2.price_per_unit === null && m2.price_hint === null, JSON.stringify({ l2, m2 }));
      },
      phone: async () => {
        await put("Carrots"); const keys = () => p.evaluate(() => [localStorage.getItem("op_showPrices"), localStorage.getItem("op_estimate_on_once")]);
        await p.evaluate(() => { localStorage.removeItem("op_showPrices"); localStorage.removeItem("op_estimate_on_once"); }); await go(); check("a phone with no saved choice starts on", !!(await waitFor(listLine)) && JSON.stringify(await keys()) === '["true","1"]', JSON.stringify(await keys()));
        await p.evaluate(() => { localStorage.setItem("op_showPrices", "false"); localStorage.removeItem("op_estimate_on_once"); }); await go(); check("a phone an older build saved as off starts on", !!(await waitFor(listLine)), JSON.stringify(await keys()));
        await p.evaluate(() => document.querySelector('button[aria-label="Open profile"]').click()); await sleep(900); const words = await text('[aria-label="Account and preferences"]'); check("Preferences: \"Show estimate & goal\", \"About what your list will cost\"", /Show estimate & goalAbout what your list will cost/.test(words), (words || "").slice(0, 200));
        await p.evaluate(() => { const l = [...document.querySelectorAll('[aria-label="Account and preferences"] div')].find((e) => e.textContent === "Show estimate & goal"); l.parentElement.nextElementSibling.click(); }); await sleep(500); await go(); const off = await keys(); await go(); check("turned off there: it stays off, twice reopened", !(await listLine()) && JSON.stringify(off) === '["false","1"]' && JSON.stringify(await keys()) === '["false","1"]', JSON.stringify([off, await keys()]));
      },
      off: async () => {
        await rpc("create_household_category", { p_household_id: HH, p_name: CAT }).catch((e) => log(`NOTE  category: ${e.message}`)); await put("Carrots"); await put("Eggs"); await lib.estimate(p, false); await go(); await sleep(1500);
        const l = await moneyIn(".container", ".nothing"); check("off: the List has the counts and no money", l === "" && /^2 items · 2 aisles$/.test(await text(".list-status")), JSON.stringify([l, await text(".list-status")]));
        await nav.openFeeder(p, BASE); const s = await moneyIn(".item-picker", ".nothing"); check("off: the add sheet asks \"What do we need?\", no money", s === "" && (await text(".item-picker .item-search-sub")) === "What do we need?", JSON.stringify([s, await text(".item-picker .item-search-sub")]));
        const f = await newItem(ITEM, "Household"); const n = await moneyIn(NEW, ".nothing"); check("off: New item has no price", !f.none && !f.picked && n === "", n); await save(NEW);
        await openEdit(ITEM); const e = await moneyIn(EDIT, ".nothing"); check("off: Edit item has no price", !(await p.$("#edit-item-price")) && e === "", e); await closeAll();
        await openVF(); await p.evaluate((v) => [...document.querySelectorAll(`${v} .cat-pill-new`)].find((x) => /New category/.test(x.textContent)).click(), VF); await p.waitForSelector(CS, { timeout: 5000 }); const c = await moneyIn(CS, ".nothing"); check("off: New category has no price", !(await p.$("#op-cat-price")) && c === "", c); await p.evaluate((x) => document.querySelector(`${x} .sheet-close`).click(), CS); await sleep(500);
        await p.evaluate((v, n) => [...document.querySelectorAll(`${v} button[aria-label="Rename this category"]`)].find((x) => x.textContent.includes(n)).click(), VF, CAT); await p.waitForSelector(CS, { timeout: 5000 }); const r = await moneyIn(CS, ".nothing"); check("off: a category's card says \"Rename category\", no price", (await text(`${CS} h2`)) === "Rename category" && !(await p.$("#op-cat-price")) && r === "", r); await closeAll();
        await go("home"); await sleep(1500); const h = await moneyIn(".home", ".nothing"), ht = await text(".calm-list"); check("off: Home has no money and no budget words", h === "" && !/budget|goal|last trip/.test(ht), ht);
      },
    },
    pair: {
      category: async () => {
        const { pb, q } = await require("./pair.js").openPair({ base: BASE, house: HOUSE, HH, rpc, remote: REMOTE });
        try { await lib.estimate(q, true); await go("shop", q); await openVF(); await p.evaluate((v) => [...document.querySelectorAll(`${v} .cat-pill-new`)].find((x) => /New category/.test(x.textContent)).click(), VF); await p.waitForSelector(`${CS} #op-cat-price`, { timeout: 5000 });
          await p.type(`${CS} input[aria-label="Category"]`, CAT, { delay: 8 }); await p.type("#op-cat-price", "12", { delay: 20 }); await p.evaluate((x) => document.querySelector(`${x} .op-cat-sheet-go`).click(), CS); await waitFor(async () => !(await p.$(CS)), 8000); await sleep(1000);
          const kept = async () => Number((await rest("GET", `household_categories?select=typical_price&household_id=eq.${HH}&name=eq.${encodeURIComponent(CAT)}`))[0]?.typical_price); check("a category made with a price of 12 (read back)", (await waitFor(async () => (await kept()) === 12, 6000)) === true, String(await kept())); await closeAll();
          const f = await newItem(ITEM, CAT); check("New item in it: 12.00 in grey", f.picked && f.picked.grey === "12.00", JSON.stringify(f.picked)); await save(NEW); const w = "Estimate $12 · $188 remaining"; await search(""); check(`its item counts at 12: "${w}"`, (await says(sheetLine, w)) === w, await sheetLine()); await nav.closeFeeder(p);
          check("the other phone: the same", (await says(() => listLine(q), w, 30000)) === w, await listLine(q));
          await openVF(); await p.evaluate((v, n) => [...document.querySelectorAll(`${v} button[aria-label="Rename this category"]`)].find((x) => x.textContent.includes(n)).click(), VF, CAT); await p.waitForSelector("#op-cat-price", { timeout: 5000 }); await sleep(300); check("\"Edit category\", its price filled in", (await text(`${CS} h2`)) === "Edit category" && (await p.evaluate(() => document.querySelector("#op-cat-price").value)) === "12");
          await typePrice("op-cat-price", "20"); await p.evaluate((x) => document.querySelector(`${x} .op-cat-sheet-go`).click(), CS); await waitFor(async () => !(await p.$(CS)), 8000); await closeAll(); const w2 = "Estimate $20 · $180 remaining"; check(`changed to 20: "${w2}"`, (await says(listLine, w2)) === w2, await listLine()); check("the other phone follows, without a reload", (await says(() => listLine(q), w2, 45000)) === w2, await listLine(q));
        } finally { pb.disconnect(); }
      },
      goal: async () => {
        const { pb, q } = await require("./pair.js").openPair({ base: BASE, house: HOUSE, HH, rpc, remote: REMOTE });
        try { await goal(null); await put("Carrots"); await go(); await lib.estimate(q, true); await go("shop", q); const e = ours("Carrots"), none = `Estimate $${e} · Set a goal`; check(`no goal: "${none}", "Set a goal" in teal`, (await says(listLine, none)) === none && (await p.evaluate(() => { const g = document.querySelector(".list-money .money-set"); return g && getComputedStyle(g).color; })) === "rgb(10, 119, 109)", await listLine());
          await p.evaluate(() => document.querySelector("button.list-money").click()); await setGoal(150); const w = `Estimate $${e} · $${150 - e} remaining`; check(`set from the List: "${w}"`, (await says(listLine, w)) === w, await listLine()); check("…the other phone shows it", (await says(() => listLine(q), w, 45000)) === w, await listLine(q));
          await nav.openFeeder(p, BASE); await search("Egg"); const was = await p.evaluate(() => document.querySelector(".item-picker .ask-search-list").textContent.length); await p.evaluate(() => document.querySelector("button.sheet-money").click()); await setGoal(100); await sleep(500); const w2 = `Estimate $${e} · $${100 - e} remaining`; check(`set from the add sheet: "${w2}"`, (await says(sheetLine, w2)) === w2, await sheetLine());
          const back = await p.evaluate(() => ({ open: !!document.querySelector(".item-picker.open:not(.suspended)"), q: document.querySelector(".item-picker .item-search-field input").value, n: document.querySelector(".item-picker .ask-search-list").textContent.length })); check("…back on the add sheet as it was, the search still there", back.open && back.q === "Egg" && back.n === was, JSON.stringify({ was, back })); check("…the other phone shows it", (await says(() => listLine(q), w2, 45000)) === w2, await listLine(q));
        } finally { pb.disconnect(); }
      },
    },
  };
  try { for (const name of ONLY || Object.keys(CASES[SET])) await run(name, CASES[SET][name]); }
  catch (e) { check("the walk ran to the end", false, e.message); }
  finally {
    try { for (const it of await rest("GET", `catalog_items?select=id&household_id=eq.${HH}&name=eq.${encodeURIComponent(ITEM)}&deleted_at=is.null`)) { await rpc("remove_list_item", { p_household_id: HH, p_catalog_item_id: it.id }).catch(() => {}); await rpc("delete_custom_catalog_item", { p_household_id: HH, p_catalog_item_id: it.id }); }
      for (const c of (await rest("GET", `household_categories?select=name&household_id=eq.${HH}`)).filter((x) => x.name.startsWith("EST "))) await rpc("delete_household_category", { p_household_id: HH, p_name: c.name, p_move_to: "Pantry" }); await wipe(); await goal(goal0);
    } catch (e) { log(`NOTE  tidy: ${e.message}`); }
    await p.evaluate(() => { localStorage.removeItem("op_showPrices"); localStorage.removeItem("op_estimate_on_once"); }).catch(() => {});
    log(`estimates ${SET}: ${checks - fails}/${checks} ${fails ? "FAIL" : "ALL PASS"}`); b.disconnect(); process.exit(fails ? 1 : 0);
  }
})().catch((e) => { console.error(e); process.exit(1); });
