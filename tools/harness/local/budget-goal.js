// budget-goal.js — THE BUDGET GOAL READS WITH ITS CENTS (prompt c75e58a, Dan 2026-12-21). The goal used to render with
// toFixed(0), so a goal of $0.86 read "$1 GOAL" beside "$0.41 left" and the left figure looked wrong. Now a whole dollar
// reads whole ($150) and anything else with cents ($0.86, $150.50) — the Shop banner's goal chip and Home's budget line.
// Phone view 390×844, signed in, prices shown, one item on the List; local or `remote`.
//   a  the Budget sheet's field is the pad with a "." (type text, inputMode decimal). (The price fields' digit pad is
//      read from source by MoneyKeypad.test.)
//   b  goal 0.86 typed and saved in the Budget sheet: the server holds 0.86; the chip reads "$0.86 goal"; the left / over
//      figure is exactly goal − the banner's total; Home's line reads "… $0.86"
//   c  goal 150: the chip "$150 goal" (no cents); Home "of $150"
//   d  goal 150.50: the chip "$150.50 goal"; Home "of $150.50"
// Tidy: the goal put back as found (REST), the walk's item off the List, the prices setting as found.
const lib = require("../lib.js");
const { restFor } = require("./rest.js");
const REMOTE = process.argv[2] === "remote";
const BASE = REMOTE ? lib.DEV_URL : require("./use-local.js").LOCAL_URL;
const HOUSE = process.env.OP_HOUSE || "Cody Test House";
const { sleep, log, connect, firstPage } = lib;

let checks = 0, fails = 0;
const check = (name, ok, detail = "") => { checks++; if (!ok) fails++; log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`); };
const ITEM = "Carrots";   // a seed item
const SHEET = '[role=dialog][aria-label="Set budget goal"]';
const waitFor = async (fn, ms = 8000, step = 150) => { const t0 = Date.now(); let v; while (Date.now() - t0 < ms) { v = await fn(); if (v) return v; await sleep(step); } return v; };
const money = (s) => { const m = String(s || "").replace(/[−–]/g, "-").match(/-?\$?\s*(\d+(?:\.\d+)?)/); return m ? Number(m[1]) : NaN; };

(async () => {
  const b = await connect(); const p = await firstPage(b);
  await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await p.goto(`${BASE}?bg=${Date.now()}#/shop`, { waitUntil: "networkidle2" }); await sleep(2000);
  const { rest, rpc } = restFor(p);
  const hh = (await rest("GET", `households?select=id,budget_goal&name=eq.${encodeURIComponent(HOUSE)}&deleted_at=is.null`))[0];
  if (!hh) { log(`FAIL  no household "${HOUSE}"`); process.exit(1); }
  const HH = hh.id, GOAL0 = hh.budget_goal;
  const cid = (await rest("GET", `catalog_items?select=id&is_global=eq.true&deleted_at=is.null&name=eq.${ITEM}`))[0]?.id;
  const prices0 = await p.evaluate(() => localStorage.getItem("op_showPrices"));
  const goalNow = async () => (await rest("GET", `households?select=budget_goal&id=eq.${HH}`))[0]?.budget_goal;
  const banner = () => p.evaluate(() => {
    const bn = document.querySelector(".budget-banner");
    if (!bn || !bn.offsetParent) return null;
    const t = (s) => (bn.querySelector(s)?.textContent || "").replace(/\s+/g, " ").trim();
    return { total: t(".budget-amount"), left: t(".budget-goal-remaining"), chip: t(".budget-goal-section .set-budget-btn") };
  });
  const homeLine = () => p.evaluate(() => (document.querySelector(".home-budget-label")?.textContent || "").replace(/\s+/g, " ").trim());
  const tidy = async () => {
    await rest("PATCH", `households?id=eq.${HH}`, { budget_goal: GOAL0 }).catch(() => {});
    if (cid) await rpc("remove_list_item", { p_household_id: HH, p_catalog_item_id: cid }).catch(() => {});
    await p.evaluate((v) => { if (v === null) localStorage.removeItem("op_showPrices"); else localStorage.setItem("op_showPrices", v); }, prices0).catch(() => {});
  };
  // Type a goal into the Budget sheet and save it, the way a person does
  const setGoal = async (text) => {
    await p.evaluate(() => document.querySelector(".budget-goal-section .set-budget-btn")?.click());
    await lib.waitSel(p, `${SHEET} input.modal-input-inner`, { visible: true });
    await p.evaluate((S) => { const i = document.querySelector(`${S} input.modal-input-inner`); i.focus(); i.select(); }, SHEET);
    await p.keyboard.press("Backspace");
    await p.type(`${SHEET} input.modal-input-inner`, text, { delay: 10 });
    await p.evaluate((S) => document.querySelector(`${S} .modal-confirm`)?.click(), SHEET);
    await waitFor(async () => !(await p.$(SHEET)), 4000);
  };
  const stage = async (tag, typed, want, chipWant, homeWant) => {
    await setGoal(typed);
    const srv = await waitFor(async () => { const g = await goalNow(); return Number(g) === want ? g : null; }, 6000, 300);
    check(`${tag}: "${typed}" saved — the server holds ${want}`, srv !== null && Number(srv) === want, String(await goalNow()));
    const bn = await waitFor(async () => { const x = await banner(); return x && x.chip.includes(chipWant) ? x : null; }, 5000) || await banner();
    check(`${tag}: the goal chip reads "${chipWant} goal"`, !!bn && new RegExp(`^\\${chipWant} goal`, "i").test(bn.chip), JSON.stringify(bn));
    if (bn) {
      const total = money(bn.total), shown = money(bn.left), over = /over/i.test(bn.left);
      const diff = Math.round((want - total) * 100) / 100;
      check(`${tag}: ${over ? "over" : "left"} is exactly goal − total (${want} − ${total})`, Number.isFinite(total) && (over ? -diff : diff) === shown && over === diff < 0, JSON.stringify(bn));
    }
    await p.goto(`${BASE}?bg=${Date.now()}#/home`, { waitUntil: "networkidle2" });
    const hl = await waitFor(async () => { const t = await homeLine(); return t && t.endsWith(homeWant) ? t : null; }, 8000) || await homeLine();
    check(`${tag}: Home's budget line ends "${homeWant}"`, !!hl && hl.endsWith(homeWant), hl);
    await p.goto(`${BASE}?bg=${Date.now()}#/shop`, { waitUntil: "networkidle2" });
    await waitFor(banner, 8000);
  };
  try {
    if (!cid) throw new Error(`no seed item ${ITEM}`);
    await rpc("remove_list_item", { p_household_id: HH, p_catalog_item_id: cid }).catch(() => {});
    await rpc("adjust_list_item_quantity", { p_household_id: HH, p_catalog_item_id: cid, p_delta: 1 });
    await rest("PATCH", `households?id=eq.${HH}`, { budget_goal: 150 });
    await p.evaluate(() => localStorage.setItem("op_showPrices", "true"));
    await p.goto(`${BASE}?bg=${Date.now()}#/shop`, { waitUntil: "networkidle2" });
    check("set-up: the budget banner shows (prices on, one item, a goal)", !!(await waitFor(banner, 10000)), JSON.stringify(await banner()));

    // ── a: the keypads ──
    await p.evaluate(() => document.querySelector(".budget-goal-section .set-budget-btn")?.click());
    await lib.waitSel(p, `${SHEET} input.modal-input-inner`, { visible: true });
    const bf = await p.evaluate((S) => { const i = document.querySelector(`${S} input.modal-input-inner`); return { type: i.type, mode: i.inputMode }; }, SHEET);
    check("a: the Budget field is the pad with a \".\" (type text, inputMode decimal)", bf.type === "text" && bf.mode === "decimal", JSON.stringify(bf));
    await p.evaluate((S) => document.querySelector(`${S} .modal-cancel`)?.click(), SHEET);
    await waitFor(async () => !(await p.$(SHEET)), 4000);

    // ── b, c, d: the goal as it reads ──
    await stage("b", "0.86", 0.86, "$0.86", "$0.86");
    await stage("c", "150", 150, "$150", "of $150");
    await stage("d", "150.50", 150.5, "$150.50", "of $150.50");
  } catch (e) {
    check("the walk ran to its end", false, e && e.message);
  } finally {
    await tidy().catch((e) => log(`NOTE  tidy: ${e.message}`));
    const back = await goalNow().catch(() => "?");
    check(`tidy: the goal is back as found (${GOAL0})`, String(back) === String(GOAL0), String(back));
    log(fails ? `${checks - fails}/${checks} FAIL` : `${checks}/${checks} ALL PASS`);
    b.disconnect();
    process.exit(fails ? 1 : 0);
  }
})();
