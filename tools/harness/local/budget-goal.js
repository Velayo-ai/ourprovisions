// budget-goal.js — THE BUDGET LINE AND ITS GOAL (SPEC_budget_line, prompt e22ce5d, 2026-12-21; was the banner's goal chip,
// prompt c75e58a). The List's one line about money sits under "Our list" (SPEC_calm_list, 2026-12-25; components/BudgetLine ListMoney); the dark
// ESTIMATED TOTAL banner, the empty list's "Set Budget" strip and the Trip Total box are gone. The goal still reads
// whole when it is a whole dollar ($150) and with cents otherwise ($0.86, $150.50). Home has no budget strip (it left
// 2026-12-21 from Dan's budget walk; it returns with calm Home, B8).
// Phone view 390×844, signed in, prices shown, ONE item on the List (the reset empties it) priced at $4.50, so the
// line's state is known at every step; local or `remote`.
//   set-up  the line shows; the banner, the strip and the Trip Total don't; no price on the row (L4, G2); the line is a <button> named by
//           aria-labelledby, and no attribute in it carries a "$"
//   a       the sheet opens from the line: "Our goal", the List's own words and the bar, no coverage, no Cancel, Remove goal (L15, L16), the
//           field not focused while a goal is set; the field is the pad with a "." (type text, inputMode decimal)
//   b, c, d goal 0.86 / 150 / 150.50 typed and saved in the sheet: the server holds it; the line says the total and what is over
//           or remaining ("Estimate $4.50 · $145.50 remaining"), never ".00" (G9), and the sheet's top says the same; Home shows no strip
//   e       the item unpriced: its category's typical price, in whole dollars ("Estimate $3"), and the sheet's "best guess" line (L17)
//   g       the sheet's "Hide estimate & goal": the counts line back, no money, the setting off, the toast with Undo, the
//           goal still saved; Undo brings the line back
//   h       the item checked off: All done has no money and the line goes
//   f       Plan shows no budget line
// Tidy: the goal and the item's price put back as found (REST), the walk's item off the List, the prices setting as
// found.
const lib = require("../lib.js");
const { restFor } = require("./rest.js");
const REMOTE = process.argv[2] === "remote";
const BASE = REMOTE ? lib.DEV_URL : require("./use-local.js").LOCAL_URL;
const HOUSE = process.env.OP_HOUSE || "Cody Test House";
const { sleep, log, connect, firstPage } = lib;

let checks = 0, fails = 0;
const check = (name, ok, detail = "") => { checks++; if (!ok) fails++; log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`); };
const ITEM = "Carrots";   // a seed item
const PRICE = 4.5;
// The sheet and its controls, in one place.
const SHEET = '[role=dialog][aria-label="Our goal"]';
const FIELD = `${SHEET} input.modal-input-inner`;
const SAVE = `${SHEET} .bs-save`;
const waitFor = async (fn, ms = 8000, step = 150) => { const t0 = Date.now(); let v; while (Date.now() - t0 < ms) { v = await fn(); if (v) return v; await sleep(step); } return v; };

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
  let PRICE0;   // the row's price_per_unit as found (undefined: no row yet)
  const goalNow = async () => (await rest("GET", `households?select=budget_goal&id=eq.${HH}`))[0]?.budget_goal;
  const setPrice = (v) => rest("PATCH", `list_items?household_id=eq.${HH}&catalog_item_id=eq.${cid}`, { price_per_unit: v });
  // The line under "Our list" as a person reads it (SPEC_calm_list), and what a recorder would copy from it.
  const line = () => p.evaluate(() => {
    const el = document.querySelector(".list-money");
    if (!el || !el.offsetParent) return null;
    const attrs = [el, ...el.querySelectorAll("*")].flatMap((n) => [...n.attributes].map((a) => `${a.name}=${a.value}`));
    const cs = getComputedStyle(el), tap = getComputedStyle(el, "::after"), r = el.getBoundingClientRect(), c = document.querySelector(".list-controls").getBoundingClientRect(), h = document.querySelector(".list-header h2").getBoundingClientRect();
    return { tag: el.tagName, text: (el.querySelector("#list-money-text") || el).textContent.trim(), weight: cs.fontWeight, size: cs.fontSize, color: cs.color, tap: tap.height,
      labelledby: el.getAttribute("aria-labelledby"), dollarAttrs: attrs.filter((a) => a.includes("$")), beside: c.top < h.bottom && r.right <= c.left, bar: !!document.querySelector(".container .budget-line, .container .bl-bar") };
  });
  // Home, once its content is in (the date plus at least one card or line): any budget strip left on it, and its text
  const homeBudget = () => p.evaluate(() => {
    const h = document.querySelector(".home");
    if (!h || h.children.length < 3) return null;
    if (h.classList.contains("calm") && !h.querySelector(".calm-list .calm-title")) return null;   // calm: wait for the list's line
    return { strip: [".home-budget", ".home-budget-bar", ".home-budget-label", '[aria-label="Budget"]'].filter((q) => h.querySelector(q)),
      text: h.textContent.replace(/\s+/g, " ").trim(), asked: !!h.querySelector(".calm-total"),
      // calm Home (SPEC_home_calm Amendment 2 A): the budget in words on the list's one line, never a figure
      calm: h.classList.contains("calm"), line: (h.querySelector(".calm-list .calm-title")?.textContent || "").replace(/\s+/g, " ").trim() };
  });
  const tidy = async () => {
    await rest("PATCH", `households?id=eq.${HH}`, { budget_goal: GOAL0 }).catch(() => {});
    if (cid && PRICE0 !== undefined) await setPrice(PRICE0).catch(() => {});
    if (cid) await rpc("remove_list_item", { p_household_id: HH, p_catalog_item_id: cid }).catch(() => {});
    await p.evaluate((v) => { if (v === null) localStorage.removeItem("op_showPrices"); else localStorage.setItem("op_showPrices", v); }, prices0).catch(() => {});
  };
  const openSheet = async () => {
    await p.evaluate(() => document.querySelector("button.list-money")?.click());
    await lib.waitSel(p, FIELD, { visible: true });
  };
  // Type a goal into the Budget sheet and save it, the way a person does
  const setGoal = async (text) => {
    await openSheet();
    await p.evaluate((F) => { const i = document.querySelector(F); i.focus(); i.select(); }, FIELD);
    await p.keyboard.press("Backspace");
    await p.type(FIELD, text, { delay: 10 });
    await p.evaluate((S) => document.querySelector(S)?.click(), SAVE);
    await waitFor(async () => !(await p.$(SHEET)), 4000);
  };
  const splashGone = () => waitFor(async () => !(await p.$(".op-splash")), 12000, 200);
  const shop = async () => { await p.goto(`${BASE}?bg=${Date.now()}#/shop`, { waitUntil: "networkidle2" }); return waitFor(line, 8000); };
  const stage = async (tag, typed, want, says) => {
    await setGoal(typed);
    const srv = await waitFor(async () => { const g = await goalNow(); return Number(g) === want ? g : null; }, 6000, 300);
    check(`${tag}: "${typed}" saved — the server holds ${want}`, srv !== null && Number(srv) === want, String(await goalNow()));
    const ln = await waitFor(async () => { const x = await line(); return x && x.text === says ? x : null; }, 5000) || await line();
    check(`${tag}: the line reads "${says}"`, !!ln && ln.text === says, JSON.stringify(ln));
    await openSheet();
    const top = await p.evaluate((S) => (document.querySelector(`${S} .bl-words`)?.textContent || "").trim(), SHEET);
    check(`${tag}: the sheet's top says the same words`, top === says, top);
    await p.goto(`${BASE}?bg=${Date.now()}#/home`, { waitUntil: "networkidle2" });
    // calm: the line can show before the prices and goal it judges have loaded ("Carrots." a beat before "Carrots, all
    // in budget."), so wait up to 8 s for its words; a line that never gets them still fails below
    const words = (x) => !!x && (!x.calm || /(all in budget|slightly over budget|over budget)\.$/.test(x.line));
    const hb = await waitFor(async () => { const x = await homeBudget(); return words(x) ? x : null; }, 8000) || await homeBudget();
    check(`${tag}: Home shows no budget strip (no bar, no divider for it)`, !!hb && hb.strip.length === 0, JSON.stringify(hb));
    if (hb && hb.calm) check(`${tag}, calm Home: the budget in words on the list's line ("${hb.line}"), no "$" anywhere on Home`,
      /(all in budget|slightly over budget|over budget)\.$/.test(hb.line) && !hb.text.includes("$"), JSON.stringify({ line: hb.line, asked: hb.asked }));
    await shop();
  };
  try {
    if (!cid) throw new Error(`no seed item ${ITEM}`);
    await rpc("remove_list_item", { p_household_id: HH, p_catalog_item_id: cid }).catch(() => {});
    await rpc("adjust_list_item_quantity", { p_household_id: HH, p_catalog_item_id: cid, p_delta: 1 });
    const row = (await rest("GET", `list_items?select=price_per_unit&household_id=eq.${HH}&catalog_item_id=eq.${cid}`))[0];
    PRICE0 = row ? row.price_per_unit : undefined;
    await setPrice(PRICE);
    await rest("PATCH", `households?id=eq.${HH}`, { budget_goal: 150 });
    await p.evaluate(() => localStorage.setItem("op_showPrices", "true"));
    const ln0 = await shop();
    check("set-up: the budget line shows (prices on, one item, a goal)", !!ln0, JSON.stringify(ln0));
    const gone = await p.evaluate(() => [".budget-banner", ".set-budget-btn", ".list-total", ".lt-amount"].filter((s) => document.querySelector(s)));
    check("set-up: no banner, no Set Budget strip, no Trip Total", gone.length === 0, gone.join(","));
    check("set-up: quiet: the status line's 14 px, regular, the line's own brown (5.0:1); no bar on the List; beside Aisles / A–Z and + Add at 390; a 44 px tap area", !!ln0 && ln0.size === "14px" && ln0.weight === "400"
      && ln0.color === "rgb(122, 102, 80)" && !ln0.bar && ln0.beside && parseFloat(ln0.tap) >= 44, JSON.stringify(ln0));
    check("set-up: the line is a <button> named by aria-labelledby (\"Shopping budget\" + its own text)", !!ln0 && ln0.tag === "BUTTON"
      && /-name\b/.test(ln0.labelledby || "") && /-text\b/.test(ln0.labelledby || ""), JSON.stringify(ln0 && ln0.labelledby));
    const rowText = await p.evaluate(() => document.querySelector(".list-item")?.textContent || null);
    check("set-up: no price on the row, though it has the family's own (SPEC_calm_list L4, G2)", !!rowText && !/\$|\d\.\d\d|@/.test(rowText), JSON.stringify(rowText));
    check("set-up: no amount in any attribute of the line", !!ln0 && ln0.dollarAttrs.length === 0, JSON.stringify(ln0 && ln0.dollarAttrs));

    // ── a: the sheet opens from the line; its field is the pad with a "." ──
    await openSheet();
    const bf = await p.evaluate((F) => { const i = document.querySelector(F); return { type: i.type, mode: i.inputMode }; }, FIELD);
    check("a: the Budget field is the pad with a \".\" (type text, inputMode decimal)", bf.type === "text" && bf.mode === "decimal", JSON.stringify(bf));
    const sh = await p.evaluate((S) => { const d = document.querySelector(S); const t = (q) => (d.querySelector(q)?.textContent || "").replace(/\s+/g, " ").trim();
      return { title: t("h2"), top: t(".bl-words"), bar: !!d.querySelector(".bl-bar .bl-fill"), label: t(".bs-label"), hint: d.querySelector("#budget-goal-input")?.placeholder, all: d.textContent.replace(/\s+/g, " "), focused: document.activeElement?.id === "budget-goal-input",
        cancel: [...d.querySelectorAll("button")].some((x) => /cancel/i.test(x.textContent)), remove: !!d.querySelector(".bs-remove") }; }, SHEET);
    check("a: the sheet — \"Our goal\", the List's own words and the bar, \"For each shopping trip\"; no coverage, no \"~\", no \"to spare\", no best-guess line (its price is theirs), no Cancel; Remove goal (a goal is set)",
      sh.title === "Our goal" && sh.top === "Estimate $4.50 · $145.50 remaining" && sh.bar && sh.label === "For each shopping trip" && sh.hint === "150" && !/~|to spare|ha(s|ve) a price|best guess|Set a goal/.test(sh.all) && !sh.cancel && sh.remove, JSON.stringify(sh));
    check("a: with a goal set the field is not focused (no keyboard over the numbers)", !sh.focused);
    await p.keyboard.press("Escape");
    await p.evaluate((S) => { const o = document.querySelector(S)?.closest(".modal-overlay"); if (o) o.click(); }, SHEET);
    await waitFor(async () => !(await p.$(SHEET)), 4000);

    // ── a2: a real tap and a real mouse click on the line open the sheet; with no goal the field takes focus ──
    const closeSheet = async () => { await p.evaluate((S) => { const o = document.querySelector(S)?.closest(".modal-overlay"); if (o) o.click(); }, SHEET); await waitFor(async () => !(await p.$(SHEET)), 4000); };
    await splashGone();   // a real tap or drag needs the splash off the page (it sits over everything, z-index 999)
    await p.evaluate(() => { window.__bgEv = []; for (const t of ["touchstart", "touchend", "click"]) document.addEventListener(t, (e) => window.__bgEv.push(`${t}:${e.target.className}`), { capture: true, once: false }); });
    const lb = await (await p.$("button.list-money")).boundingBox();
    const tt = await lib.touch(p); await tt.start(lb.x + lb.width / 2, lb.y + lb.height / 2); await tt.end();
    check("a2: a tap (touch) on the line opens the sheet", !!(await waitFor(() => p.$(SHEET), 3000)), JSON.stringify({ box: lb, ev: await p.evaluate(() => window.__bgEv) }));
    await closeSheet();
    await p.mouse.click(lb.x + lb.width / 2, lb.y + lb.height / 2);
    check("a2: a mouse click on the line opens the sheet", !!(await waitFor(() => p.$(SHEET), 3000)));
    await closeSheet();
    await rest("PATCH", `households?id=eq.${HH}`, { budget_goal: null });
    await shop(); await openSheet(); await sleep(300);
    const nf = await p.evaluate((S) => ({ focused: document.activeElement?.id === "budget-goal-input", remove: !!document.querySelector(`${S} .bs-remove`) }), SHEET);
    check("a2: with no goal the field takes focus, and there is no Remove goal", nf.focused && !nf.remove, JSON.stringify(nf));
    await closeSheet();

    // ── b, c, d: the goal as it reads ──
    await stage("b", "0.86", 0.86, "Estimate $4.50 · $3.64 over goal");
    await stage("c", "150", 150, "Estimate $4.50 · $145.50 remaining");
    await stage("d", "150.50", 150.5, "Estimate $4.50 · $146 remaining");

    // ── e: unpriced, its category's typical price counts (Produce $3), in whole dollars ──
    await setPrice(null);
    const guess = "Estimate $3 · $147.50 remaining";
    const le = await waitFor(async () => { await shop(); const x = await line(); return x && x.text === guess ? x : null; }, 12000, 500) || await line();
    check(`e: unpriced → "${guess}", no bar`, !!le && le.text === guess && !le.bar, JSON.stringify(le));
    await openSheet();
    const ge = await p.evaluate((S) => document.querySelector(`${S} .bs-guess`)?.textContent || null, SHEET);
    check("e: the sheet says some prices are our best guess, and how to set one (L17)", ge === "Some prices are our best guess. To set your own, swipe an item while you're adding.", String(ge));
    await closeSheet();

    // ── g: hide prices & budget, from the sheet (the line's own swipe went, SPEC_calm_list) ──
    await setPrice(PRICE); await shop(); await splashGone();
    const sheetOpen = async () => !!(await p.$(SHEET));
    await openSheet();
    await p.evaluate((S) => [...document.querySelectorAll(`${S} button`)].find((x) => x.textContent.trim() === "Hide estimate & goal")?.click(), SHEET);
    await sleep(600);
    const hid = await p.evaluate(() => ({ money: !!document.querySelector(".list-money"), status: document.querySelector(".list-status")?.textContent || "", dollars: /\$/.test(document.querySelector(".container").textContent),
      setting: localStorage.getItem("op_showPrices"), toast: (document.querySelector(".op-toast")?.textContent || "").replace(/\s+/g, " ") }));
    check("g: the sheet's \"Hide estimate & goal\" closes it, the counts line is back (\"1 item · 1 aisle\"), no money on the List, the setting off, and a toast with Undo",
      !(await sheetOpen()) && !hid.money && hid.status === "1 item · 1 aisle" && !hid.dollars && hid.setting === "false" && /Estimate & goal hidden\. Turn them back on in Preferences\./.test(hid.toast) && /Undo/i.test(hid.toast), JSON.stringify(hid));
    const srvAfter = await goalNow();
    check("g: the goal stays saved", Number(srvAfter) === 150.5, String(srvAfter));
    await p.evaluate(() => [...document.querySelectorAll(".op-toast button")].find((x) => /undo/i.test(x.textContent))?.click());
    check("g: Undo brings the line back", !!(await waitFor(line, 3000)) && (await p.evaluate(() => localStorage.getItem("op_showPrices"))) === "true");

    // ── h: All done has no money line (SPEC_trip_total), and the line at the top goes ──
    await shop();
    await p.evaluate(() => document.querySelector(".list-item .shop-check")?.click());
    const done = await waitFor(() => p.$(".all-done"), 12000);
    const card = await p.evaluate(() => (document.querySelector(".all-done")?.innerText || "").replace(/\s+/g, " ").trim());
    check("h: All done shows no estimate, no goal and no count (SPEC_trip_total P12)", !!done && /^All done\./.test(card) && !/About|\$\d|goal|item|minute|in the cart|learning/i.test(card), card);
    check("h: the line at the top is gone while All done shows", !(await line()));

    // ── f: Plan has no budget figure ──
    await p.goto(`${BASE}?bg=${Date.now()}#/plan`, { waitUntil: "networkidle2" }); await sleep(1500);
    check("f: Plan shows no budget line or banner", !(await p.$(".budget-line, .list-money")) && !(await p.$(".budget-banner")));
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
