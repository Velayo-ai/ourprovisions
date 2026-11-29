// One add: both View & filter sheets (flag on). No list / grid choice (the toolbar toggles it); the first section is
// one label, ORGANIZE, with By category / A–Z (List) and By type / A–Z (Meals), and picking one applies it. Meals:
// the type chips are the List sheet's aisle chips (cat-pill, glyph + name), with no "All" (none selected = all), a
// tap picks one and a second tap clears it; no Manage section, no "+ New meal". The List sheet keeps Filter and
// Manage. The Meals half fakes the meals + placements READS in this tab (all eight types); any write to those
// tables is aborted, never sent. Flag-on build, signed in; local or `remote`.
// Part C (2026-11-29): no "+ New item" in the List sheet's Manage; both footers — no filter → one Done, a filter →
// Clear + Show N; "Other" is built in: a custom item in Other (made through the List feeder: a nonsense name's guess
// is Other) is never listed under Your categories and has no delete. The item is taken off the list and deleted the
// app's way (delete_custom_catalog_item) at the end, read back.
const lib = require("../lib.js");
const { restFor } = require("./rest.js");
const nav = require("../oneadd-nav.js");
const REMOTE = process.argv[2] === "remote";
const BASE = REMOTE ? lib.DEV_URL : require("./use-local.js").LOCAL_URL;
const { sleep, log, connect, firstPage } = lib;

let checks = 0, fails = 0;
const check = (name, ok, detail = "") => { checks++; if (!ok) fails++; log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`); };

const now = new Date().toISOString();
const OCC = ["dinner", "lunch", "breakfast", "dessert", "drink", "snack", "side", "appetizer"];
const MEALS = Array.from({ length: 8 }, (_, k) => ({
  id: `00000000-0000-4000-8000-0000000002${String(k + 10)}`, name: `Sheet Meal ${k + 1}`, kind: "meal", from_meal_ids: null,
  occasion: [OCC[k]], attribution: null, base_servings: 1, instructions: null, created_by: null, created_at: now, meal_ingredients: [],
}));
async function fakeMeals(p, on) {
  if (!on) { p.removeAllListeners("request"); await p.setRequestInterception(false); return; }
  await p.setRequestInterception(true);
  p.on("request", (r) => {
    const hit = /\/rest\/v1\/(meals|meal_placements)\?/.exec(r.url());
    if (!hit || r.method() === "OPTIONS") return r.continue();
    if (r.method() !== "GET") { log(`aborted a ${r.method()} to ${hit[1]} (faked reads only)`); return r.abort(); }
    r.respond({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(hit[1] === "meals" ? MEALS : []) });
  });
}

const SHEET = '[role=dialog][aria-label="View and filter"]';
const OTHER_ITEM = `Qzxv Harness ${Date.now().toString(36).slice(-4)}`;
const read = (p) => p.evaluate((SHEET) => {
  const d = document.querySelector(SHEET);
  if (!d) return null;
  const txt = d.innerText;
  const lbls = [...d.querySelectorAll(".lib-sheet-lbl")].map((e) => e.textContent.trim());
  const foot = [...d.querySelectorAll(".lib-sheet-btns button")].map((e) => e.textContent.trim());
  const cats = [...d.querySelectorAll('[aria-labelledby="manage-categories"] [role="listitem"]')].map((r) => ({ name: r.querySelector("button span")?.textContent.trim(), del: !!r.querySelector('button[aria-label="Delete this category"]') }));
  const radios = [...d.querySelectorAll("[role=radio]")].map((e) => ({ name: e.querySelector("span")?.textContent.trim() || e.textContent.trim(), on: e.getAttribute("aria-checked") === "true" }));
  const typeChips = [...d.querySelectorAll('[role=group][aria-label="Type"] button')].map((e) => ({ cls: e.className, em: !!e.querySelector(".cat-em"), text: e.textContent.trim(), on: e.getAttribute("aria-pressed") === "true" }));
  const aisle = d.querySelector('[role=group][aria-labelledby="feeder-aisles"] button');
  return { lbls, first: lbls[0] || null, firstShown: d.querySelector(".lib-sheet-lbl") ? getComputedStyle(d.querySelector(".lib-sheet-lbl")).textTransform : null,
    radios, typeChips, aisleCls: aisle ? aisle.className.replace(" on", "") : null,
    layoutChoice: /Show items as|Show meals as|A grid|A list/.test(txt), manage: lbls.includes("Manage"), newMeal: /New meal/.test(txt), all: typeChips.some((c) => c.text === "All"),
    foot, cats, newItem: /New item/.test(txt) };
}, SHEET);

(async () => {
  const b = await connect(); const p = await firstPage(b);
  await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  try {
    // ── Part C set-up: a custom item in "Other" (a nonsense name's guess), through the List feeder ──
    await nav.openFeeder(p, BASE);
    await p.type(".item-picker .item-search-field input", OTHER_ITEM, { delay: 12 }); await sleep(700);
    const guess = await p.evaluate(() => document.querySelector(".item-picker .pick-aisle-pill")?.textContent.replace("▾", "").trim() || null);
    await p.keyboard.press("Enter"); await sleep(2500);
    await nav.closeFeeder(p);
    log(`made "${OTHER_ITEM}" in the guessed aisle ${JSON.stringify(guess)}`);
    // ── the List feeder's sheet ──
    await nav.openFeeder(p, BASE);
    await p.click('.item-picker .pick-tool[aria-label="View and filter"]'); await sleep(700);
    let s = await read(p);
    check("List: no list / grid choice (\"Show items as\" gone)", !!s && !s.layoutChoice, JSON.stringify(s && s.lbls));
    check("List: the first section is one label, ORGANIZE — By category / A–Z", !!s && s.first === "Organize" && s.firstShown === "uppercase" && JSON.stringify(s.radios.map((r) => r.name)) === JSON.stringify(["By category", "A–Z"]), JSON.stringify(s && { first: s.first, radios: s.radios }));
    check("List: then Filter and Manage, as before", !!s && JSON.stringify(s.lbls.filter((l) => ["Organize", "Filter", "Manage"].includes(l))) === JSON.stringify(["Organize", "Filter", "Manage"]), JSON.stringify(s && s.lbls));
    check("List (C8): no \"+ New item\" in Manage — creating lives in the picker", !!s && !s.newItem, JSON.stringify(s && s.lbls));
    check("List (C9): no filter on → one \"Done\", no Clear", !!s && JSON.stringify(s.foot) === JSON.stringify(["Done"]), JSON.stringify(s && s.foot));
    await p.evaluate((SHEET) => document.querySelector(`${SHEET} [role=group][aria-labelledby="feeder-aisles"] button`)?.click(), SHEET); await sleep(400);
    const sf = await read(p);
    check("List (C9): an aisle on → \"Clear\" + \"Show N items\"", !!sf && sf.foot.length === 2 && sf.foot[0] === "Clear" && /^Show \d+ items?$/.test(sf.foot[1]), JSON.stringify(sf && sf.foot));
    await p.evaluate((SHEET) => [...document.querySelectorAll(`${SHEET} .lib-sheet-btns button`)].find((b) => b.textContent.trim() === "Clear")?.click(), SHEET); await sleep(400);
    check("List (C9): Clear → back to one \"Done\"", JSON.stringify((await read(p))?.foot) === JSON.stringify(["Done"]), JSON.stringify((await read(p))?.foot));
    check("List (C10): \"Other\" (an item lives in it) is not under Your categories, so it has no delete", !!s && !s.cats.some((c) => /^other$/i.test(c.name || "")) && guess === "Other", JSON.stringify({ cats: s && s.cats, guess }));
    await p.evaluate((SHEET) => [...document.querySelectorAll(`${SHEET} [role=radio]`)].find((e) => /^A–Z/.test(e.textContent.trim()))?.click(), SHEET); await sleep(400);
    s = await read(p);
    const listAisleCls = s && s.aisleCls;
    check("List: A–Z picked applies at once", !!s && s.radios.find((r) => r.name === "A–Z")?.on === true, JSON.stringify(s && s.radios));
    await p.evaluate((SHEET) => [...document.querySelectorAll(`${SHEET} [role=radio]`)].find((e) => /^By category/.test(e.textContent.trim()))?.click(), SHEET); await sleep(400);
    await p.evaluate((SHEET) => document.querySelector(`${SHEET} .lib-show`)?.click(), SHEET); await sleep(600);
    await nav.closeFeeder(p);

    // ── the Meals feeder's sheet (faked reads) ──
    await fakeMeals(p, true);
    await p.goto(BASE + "#/plan", { waitUntil: "networkidle2" }); await sleep(2500);
    await p.evaluate(() => (document.querySelector('.plan-ctl .hdr-action[aria-label="Add a meal to this week"]') || document.querySelector(".plan-welcome-add"))?.click());
    await p.waitForSelector(".meals-feeder.open", { visible: true, timeout: 10000 }); await sleep(800);
    await p.evaluate(() => document.querySelector('.meals-feeder .pick-tool[aria-label^="View and filter"]')?.click()); await sleep(700);
    s = await read(p);
    check("Meals: no list / grid choice", !!s && !s.layoutChoice, JSON.stringify(s && s.lbls));
    check("Meals: the first section is one label, ORGANIZE — By type / A–Z", !!s && s.first === "Organize" && s.firstShown === "uppercase" && JSON.stringify(s.radios.map((r) => r.name)) === JSON.stringify(["By type", "A–Z"]), JSON.stringify(s && { first: s.first, radios: s.radios }));
    check("Meals: no Manage section, no \"+ New meal\"", !!s && !s.manage && !s.newMeal, JSON.stringify(s && s.lbls));
    check("Meals (C9): no filter on → one \"Done\", no Clear", JSON.stringify(s?.foot) === JSON.stringify(["Done"]), JSON.stringify(s && s.foot));
    check("Meals: the type chips are the List sheet's aisle chips (cat-pill, glyph + name), one per type, no \"All\", none selected",
      !!s && s.typeChips.length === OCC.length && !s.all && s.typeChips.every((c) => c.cls === listAisleCls && c.em && !c.on), JSON.stringify(s && { chips: s.typeChips.map((c) => `${c.cls}|${c.text}|${c.on}`), listAisle: listAisleCls }));
    const count = () => p.evaluate((SHEET) => parseInt(document.querySelector(`${SHEET} .lib-show`)?.textContent.replace(/\D+/g, "") || "NaN", 10), SHEET);
    const all = OCC.length;   // no filter on: the footer is Done (C9), so the whole library is the count
    await p.evaluate((SHEET) => [...document.querySelectorAll(`${SHEET} [role=group][aria-label="Type"] button`)].find((e) => /Lunch/.test(e.textContent))?.click(), SHEET); await sleep(300);
    s = await read(p);
    const one = await count();
    check("Meals (C9): a type on → \"Clear\" + \"Show 1 meal\"", JSON.stringify(s?.foot) === JSON.stringify(["Clear", "Show 1 meal"]), JSON.stringify(s && s.foot));
    check("Meals: a tap picks one type (Lunch on, Show counts its meals)", !!s && s.typeChips.filter((c) => c.on).map((c) => c.text.replace(/^[^A-Za-z]+/, "")).join() === "Lunch" && one === 1 && all === OCC.length, JSON.stringify({ on: s && s.typeChips.filter((c) => c.on).map((c) => c.text), all, one }));
    await p.evaluate((SHEET) => [...document.querySelectorAll(`${SHEET} [role=group][aria-label="Type"] button`)].find((e) => /Lunch/.test(e.textContent))?.click(), SHEET); await sleep(300);
    s = await read(p);
    check("Meals: a second tap clears it — none selected is all (the footer is Done again)", !!s && !s.typeChips.some((c) => c.on) && JSON.stringify(s.foot) === JSON.stringify(["Done"]), JSON.stringify(s && { on: s.typeChips.filter((c) => c.on), foot: s.foot }));
    await p.evaluate(() => document.querySelector(".modal-overlay")?.click()); await sleep(500);
    await p.evaluate(() => document.querySelector(".meals-feeder .item-search-done")?.click()); await sleep(600);
  } catch (e) {
    check("the walk ran to the end", false, e.message);
  } finally {
    await fakeMeals(p, false).catch(() => {});
    try {
      const { rest, rpc } = restFor(p);
      const HH = (await rest("GET", `households?select=id&name=eq.${encodeURIComponent(process.env.OP_HOUSE || "Cody Test House")}&deleted_at=is.null`))[0]?.id;
      for (const r of await rest("GET", `catalog_items?select=id,name&household_id=eq.${HH}&name=eq.${encodeURIComponent(OTHER_ITEM)}&deleted_at=is.null`)) {
        await rpc("remove_list_item", { p_household_id: HH, p_catalog_item_id: r.id }).catch(() => {});
        await rpc("delete_custom_catalog_item", { p_household_id: HH, p_catalog_item_id: r.id }).catch((e) => log(`delete: ${e.message}`));
      }
      const left = await rest("GET", `catalog_items?select=id&household_id=eq.${HH}&name=eq.${encodeURIComponent(OTHER_ITEM)}&deleted_at=is.null`);
      check(`tidied: "${OTHER_ITEM}" deleted the app's way (read back)`, left.length === 0, `left ${left.length}`);
    } catch (e) { check("the tidy ran", false, e.message); }
    await p.goto(BASE + "#/home", { waitUntil: "networkidle2" }).catch(() => {});
  }
  log(`${checks - fails}/${checks} ${fails ? "FAIL" : "ALL PASS"}`);
  b.disconnect();
})().catch((e) => { console.error(e); process.exit(1); });
