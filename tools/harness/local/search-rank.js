// One add: the feeders' search (flag on) — a name matches when the typed text starts one of its words; ranked: an
// exact name, then names that start with the text, then names where a later word does (A–Z within each); a match
// inside a word doesn't show.
//   list   the List feeder: every item it lists (no text) is read from the feeder itself; for each query the shown
//          results must be exactly the expected set, in the expected order (the rule re-stated here, independently).
//          At least one query must have a mid-word name in the catalog that stays out.
//   meals  four meals made through the Meals feeder (no ingredients, so nothing goes on the list): "Oat Bake",
//          "Oatmeal Cookies", "Big Oat Bowl", "Goat Stew" (+ a tag) → "oa" shows Oat Bake, Oatmeal Cookies, Big Oat
//          Bowl in that order and not Goat Stew; "cook" → Oatmeal Cookies; "bowl" → Big Oat Bowl.
//   layout the Meals feeder: the rail is gone while typing and back when cleared; the one-line "Create “…” as a
//          new meal" row comes after the matches, and not at all for an exact name; the placeholder "Type a meal
//          to add" fits at 320 wide.
// Tidy: ⋯ Remove → the app's delete (recipe → Edit → Delete meal); the DB read back. Flag-on build, signed in;
// local or `remote`. Writes only through the app.
const lib = require("../lib.js");
const nav = require("../oneadd-nav.js");
const { restFor } = require("./rest.js");
const REMOTE = process.argv[2] === "remote";
const BASE = REMOTE ? lib.DEV_URL : require("./use-local.js").LOCAL_URL;
const HOUSE = process.env.OP_HOUSE || "Cody Test House";
const { sleep, log, connect, firstPage } = lib;

let checks = 0, fails = 0;
const check = (name, ok, detail = "") => { checks++; if (!ok) fails++; log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`); };
let tag = Date.now().toString(36).slice(-4);
while (/^(oa|co|bo)/.test(tag)) tag = Math.random().toString(36).slice(2, 6);
const M = { bake: `Oat Bake ${tag}`, cookies: `Oatmeal Cookies ${tag}`, bowl: `Big Oat Bowl ${tag}`, goat: `Goat Stew ${tag}` };

// the rule, re-stated for the check (not imported from the app)
const norm = (s) => String(s || "").toLowerCase().replace(/['’]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const tier = (name, q) => { const n = norm(name), t = norm(q); if (!t) return null; if (n === t) return 0; if (n.startsWith(t)) return 1; return n.includes(" " + t) ? 2 : null; };
const expected = (names, q) => names.map((n) => ({ n, r: tier(n, q) })).filter((x) => x.r !== null).sort((a, b) => a.r - b.r || a.n.localeCompare(b.n)).map((x) => x.n);

(async () => {
  const b = await connect(); const p = await firstPage(b);
  await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const { rest } = restFor(p);
  const HH = (await rest("GET", `households?select=id&name=eq.${encodeURIComponent(HOUSE)}&deleted_at=is.null`))[0]?.id;
  const made = [];
  const setField = (sel, v) => p.evaluate((sel, v) => { const i = document.querySelector(sel); if (!i) return; i.focus(); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set; set.call(i, v); i.dispatchEvent(new Event("input", { bubbles: true })); }, sel, v);
  const LIST_IN = ".item-picker .item-search-field input";
  const MEAL_IN = ".meals-feeder .item-search-field input";
  const openMeals = async () => {
    if (await p.$(".meals-feeder.open")) return;
    if (!/#\/plan/.test(p.url())) { await p.goto(BASE + "#/plan", { waitUntil: "networkidle2" }); await sleep(2500); }
    await p.waitForSelector('.plan-ctl .hdr-action[aria-label="Add a meal to this week"], .plan-welcome-add', { visible: true, timeout: 15000 });
    await p.evaluate(() => (document.querySelector('.plan-ctl .hdr-action[aria-label="Add a meal to this week"]') || document.querySelector(".plan-welcome-add"))?.click());
    await lib.waitSel(p, ".meals-feeder.open", { visible: true }); await sleep(600);
  };
  const closeMeals = async () => { if (await p.$(".meals-feeder.open")) { await p.evaluate(() => document.querySelector(".meals-feeder .item-search-done").click()); await sleep(1200); } };
  const mealNames = () => p.evaluate(() => [...document.querySelectorAll(".meals-feeder .lib-gcard, .meals-feeder .lib-row")].map((e) => (e.querySelector(".lib-gname, .lib-rname")?.textContent || "").trim()));
  const createMeal = async (name) => {
    await openMeals();
    await setField(MEAL_IN, ""); await p.type(MEAL_IN, name, { delay: 8 }); await sleep(500);
    await p.evaluate(() => document.querySelector(".meals-feeder .meal-create")?.click()); await sleep(900);
    await p.evaluate(() => [...document.querySelectorAll(".modal .modal-confirm")].find((e) => /Save Meal/.test(e.textContent))?.click());
    await p.waitForFunction(() => !document.querySelector('.modal input.modal-input[placeholder="Taco Night"]'), { timeout: 15000 }); await sleep(2500);
    made.push(name);
  };

  try {
    // ── the List feeder, on the household's own catalog ──
    await nav.openFeeder(p, BASE);
    const all = [...new Set(await p.evaluate(() => [...document.querySelectorAll(".item-picker .pick-group .pick-row .pick-name")]
      .map((e) => e.textContent.replace(/^★\s*/, "").replace(/, on the list$/, "").trim()).filter(Boolean)))];
    check("the List feeder lists the catalog with no text", all.length > 20, `${all.length} names`);
    let midWordSeen = false;
    for (const q of ["oa", "ch", "to", "sa", "gr", "green b", "pe"]) {
      await setField(LIST_IN, q); await sleep(700);
      const got = await p.evaluate(() => [...document.querySelectorAll(".item-picker .pick-row:not(.pick-add-new) .pick-name")].map((e) => e.textContent.replace(/^★\s*/, "").replace(/, on the list$/, "").trim()));
      const want = expected(all, q);
      const mid = all.filter((n) => tier(n, q) === null && norm(n).includes(norm(q)));
      if (mid.length) midWordSeen = true;
      check(`List "${q}": ${want.length} shown, ranked; mid-word names out`, JSON.stringify(got) === JSON.stringify(want) && !got.some((n) => mid.includes(n)),
        `shown ${JSON.stringify(got.slice(0, 8))}${got.length > 8 ? "…" : ""} · mid-word out ${JSON.stringify(mid.slice(0, 4))}`);
    }
    check("at least one query had a mid-word name in the catalog (kept out)", midWordSeen);
    await setField(LIST_IN, ""); await nav.closeFeeder(p);

    // ── the Meals feeder ──
    await p.goto(BASE + "#/plan", { waitUntil: "networkidle2" }); await sleep(2500);
    for (const name of [M.goat, M.bowl, M.cookies, M.bake]) await createMeal(name);
    await openMeals();
    await setField(MEAL_IN, "oa"); await sleep(700);
    let got = (await mealNames()).filter((n) => n.endsWith(tag));
    check(`Meals "oa": Oat Bake, Oatmeal Cookies, Big Oat Bowl — not Goat Stew`, JSON.stringify(got) === JSON.stringify([M.bake, M.cookies, M.bowl]), JSON.stringify(got));
    await setField(MEAL_IN, "cook"); await sleep(700);
    got = (await mealNames()).filter((n) => n.endsWith(tag));
    check(`Meals "cook": Oatmeal Cookies (a later word)`, JSON.stringify(got) === JSON.stringify([M.cookies]), JSON.stringify(got));
    await setField(MEAL_IN, "bowl"); await sleep(700);
    got = (await mealNames()).filter((n) => n.endsWith(tag));
    check(`Meals "bowl": Big Oat Bowl`, JSON.stringify(got) === JSON.stringify([M.bowl]), JSON.stringify(got));
    const layout = () => p.evaluate(() => {
      const cards = [...document.querySelectorAll(".meals-feeder .lib-gcard, .meals-feeder .lib-row")];
      const cr = document.querySelector(".meals-feeder .meal-create");
      const last = cards[cards.length - 1];
      const nm = cr?.querySelector(".pick-name");
      return { rail: !!document.querySelector(".meals-feeder .feeder-rail"), cards: cards.length, create: cr ? cr.textContent.replace(/\s+/g, " ").trim() : null,
        afterMatches: !!cr && (!last || !!(last.compareDocumentPosition(cr) & Node.DOCUMENT_POSITION_FOLLOWING)),
        oneLine: !!nm && nm.getBoundingClientRect().height < parseFloat(getComputedStyle(nm).fontSize) * 2 && nm.scrollWidth <= nm.clientWidth + 1 };
    });
    await setField(MEAL_IN, "oa"); await sleep(700);
    let lay = await layout();
    check(`Meals "oa": the rail is gone while typing; "Create “oa” as a new meal" after the matches, one line`, !lay.rail && lay.cards >= 3 && lay.create === "Create “oa” as a new meal" && lay.afterMatches && lay.oneLine, JSON.stringify(lay));
    await setField(MEAL_IN, M.bake.toLowerCase()); await sleep(700);
    got = (await mealNames()).filter((n) => n.endsWith(tag));
    lay = await layout();
    check(`Meals exact "${M.bake.toLowerCase()}": that meal first, no create row`, got[0] === M.bake && lay.create === null, JSON.stringify({ got, lay }));
    await setField(MEAL_IN, ""); await sleep(600);
    lay = await layout();
    check("Meals: the field cleared, the rail is back", lay.rail, JSON.stringify(lay));
    await p.setViewport({ width: 320, height: 700, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); await sleep(1500);
    const fit = await lib.placeholderFit(p, MEAL_IN);
    check("Meals at 320 wide: \"Type a meal to add\" fits the field, untruncated", fit.ph === "Type a meal to add" && fit.w <= fit.avail, JSON.stringify(fit));
    await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); await sleep(400);
  } catch (e) {
    check("the walk ran to the end", false, e.message);
  } finally {
    for (const name of made) {
      try {
        await closeMeals();
        await p.goto(BASE + "#/plan", { waitUntil: "networkidle2" }); await sleep(2000);
        const has = await p.evaluate((name) => !![...document.querySelectorAll(".board-card")].find((e) => e.querySelector(".board-card-title")?.textContent.trim() === name), name);
        if (has) {
          await p.evaluate((name) => [...document.querySelectorAll(".board-card")].find((e) => e.querySelector(".board-card-title")?.textContent.trim() === name)?.querySelector(".board-more")?.click(), name); await sleep(400);
          await p.evaluate(() => [...document.querySelectorAll(".board-menu button")].find((e) => /^Remove/.test(e.textContent.trim()))?.click()); await sleep(2500);
        }
        await openMeals();
        await setField(MEAL_IN, ""); await p.type(MEAL_IN, name, { delay: 8 }); await sleep(500);
        await p.evaluate((name) => [...document.querySelectorAll(".meals-feeder .lib-gcard, .meals-feeder .lib-row")].find((e) => (e.querySelector(".lib-gname, .lib-rname")?.textContent || "") === name)?.querySelector(".lib-gbody, .lib-rbody")?.click(), name);
        await lib.waitSel(p, ".rv-edit", { visible: true }); await p.evaluate(() => document.querySelector(".rv-edit").click()); await sleep(900);
        await p.evaluate(() => [...document.querySelectorAll(".modal button")].find((e) => /^Delete meal$/.test(e.textContent.trim()))?.click()); await sleep(400);
        await p.evaluate(() => [...document.querySelectorAll(".modal button")].find((e) => /Yes, delete meal/.test(e.textContent))?.click()); await sleep(2500);
      } catch (e) { log(`tidy ${name}: ${e.message}`); }
    }
    await closeMeals();
    const live = await rest("GET", `meals?select=id&household_id=eq.${HH}&deleted_at=is.null`);
    const open = await rest("GET", `meal_placements?select=meal_id&household_id=eq.${HH}&cooked_at=is.null&skipped_at=is.null`);
    const lr = await rest("GET", `list_items?select=id&household_id=eq.${HH}&quantity=gt.0&status=neq.bought&deleted_at=is.null`);
    check(`tidied: no live meal, no open placement, nothing on the list (${made.length} made)`, live.length === 0 && open.length === 0 && lr.length === 0, `meals ${live.length} · open ${open.length} · list ${lr.length}`);
  }
  log(`${checks - fails}/${checks} ${fails ? "FAIL" : "ALL PASS"}`);
  b.disconnect();
})().catch((e) => { console.error(e); process.exit(1); });
