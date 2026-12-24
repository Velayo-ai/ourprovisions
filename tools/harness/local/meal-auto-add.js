// One add: PLAN, THEN ADD (Dan, 2026-11-28; AUTO_ADD_INGREDIENTS off). On the dev DB as the test account, through
// the app only.
//   plan      a meal made in the Meals feeder (Apples; saved → planned) → the list is unchanged; the progress line
//             "1 meal added"; the feeder card "This week"; Done → no toast, the card glows on This Week
//   single    one meal waiting → no bulk card; its card's "Add to list" → Apples on the list, no toast (nothing skipped), the teal
//             "On the list"; the card fits its content (no actions row under the mark, no empty band)
//   unplan    the feeder's ✓ again → its own unchecked item (Apples) leaves
//   bulk      a person adds Carrots; B (Bananas), C (Apples, Bananas, Carrots), N (no ingredients) planned → the list
//             unchanged; This Week's card "Add ingredients to our list" · "2 meals ready to shop for" (N not counted);
//             N reads "No ingredients yet" + "Add ingredients" (opens the recipe editor), never "Add to list"; one
//             tap → Apples 1, Bananas 2, Carrots 2, no toast, the card gone; un-plan C → only C's own leave
//   hint      "Drag meals into the order you want them." shows until the household's first reorder (Home's swap),
//             then never — after a reload, and with this phone's memory of it cleared (the board's order says so)
//   swap      Home's On Deck swap names the meal it brings in (Dan 2026-12-14): C's long title "… instead", cut with an
//             ellipsis on "Add to list"'s line; the row too narrow for a few letters → "Swap meals", room again → named;
//             after the swap B's short title whole. aria-label "Swap {1} and {2} on the plan" throughout
//   skipped   E (Garlic, Lemons on hand) → "Add to list" → toast "Added 1 · 1 we already have" + Review; the card's
//             quiet line "1 we already have · Review"; the toast's Review → the on-hand sheet (Lemons) → Buy it →
//             Lemons on the list, the line gone. G (Eggs, Butter on hand) + H (Milk, Butter + Sugar on hand) by the
//             bulk card → "Added 2 · 2 we already have"; × on G's line hides it alone; the toast's Review → ONE sheet
//             ("2 meals have"), Butter + Sugar → Done → H's line gone too; still gone after a reload
//   all in   F (Lemons only, on hand) → "Add to list" → nothing added, toast "We already have all 1" (Review), "✓ Everything's in" with Cooked it, on This
//             Week and Home's ON DECK
// Tidy: ⋯ Remove (and take its items off the list) → the app's delete (recipe → Edit → Delete meal); the DB read
// back: no live meal, no open placement, nothing on the list. Flag-on build, signed in; local or `remote`. Needs an
// empty list and an empty This Week in the test house to start.
// SHORT FORM (OP_SHORT=1; the smoke set, SPEC_fast_dev_push, 2026-12-21): "plan" only (a planned meal gets its This Week
// card, nothing on the list, no toast), then the same tidy (meal-auto-add-short).
const lib = require("../lib.js");
const { restFor } = require("./rest.js");
const REMOTE = process.argv[2] === "remote";
const BASE = REMOTE ? lib.DEV_URL : require("./use-local.js").LOCAL_URL;
const HOUSE = process.env.OP_HOUSE || "Cody Test House";
const { sleep, log, connect, firstPage } = lib;

let checks = 0, fails = 0;
const check = (name, ok, detail = "") => { checks++; if (!ok) fails++; log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`); };
const tag = Date.now().toString(36).slice(-4);
const A = `Auto Add ${tag}`;
const B = `Auto Shared ${tag}`;
const C = `Auto Three ${tag} with roasted garlic lemon and thyme`;   // long: Home's swap must cut it
const N = `Auto Empty ${tag}`;
const E = `Auto Review ${tag}`;
const G = `Auto Gee ${tag}`;
const H = `Auto Aitch ${tag}`;
const F = `Auto Allset ${tag}`;
const nav = require("../oneadd-nav.js");
// Screenshots go to the harness's own out/ (gitignored). They used to go to the repo's qa/one-add/, which left 9
// untracked PNGs in the working tree and made the walk die when that folder wasn't there (2026-11-30).
const SHOTS = require("path").join(lib.OUT, "one-add");
require("fs").mkdirSync(SHOTS, { recursive: true });

(async () => {
  const b = await connect(); const p = await firstPage(b);
  await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const { rest } = restFor(p);
  const HH = (await rest("GET", `households?select=id&name=eq.${encodeURIComponent(HOUSE)}&deleted_at=is.null`))[0]?.id;
  const made = [];

  const clearField = (sel) => p.evaluate((sel) => { const i = document.querySelector(sel); if (!i) return; i.focus(); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set; set.call(i, ""); i.dispatchEvent(new Event("input", { bubbles: true })); }, sel);
  const toPlan = async () => { if (!/#\/plan/.test(p.url())) { await p.evaluate(() => { location.hash = "#/plan"; }); await sleep(1800); } };
  const openMeals = async () => {
    if (await p.$(".meals-feeder.open")) return;
    await toPlan();
    await p.waitForSelector('.plan-ctl .hdr-action[aria-label="Add a meal to this week"], .plan-welcome-add', { visible: true, timeout: 15000 });
    await p.evaluate(() => (document.querySelector('.plan-ctl .hdr-action[aria-label="Add a meal to this week"]') || document.querySelector(".plan-welcome-add"))?.click());
    await lib.waitSel(p, ".meals-feeder.open", { visible: true }); await sleep(600);
  };
  const closeMeals = async () => { if (await p.$(".meals-feeder.open")) { await p.evaluate(() => document.querySelector(".meals-feeder .item-search-done").click()); await sleep(300); } };
  // a meal made in the Meals feeder: search → "Create “…” as a new meal" → the ingredients → Save (it goes on This Week)
  const createMeal = async (name, ingredients, onHand = []) => {
    await openMeals();
    await clearField(".meals-feeder .item-search-field input");
    await p.type(".meals-feeder .item-search-field input", name, { delay: 10 }); await sleep(500);
    await p.evaluate(() => document.querySelector(".meals-feeder .meal-create")?.click()); await sleep(900);
    for (const ing of ingredients) {
      await clearField('.modal input.modal-input[placeholder="Search your catalog…"]');
      await p.type('.modal input.modal-input[placeholder="Search your catalog…"]', ing, { delay: 12 }); await sleep(600);
      await p.evaluate((ing) => {
        const row = [...document.querySelectorAll(".modal .add-btn")].map((btn) => ({ btn, name: btn.parentElement?.querySelector("[id^=ing-result-]")?.textContent.trim() })).find((r) => r.name === ing && r.btn.textContent.trim() === "+ Add");
        row?.btn.click();
      }, ing); await sleep(400);
    }
    for (const ing of onHand) {
      await p.evaluate((ing) => {
        const nm = [...document.querySelectorAll(".modal [id^=ing-name-]")].find((e) => e.textContent.trim() === ing);
        if (!nm) return;
        [...document.querySelectorAll(".modal button")].find((bt) => (bt.getAttribute("aria-labelledby") || "").split(" ").includes(nm.id) && bt.textContent.trim() === "I have this")?.click();
      }, ing); await sleep(300);
    }
    await p.evaluate(() => [...document.querySelectorAll(".modal .modal-confirm")].find((e) => /Save Meal/.test(e.textContent))?.click());
    await p.waitForFunction(() => !document.querySelector('.modal input.modal-input[placeholder="Taco Night"]'), { timeout: 15000 }); await sleep(3000);
    made.push(name);
    await clearField(".meals-feeder .item-search-field input"); await sleep(300);
  };
  const listRows = async () => {
    const rows = await rest("GET", `list_items?select=quantity,status,catalog_items(name)&household_id=eq.${HH}&quantity=gt.0&deleted_at=is.null`);
    return Object.fromEntries(rows.filter((r) => r.status !== "bought").map((r) => [r.catalog_items?.name, r.quantity]));
  };
  const weekCard = (name) => p.evaluate((name) => {
    const c = [...document.querySelectorAll(".board-card")].find((e) => e.querySelector(".board-card-title")?.textContent.trim() === name);
    if (!c) return null;
    const mr = c.querySelector(".board-mark-row"), main = c.querySelector(".board-main");
    const last = [...main.children].filter((e) => e.getBoundingClientRect().height > 0).pop();
    return {
      mark: c.querySelector(".board-mark")?.textContent.trim() || null,
      line: c.querySelector(".board-line")?.textContent.trim() || null,
      // the line as read: "M we already have · Review ×" (a flex gap stands in for the spaces)
      note: [...(c.querySelector(".onhand-note")?.children || [])].map((e) => e.textContent.trim()).join(" ") || null,
      buttons: [...c.querySelectorAll(".board-actions > button")].map((x) => x.textContent.trim()).filter((t) => t !== "⋯"),
      actionsRow: !!c.querySelector(".board-actions"), moreInMark: !!(mr && mr.querySelector(".board-more")),
      // the empty band: the card's bottom less the last visible block's bottom (the padding is 8)
      band: Math.round(c.getBoundingClientRect().bottom - last.getBoundingClientRect().bottom),
    };
  }, name);
  const clickCard = (name, sel, text) => p.evaluate((name, sel, text) => {
    const c = [...document.querySelectorAll(".board-card")].find((e) => e.querySelector(".board-card-title")?.textContent.trim() === name);
    const btn = c && [...c.querySelectorAll(sel)].find((x) => !text || x.textContent.trim() === text);
    if (btn) btn.click();
    return !!btn;
  }, name, sel, text);
  const feederCard = (name) => p.evaluate((name) => {
    const c = [...document.querySelectorAll(".meals-feeder .lib-gcard, .meals-feeder .lib-row")].find((e) => (e.querySelector(".lib-gname, .lib-rname")?.textContent || "") === name);
    return c ? { sub: c.querySelector(".lib-onsub")?.textContent || null, tick: !!c.querySelector(".lib-plan.on") } : null;
  }, name);
  const sub = () => p.evaluate(() => { const e = document.querySelector(".meals-feeder .item-search-sub"); return e ? { text: e.textContent.trim(), progress: !!e.querySelector(".feeder-progress svg circle") } : null; });
  // the toast (.op-toast): its text (a confirmation's ✓ aside), its action, its tone (one add: tone-headsup / tone-confirm)
  const toast = () => p.evaluate(() => {
    const d = document.querySelector(".op-toast");
    return d ? { text: d.firstElementChild.textContent.replace(/^✓ /, "").trim(), action: d.querySelector("button")?.textContent.trim() || null, tone: [...d.classList].find((c) => c.startsWith("tone-")) || null } : null;
  });
  const waitToast = async (re, ms = 6000) => {
    const name = `${lib.site()} toast ${re.source}`; ms = lib.funcMs(ms);
    const t0 = Date.now(); let t = null;
    while (Date.now() - t0 < ms) { t = await toast(); if (t && re.test(t.text)) { lib.speed(name, Date.now() - t0); return t; } await sleep(150); }
    return t;
  };
  const clickToastAction = () => p.evaluate(() => { const b = document.querySelector(".op-toast button"); b?.click(); return !!b; });
  const glowCards = () => p.evaluate(() => [...document.querySelectorAll(".board-card.op-arrive")].map((c) => c.querySelector(".board-card-title")?.textContent.trim()));
  const sheet = () => p.evaluate(() => { const m = document.querySelector('[role=dialog][aria-label="Already on hand"]'); return m && { lead: m.querySelector("strong")?.parentElement?.textContent.replace(/\s+/g, " ").trim(), items: [...m.querySelectorAll(".onhand-row")].map((r) => r.firstElementChild.textContent.trim()), confirm: m.querySelector(".modal-confirm")?.textContent.trim() }; });
  const bulk = () => p.evaluate(() => { const c = document.querySelector(".plan-bulk"); return c ? { title: c.querySelector(".plan-bulk-title")?.textContent, sub: c.querySelector(".plan-bulk-sub")?.textContent, chev: !!c.querySelector(".plan-bulk-chev") } : null; });
  // Home's On Deck swap: its label, whether the title is cut (and by an ellipsis), on the primary's line, one line, inside the row
  const deckSwitch = () => p.evaluate(() => {
    const d = document.querySelector('.home section.deck[aria-label="On deck"]');
    const b = d?.querySelector("button.deck-switch"); if (!b) return null;
    const t = b.querySelector(".deck-switch-title"), pr = d.querySelector(".deck-primary");
    const r = b.getBoundingClientRect(), row = d.querySelector(".deck-actions").getBoundingClientRect(), mid = (x) => x.top + x.height / 2;
    return {
      text: b.textContent.replace(/\u00a0/g, " "), title: t?.textContent || null, aria: b.getAttribute("aria-label"),
      cut: !!t && t.scrollWidth > t.clientWidth + 1, ellipsis: t ? getComputedStyle(t).textOverflow : null, shown: t ? Math.round(t.clientWidth) : 0,
      oneLine: r.height <= 46, inRow: r.left >= row.left - 1 && r.right <= row.right + 1,
      primary: pr?.textContent.trim() || null, beside: pr ? Math.abs(mid(pr.getBoundingClientRect()) - mid(r)) < 4 : null,
    };
  });
  const narrowDeck = async (w) => { await p.evaluate((w) => { const a = document.querySelector('.home section.deck[aria-label="On deck"] .deck-actions'); if (a) a.style.width = w; }, w); await sleep(500); };
  const toHome = async () => { await p.evaluate(() => { location.hash = "#/home"; }); await sleep(1800); };
  const hint = () => p.evaluate(() => [...document.querySelectorAll(".plan-prompt")].some((e) => e.textContent.trim() === "Drag meals into the order you want them." && e.getBoundingClientRect().height > 0));
  const unplan = async (name) => {
    await openMeals();
    await clearField(".meals-feeder .item-search-field input");
    await p.type(".meals-feeder .item-search-field input", name, { delay: 10 }); await sleep(500);
    await p.evaluate((name) => [...document.querySelectorAll(".meals-feeder .lib-gcard, .meals-feeder .lib-row")].find((e) => (e.querySelector(".lib-gname, .lib-rname")?.textContent || "") === name)?.querySelector("button.lib-plan.on")?.click(), name);
    await sleep(3500);
    await clearField(".meals-feeder .item-search-field input");
  };
  const reload = async () => { await p.reload({ waitUntil: "networkidle2" }); await sleep(3000); };
  const SHORT = process.env.OP_SHORT === "1";

  try {
    // a clean start: this phone has never seen the test house reordered, nothing reviewed
    await p.goto(BASE + "#/plan", { waitUntil: "networkidle2" });
    await p.evaluate(() => { try { localStorage.removeItem("op_one_add_reordered"); localStorage.removeItem("op_one_add_onhand_seen"); } catch {} });
    await reload();

    // ── plan: on This Week only; nothing on the list ──
    await openMeals();
    let st = await sub();
    check("arrival: \"What sounds good?\" (no counts), Done plain", st?.text === "What sounds good?" && !st.progress && (await p.evaluate(() => document.querySelector(".meals-feeder .item-search-done")?.textContent.trim())) === "Done", JSON.stringify(st));
    await createMeal(A, ["Apples"]);
    st = await sub();
    const fc = await feederCard(A);
    let rows = await listRows();
    check("plan → the list unchanged (no Apples); \"1 meal added\"; the feeder card \"This week\" with the ✓", !rows.Apples && st?.text === "1 meal added" && !!fc && /^This week/.test(fc.sub || "") && fc.tick, JSON.stringify({ rows, st, fc }));
    await closeMeals();
    const g1 = await glowCards();
    await sleep(900);
    let t = await toast();
    check("Done: no toast — the meal's card glows on This Week", JSON.stringify(g1) === JSON.stringify([A]) && !t, JSON.stringify({ g1, t }));
    await sleep(1500);
    rest: {   // the short form (OP_SHORT=1) stops after "plan"
    if (SHORT) { const wa0 = await weekCard(A); check("short form: the planned meal's card is on This Week", !!wa0, JSON.stringify(wa0)); break rest; }
    // ── single: one waiting → no bulk card; its own button ──
    let wa = await weekCard(A);
    check("one meal waiting: no bulk card; its card shows \"Add to list\", no mark", !(await bulk()) && !!wa && !wa.mark && wa.buttons.join() === "Add to list", JSON.stringify({ bulk: await bulk(), wa }));
    await clickCard(A, ".board-lock", "Add to list");
    await sleep(2500);
    t = await toast();
    rows = await listRows();
    wa = await weekCard(A);
    check("\"Add to list\" → Apples on the list; nothing skipped → no toast (the card's mark shows it)", rows.Apples === 1 && !t, JSON.stringify({ rows, t }));
    check("… the teal \"On the list\", ⋯ on the mark's row, no actions row — no empty band under the mark", !!wa && wa.mark === "✓On the list" && wa.moreInMark && !wa.actionsRow && !wa.note && wa.band <= 10, JSON.stringify(wa));
    await sleep(2500);
    await unplan(A);
    rows = await listRows();
    check("un-plan: its own unchecked item (Apples) leaves the list", !rows.Apples, JSON.stringify(rows));
    await closeMeals(); await sleep(2800);

    // ── bulk ──
    // a person adds Carrots (the List feeder, typed, Return) — set-up, so it waits for the row to land (one retry)
    for (let i = 0; i < 2 && !(await listRows()).Carrots; i++) {
      await nav.openFeeder(p, BASE);
      await lib.waitSel(p, ".item-picker .item-search-field input", { visible: true });
      await p.focus(".item-picker .item-search-field input");
      await p.type(".item-picker .item-search-field input", "Carrots", { delay: 12 }); await sleep(900);
      await p.keyboard.press("Enter");
      for (let k = 0; k < 20 && !(await listRows()).Carrots; k++) await sleep(400);
      await nav.closeFeeder(p); await sleep(2800);
    }
    await toPlan();
    await createMeal(B, ["Bananas"]);
    await createMeal(C, ["Apples", "Bananas", "Carrots"]);
    await createMeal(N, []);
    rows = await listRows();
    check("three planned: the list unchanged (Carrots 1, the person's, alone)", JSON.stringify(rows) === JSON.stringify({ Carrots: 1 }), JSON.stringify(rows));
    await closeMeals();
    const g3 = await glowCards();
    await sleep(900);
    t = await toast();
    check("Done: no toast — the 3 planned meals' cards glow", [B, C, N].every((n) => g3.includes(n)) && g3.length === 3 && !t, JSON.stringify({ g3, t }));
    let bk = await bulk();
    check("This Week: the bulk card \"Add ingredients to our list\" · \"2 meals ready to shop for\" (N has no ingredients, not counted), a chevron", !!bk && bk.title === "Add ingredients to our list" && bk.sub === "2 meals ready to shop for" && bk.chev, JSON.stringify(bk));
    const wn = await weekCard(N);
    check("no ingredients: \"No ingredients yet\" + \"Add ingredients\", never \"Add to list\"", !!wn && wn.line === "No ingredients yet" && wn.buttons.join() === "Add ingredients" && !wn.mark, JSON.stringify(wn));
    await clickCard(N, ".board-lock", "Add ingredients"); await sleep(1200);
    const editor = await p.evaluate(() => { const m = [...document.querySelectorAll(".modal")].find((e) => e.querySelector('input.modal-input[placeholder="Taco Night"]')); return m ? { name: m.querySelector('input.modal-input[placeholder="Taco Night"]').value, search: !!m.querySelector('input.modal-input[placeholder="Search your catalog…"]') } : null; });
    check("… \"Add ingredients\" opens the recipe editor on that meal", !!editor && editor.name === N && editor.search, JSON.stringify(editor));
    await p.evaluate(() => [...document.querySelectorAll(".modal button")].find((e) => /^Cancel$/.test(e.textContent.trim()))?.click()); await sleep(900);
    await p.screenshot({ path: SHOTS + "/week-bulk.png" });
    // the drag hint: 3 cards, never reordered
    check("the drag hint shows (3 cards, the household never reordered)", await hint());
    // ── swap: Home's On Deck, B first ("Add to list"), C (long) second ──
    await toHome();
    // CALM HOME (a calm build; SPEC_home_calm Amendment 1 C): no swap button — "Change of plan?" opens the next meal as its
    // own row ("… · Next in your week"), whose tap swaps. Same subject, calm's form; the narrow-row forms don't exist there.
    const calm = await p.evaluate(() => document.querySelector("[data-op-calm-home]")?.getAttribute("data-op-calm-home") === "op-calm-home:on");
    const calmNext = async () => {
      const had = await p.evaluate(() => {
        const link = [...document.querySelectorAll(".home.calm .calm-link")].find((e) => e.textContent.trim() === "Change of plan?");
        if (!link) return false;
        if (link.getAttribute("aria-expanded") !== "true") link.click();
        return true;
      });
      if (!had) return null;
      await sleep(600);   // the choices open on the next render
      return p.evaluate(() => {
      const r = document.querySelector(".home.calm .calm-choices .calm-next");
      return r ? { title: r.querySelector(".calm-next-title")?.textContent.trim(), sub: (r.querySelector(".calm-next-sub, .plan-noshop-next")?.textContent || "").trim(),
        deck: document.querySelector(".home.calm .deck .deck-title")?.textContent.trim() } : { title: null };
      });
    };
    let ds = calm ? null : await deckSwitch();
    if (calm) {
      await sleep(400);
      const n = await calmNext();
      check(`calm Home: "Change of plan?" shows the next meal as its own row — "${C}" whole, "Next in your week"; tonight is ${B}`, !!n && n.title === C && /Next in your week/.test(n.sub) && n.deck === B, JSON.stringify(n));
      await p.screenshot({ path: SHOTS + "/home-swap-long.png" });
    } else {
    check(`Home's swap, long title: "${C} instead" cut with an ellipsis on "Add to list"'s line — one line, inside the card; aria-label "Swap B and C on the plan"`,
      !!ds && ds.primary === "Add to list" && ds.title === C && ds.text === `${C} instead` && ds.cut && ds.ellipsis === "ellipsis" && ds.shown >= 30 && ds.beside && ds.oneLine && ds.inRow && ds.aria === `Swap ${B} and ${C} on the plan`, JSON.stringify(ds));
    await p.screenshot({ path: SHOTS + "/home-swap-long.png" });
    await narrowDeck("150px");
    ds = await deckSwitch();
    check("… the row too narrow for a few letters beside \"Add to list\": \"Swap meals\", the aria-label unchanged", !!ds && ds.text === "Swap meals" && !ds.title && ds.inRow && ds.aria === `Swap ${B} and ${C} on the plan`, JSON.stringify(ds));
    await p.screenshot({ path: SHOTS + "/home-swap-narrow.png" });
    await narrowDeck("");
    ds = await deckSwitch();
    check("… room again: the named form back", !!ds && ds.text === `${C} instead` && ds.cut && ds.beside, JSON.stringify(ds));
    }
    await toPlan();
    await sleep(2500);
    await p.click(".plan-bulk");
    for (let k = 0; k < 30 && (await bulk()); k++) await sleep(300);
    await sleep(1200);
    t = await toast();
    rows = await listRows();
    bk = await bulk();
    const wb = await weekCard(B), wc = await weekCard(C);
    check("one tap: Apples 1, Bananas 2 (B + C), Carrots 2 (the person + C); nothing skipped → no toast", rows.Apples === 1 && rows.Bananas === 2 && rows.Carrots === 2 && !t, JSON.stringify({ rows, t }));
    check("… the bulk card is gone; both cards \"On the list\"", !bk && wb?.mark === "✓On the list" && wc?.mark === "✓On the list", JSON.stringify({ bk, wb, wc }));
    await sleep(2800);
    // the first reorder: Home's swap (cards 1 and 2 trade places)
    await toHome();
    let sw;
    if (calm) {
      await sleep(400);
      const n = await calmNext();
      sw = await p.evaluate(() => { const r = document.querySelector(".home.calm .calm-choices .calm-next"); r?.click(); return !!r; }); await sleep(2500);
      const after = await p.evaluate(() => document.querySelector(".home.calm .deck .deck-title")?.textContent.trim());
      check(`calm Home: the next meal's row swaps — ${C} tonight now (the household's first reorder)`, !!n && n.title === C && sw && after === C, JSON.stringify({ n, after }));
      await p.screenshot({ path: SHOTS + "/home-swap-short.png" });
    } else {
    ds = await deckSwitch();
    check(`Home's swap, B on the list (no primary): "${C} instead" alone on its row, still cut, one line`, !!ds && !ds.primary && ds.text === `${C} instead` && ds.cut && ds.oneLine && ds.inRow, JSON.stringify(ds));
    sw = await p.evaluate(() => { const b = [...document.querySelectorAll(".home button.deck-switch")][0]; b?.click(); return !!b; }); await sleep(2500);
    ds = await deckSwitch();
    check(`… after the swap, a short title: "${B} instead" whole, no ellipsis; aria-label "Swap C and B on the plan"`, !!ds && ds.text === `${B} instead` && !ds.cut && ds.oneLine && ds.aria === `Swap ${C} and ${B} on the plan`, JSON.stringify(ds));
    await p.screenshot({ path: SHOTS + "/home-swap-short.png" });
    }
    await toPlan();
    check("after the first reorder (Home's swap): no drag hint", sw && !(await hint()), JSON.stringify({ sw }));
    await reload();
    check("… still none after a reload", !(await hint()));
    await p.evaluate(() => { try { localStorage.removeItem("op_one_add_reordered"); } catch {} });
    await reload();
    check("… and none with this phone's memory cleared (the board's order says a reorder happened — another phone's too)", !(await hint()));
    await unplan(C);
    rows = await listRows();
    check("un-plan C: only C's own unchecked item leaves — Apples; Bananas (B) and Carrots (the person) stay, at 1", !rows.Apples && rows.Bananas === 1 && rows.Carrots === 1, JSON.stringify(rows));
    await unplan(B); await unplan(N);
    await closeMeals(); await sleep(2800);

    // ── skipped on-hand items are never silent ──
    await createMeal(E, ["Garlic", "Lemons"], ["Lemons"]);
    await closeMeals(); await sleep(2800);
    await clickCard(E, ".board-lock", "Add to list");
    t = await waitToast(/^Added/);
    const we = await weekCard(E);
    rows = await listRows();
    check("one meal: Garlic added, Lemons skipped; toast \"Added 1 · 1 we already have\" with Review", rows.Garlic === 1 && !rows.Lemons && t?.text === "Added 1 · 1 we already have" && t.action === "Review" && t.tone === "tone-headsup", JSON.stringify({ rows, t }));
    check("… the card's quiet line under its mark: \"1 we already have · Review\" (and ×)", !!we && we.mark === "✓On the list" && we.note === "1 we already have · Review ×", JSON.stringify(we));
    await clickToastAction(); await sleep(800);
    let sh = await sheet();
    check("the toast's Review → the on-hand sheet with the skipped item (Lemons), \"Buy it\"", !!sh && JSON.stringify(sh.items) === JSON.stringify(["Lemons"]) && sh.confirm === "Done", JSON.stringify(sh));
    await p.evaluate(() => [...document.querySelectorAll('[role=dialog][aria-label="Already on hand"] .onhand-row button')].find((x) => /^Buy it/.test(x.textContent.trim()))?.click()); await sleep(300);
    await p.evaluate(() => document.querySelector('[role=dialog][aria-label="Already on hand"] .modal-confirm')?.click()); await sleep(3000);
    rows = await listRows();
    check("Buy it → Lemons on the list (Garlic unchanged); the quiet line is gone", rows.Lemons === 1 && rows.Garlic === 1 && !(await weekCard(E))?.note, JSON.stringify({ rows, note: (await weekCard(E))?.note }));
    // two meals by the bulk card → one combined review
    await createMeal(G, ["Eggs", "Butter"], ["Butter"]);
    await createMeal(H, ["Milk", "Butter", "Sugar"], ["Butter", "Sugar"]);
    await closeMeals(); await sleep(2800);
    bk = await bulk();
    check("G + H waiting → the bulk card, \"2 meals ready to shop for\"", bk?.sub === "2 meals ready to shop for", JSON.stringify(bk));
    await p.click(".plan-bulk");
    t = await waitToast(/^Added/, 9000);
    check("bulk: \"Added 2 · 2 we already have\" (Butter, Sugar — one each) with Review", t?.text === "Added 2 · 2 we already have" && t.action === "Review" && t.tone === "tone-headsup", JSON.stringify(t));
    let wg = await weekCard(G), wh = await weekCard(H);
    const notes = { g: wg?.note, h: wh?.note };
    await p.screenshot({ path: SHOTS + "/week-notes.png" });
    await clickCard(G, ".onhand-dismiss"); await sleep(300);
    wg = await weekCard(G); wh = await weekCard(H);
    check("the cards' lines (G 1, H 2); × on G's hides G's alone", notes.g === "1 we already have · Review ×" && notes.h === "2 we already have · Review ×" && !wg?.note && wh?.note === notes.h, JSON.stringify({ notes, after: { g: wg?.note, h: wh?.note } }));
    const clicked = await clickToastAction(); await sleep(800);
    sh = await sheet();
    check("the toast's Review → ONE sheet for both meals (\"2 meals have …\"), Butter + Sugar", clicked && !!sh && /^2 meals have ingredients/.test(sh.lead || "") && JSON.stringify([...sh.items].sort()) === JSON.stringify(["Butter", "Sugar"]), JSON.stringify(sh));
    await p.evaluate(() => document.querySelector('[role=dialog][aria-label="Already on hand"] .modal-confirm')?.click()); await sleep(1500);
    rows = await listRows();
    check("Done (nothing to buy) → nothing added; H's line gone too", !rows.Butter && !rows.Sugar && !(await weekCard(H))?.note && rows.Eggs === 1 && rows.Milk === 1, JSON.stringify({ rows, h: (await weekCard(H))?.note }));
    await reload();
    check("… still gone after a reload (reviewed / dismissed, per placement)", !(await weekCard(G))?.note && !(await weekCard(H))?.note && !(await weekCard(E))?.note);

    // ── all in: nothing to buy → "Everything's in" + Cooked it ──
    await createMeal(F, ["Lemons"], ["Lemons"]);
    await closeMeals(); await sleep(2800);
    const before = await listRows();
    await clickCard(F, ".board-lock", "Add to list");
    t = await waitToast(/^We already have/);
    await sleep(2500);
    const wf = await weekCard(F);
    rows = await listRows();
    check("all on hand: nothing added; \"✓ Everything's in\" with Cooked it; toast \"We already have all 1\" + Review", JSON.stringify(rows) === JSON.stringify(before) && !!wf && wf.mark === "✓Everything's in" && wf.buttons.join() === "Cooked it" && t?.text === "We already have all 1" && t.action === "Review" && t.tone === "tone-headsup", JSON.stringify({ wf, t }));
    }   // rest
  } catch (e) {
    check("the walk ran to the end", false, e.message);
  } finally {
    for (const name of made) {
      try {
        await closeMeals();
        await p.goto(BASE + "#/plan", { waitUntil: "networkidle2" }); await sleep(2000);
        if (await weekCard(name)) {
          await clickCard(name, ".board-more"); await sleep(400);
          await p.evaluate(() => [...document.querySelectorAll(".board-menu button")].find((e) => /^Remove/.test(e.textContent.trim()))?.click()); await sleep(2500);
        }
        await openMeals();
        await clearField(".meals-feeder .item-search-field input");
        await p.type(".meals-feeder .item-search-field input", name, { delay: 10 }); await sleep(500);
        await p.evaluate((name) => [...document.querySelectorAll(".meals-feeder .lib-gcard, .meals-feeder .lib-row")].find((e) => (e.querySelector(".lib-gname, .lib-rname")?.textContent || "") === name)?.querySelector(".lib-gbody, .lib-rbody")?.click(), name);
        await lib.waitSel(p, ".rv-edit", { visible: true }); await p.evaluate(() => document.querySelector(".rv-edit").click()); await sleep(900);
        await p.evaluate(() => [...document.querySelectorAll(".modal button")].find((e) => /^Delete meal$/.test(e.textContent.trim()))?.click()); await sleep(400);
        await p.evaluate(() => [...document.querySelectorAll(".modal button")].find((e) => /Yes, delete meal/.test(e.textContent))?.click()); await sleep(2500);
      } catch (e) { log(`tidy ${name}: ${e.message}`); }
    }
    await closeMeals();
    for (const r of await rest("GET", `list_items?select=catalog_item_id&household_id=eq.${HH}&quantity=gt.0&status=neq.bought&deleted_at=is.null`)) {
      await restFor(p).rpc("remove_list_item", { p_household_id: HH, p_catalog_item_id: r.catalog_item_id }).catch((e) => log(`unlist: ${e.message}`));
    }
    await p.evaluate(() => { try { localStorage.removeItem("op_one_add_reordered"); localStorage.removeItem("op_one_add_onhand_seen"); } catch {} }).catch(() => {});
    const live = await rest("GET", `meals?select=id&household_id=eq.${HH}&deleted_at=is.null`);
    const open = await rest("GET", `meal_placements?select=meal_id&household_id=eq.${HH}&cooked_at=is.null&skipped_at=is.null`);
    const lr = await rest("GET", `list_items?select=id&household_id=eq.${HH}&quantity=gt.0&status=neq.bought&deleted_at=is.null`);
    check(`tidied: no live meal, no open placement, nothing on the list (${made.length} made)`, live.length === 0 && open.length === 0 && lr.length === 0, `meals ${live.length} · open ${open.length} · list ${lr.length}`);
  }
  log(`${checks - fails}/${checks} ${fails ? "FAIL" : "ALL PASS"}`);
  b.disconnect();
})().catch((e) => { console.error(e); process.exit(1); });
