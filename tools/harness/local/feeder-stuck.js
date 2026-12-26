// feeder-stuck.js — THE ADD SHEET ALWAYS SCROLLS (prompt 987f5ce §3; Dan's iPhone, 2026-12-25 23:07 on 0c62ed1: it wouldn't
// scroll, at the top of the list, until the app was reopened). Real touches (CDP), phone view, a one-add build with the
// estimate on; local or `remote`. Chrome is not iOS: a PASS says the app leaves no page lock and no listener behind, and
// that its touchmove guard lets the list move; it can't show how iOS treats a gesture whose first move was cancelled.
//   The add sheet opened; then the goal sheet, Edit item, New item, New category (over New item) and View & filter opened and closed in
//   four different orders, with the add sheet itself closed and opened again between them. After each one, at the very top:
//     an upward swipe scrolls the list · a swipe whose first moves are 1 px and 2 px DOWN, then up, scrolls it too
//     one page lock held while the sheet is open (data-op-scroll-locks), none once it is closed; the page scrolls again
// Run it after a reset, under the lock: OP_HOUSE="Harness B" node local/feeder-stuck.js [remote]
const lib = require("../lib.js");
const nav = require("../oneadd-nav.js");
const { restFor } = require("./rest.js");
const REMOTE = process.argv[2] === "remote";
const BASE = REMOTE ? (process.env.OP_BASE_URL || lib.DEV_URL) : require("./use-local.js").LOCAL_URL;
const HOUSE = process.env.OP_HOUSE || "Harness B";
const { sleep, log, connect, firstPage } = lib;
let checks = 0, fails = 0;
const check = (name, ok, detail = "") => { checks++; if (!ok) fails++; log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`); };
const waitFor = async (fn, ms = 6000, every = 150) => { const t0 = Date.now(); let v; do { v = await fn(); if (v) return v; await sleep(every); } while (Date.now() - t0 < ms); return v; };
const LIST = ".item-picker .ask-search-list", EDIT = '[role=dialog][aria-label="Edit item"]', NEW = '[role=dialog][aria-label="New item"]', VF = '[role=dialog][aria-label="View and filter"]', CS = "[role=dialog].op-cat-sheet", GOAL = '[role=dialog][aria-label="Our goal"]';

(async () => {
  const b = await connect(); const p = await firstPage(b);
  await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await p.goto(`${BASE}?fs=${Date.now()}#/shop`, { waitUntil: "networkidle2" }); await sleep(1500);
  const { rest, rpc } = restFor(p);
  const HH = (await rest("GET", `households?select=id&name=eq.${encodeURIComponent(HOUSE)}&deleted_at=is.null`))[0].id;
  const cid = (await rest("GET", "catalog_items?select=id&is_global=eq.true&deleted_at=is.null&name=eq.Carrots"))[0].id;
  await rpc("adjust_list_item_quantity", { p_household_id: HH, p_catalog_item_id: cid, p_delta: 1, p_price_per_unit: null });
  await lib.estimate(p, true); await p.goto(`${BASE}?fs=${Date.now()}#/shop`, { waitUntil: "networkidle2" });
  await waitFor(() => p.evaluate(() => { const e = document.elementFromPoint(195, 300); return e && !e.closest("[class*=splash]"); }), 20000);
  const gone = (sel) => waitFor(async () => !(await p.$(sel)));
  const shut = async (sel) => { await p.evaluate((s) => { const d = document.querySelector(s); (d.querySelector(".sheet-close") || d.closest(".modal-overlay")).click(); }, sel); await gone(sel); await sleep(300); };
  const OPEN = {
    goal: async () => { await p.evaluate(() => document.querySelector("button.sheet-money").click()); await p.waitForSelector(GOAL, { timeout: 5000 }); await sleep(250); await shut(GOAL); },
    edit: async () => { const ok = await p.evaluate(() => { const e = [...document.querySelectorAll(".item-picker button")].find((x) => x.textContent.trim() === "Edit"); if (e) e.click(); return !!e; }); if (!ok) throw new Error("no Edit"); await p.waitForSelector(EDIT, { timeout: 5000 }); await sleep(250); await shut(EDIT); },
    newItem: async () => { await p.evaluate(() => document.querySelector(".item-picker .pick-aisle-new").click()); await p.waitForSelector(NEW, { timeout: 5000 }); await sleep(250); await shut(NEW); },
    category: async () => { await p.evaluate(() => document.querySelector(".item-picker .pick-aisle-new").click()); await p.waitForSelector(NEW, { timeout: 5000 }); await p.evaluate((s) => [...document.querySelectorAll(`${s} .cat-pill-new`)].find((x) => /New category/.test(x.textContent)).click(), NEW); await p.waitForSelector(CS, { timeout: 5000 }); await sleep(250); await shut(CS); await shut(NEW); },
    filter: async () => { await p.evaluate(() => document.querySelector('.item-picker .pick-tool[aria-label="View and filter"]').click()); await p.waitForSelector(VF, { timeout: 5000 }); await sleep(250); await shut(VF); },
    reopen: async () => { await nav.closeFeeder(p); const s = await p.evaluate(() => ({ locks: document.documentElement.getAttribute("data-op-scroll-locks"), body: document.body.style.overflow })); if (s.locks || s.body === "hidden") throw new Error(`a page lock is left behind: ${JSON.stringify(s)}`); await nav.openFeeder(p, BASE); },
  };
  const swipe = async (first) => {
    await p.evaluate((l) => { document.querySelector(l).scrollTop = 0; }, LIST); await sleep(80);
    const y0 = await p.evaluate((l) => { const r = document.querySelector(l).getBoundingClientRect(); return Math.round(r.top + r.height * 0.8); }, LIST);
    const t = await lib.touch(p); await t.start(120, y0); let y = y0; for (const d of first) { y += d; await t.move(120, y); } await t.move(120, y0 - 260, 10); await t.end(); await sleep(350);
    return p.evaluate((l) => Math.round(document.querySelector(l).scrollTop), LIST);
  };
  const moves = async (after) => { const up = await swipe([]), down = await swipe([1, 2]); const s = await p.evaluate(() => ({ locks: document.documentElement.getAttribute("data-op-scroll-locks"), aside: !!document.querySelector(".item-picker.suspended") }));
    check(`after ${after}: the list scrolls from the top, also when the finger first slips down; one page lock`, up > 100 && down > 100 && s.locks === "1" && !s.aside, JSON.stringify({ up, down, ...s })); };
  try {
    await nav.openFeeder(p, BASE); await moves("opening it");
    for (const order of [["goal", "edit", "newItem", "category", "filter"], ["category", "goal", "reopen", "edit", "goal"], ["edit", "category", "reopen", "newItem", "goal"], ["filter", "newItem", "edit", "goal", "reopen"]]) {
      for (const x of order) await OPEN[x]();
      await moves(order.join(", "));
    }
    await nav.closeFeeder(p); const end = await p.evaluate(() => ({ locks: document.documentElement.getAttribute("data-op-scroll-locks"), body: document.body.style.overflow })); check("closed: no page lock left, the page can scroll", !end.locks && end.body !== "hidden", JSON.stringify(end));
  } catch (e) { check("the walk ran to the end", false, e.message); }
  finally {
    await rpc("remove_list_item", { p_household_id: HH, p_catalog_item_id: cid }).catch(() => {});
    log(`feeder-stuck: ${checks - fails}/${checks} ${fails ? "FAIL" : "ALL PASS"}`); b.disconnect(); process.exit(fails ? 1 : 0);
  }
})().catch((e) => { console.error(e); process.exit(1); });
