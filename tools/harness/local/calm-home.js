// calm-home.js — CALM HOME (SPEC_home_calm, prompt cd20625, 2026-12-22): a calm-on build only (REACT_APP_FEATURE_CALM_HOME=on,
// with Events and one add, as the exp/calm-home preview). Phone view 390×844, signed in as a harness house's user; it
// checks each state and saves a screenshot of it to out/calm/ (full page, 390 wide):
//   new       an empty list, nothing planned, no event: "Let's build our list." with the one filled button, "+ Add a meal",
//             "Invite your household" (solo house); no "Coming up"
//   prices    prices off (the device default): the count, no budget line; then prices on for the rest
//   both      six items, all priced, goal $150: "6 things to get", "~$… of $150" / "$… to spare"; a meal on deck tonight,
//             its ingredients on the list ("Ingredients are on the list"); an event in 5 days with 3 items: "Coming up",
//             its name, "IN 5 DAYS · <WEEKDAY>, <MON> <D>" in caps; the order Shopping list → Coming up → On deck tonight
//   Q3        "Eating out instead? →" opens the hold-a-night choices (aria-expanded), and closes them again
//   pill      the List's event pill picked, then Home: the numbers don't change (Home is the All view, not the pill)
//   over      goal $25: "~$… of $25" and "$… over"
//   neither   the event deleted and the meal skipped: no "Coming up"; On deck tonight's empty state
//   prefs     Profile → "Display": Text size, then Lettering (4 choices, each in its own hand, one on), then "Shopping"
//             with Show prices; Print chosen changes the label face; Ballpoint put back
// Tidy: the event deleted, the meal deleted and its placement closed, the list emptied, the goal as found, Lettering as
// found. Run it after a reset (OP_RESET=… runwalk.sh) or `node local/reset-state.js` with the same env, under the lock.
//   OP_LOCAL_PORT=3010 OP_HOUSE="Harness B" node local/calm-home.js
const fs = require("fs");
const path = require("path");
const lib = require("../lib.js");
const { restFor } = require("./rest.js");
const REMOTE = process.argv[2] === "remote";
const BASE = REMOTE ? (process.env.OP_BASE_URL || lib.DEV_URL) : require("./use-local.js").LOCAL_URL;
const HOUSE = process.env.OP_HOUSE || "Harness B";
const SHOTS = path.join(lib.OUT, "calm");
const { sleep, log, connect, firstPage } = lib;

let checks = 0, fails = 0;
const check = (name, ok, detail = "") => { checks++; if (!ok) fails++; log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`); };
const ITEMS = [["Carrots", 2.49], ["Apples", 4.99], ["Bananas", 1.89], ["Eggs", 5.49], ["Bread", 3.99], ["Butter", 6.29]];
const MEAL_ITEMS = ["Chicken breast", "Lemons"];
const EVENT_ITEMS = ["Paper towels", "Sparkling water", "Orange juice"];
const plus = (d) => { const t = new Date(); t.setDate(t.getDate() + d); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`; };

(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  const b = await connect(); const p = await firstPage(b);
  await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const home = async () => { await p.goto(`${BASE}?calm=${Date.now()}#/home`, { waitUntil: "networkidle2" }); await sleep(3500); };
  // the whole page in one picture, the nav at its foot where a person sees it: the viewport made as tall as the page
  const shot = async (name) => {
    await p.evaluate(() => window.scrollTo(0, 0)); await p.evaluate(() => document.fonts.ready); await sleep(300);
    const h = await p.evaluate(() => Math.max(844, document.documentElement.scrollHeight, document.body.scrollHeight));
    await p.setViewport({ width: 390, height: h, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); await sleep(700);
    await p.screenshot({ path: path.join(SHOTS, `${name}.png`) });
    await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); await sleep(300);
    log(`SHOT  ${path.join(SHOTS, name + ".png")}`);
  };
  // Home as a person reads it: the sections in order, each one's label and lines
  const read = () => p.evaluate(() => {
    const h = document.querySelector(".home.calm");
    if (!h) return null;
    const t = (e) => (e?.textContent || "").replace(/\s+/g, " ").trim();
    const secs = [...h.querySelectorAll(".calm-sec")].map((s) => ({ label: t(s.querySelector(".calm-label")), text: t(s),
      links: [...s.querySelectorAll(".calm-link")].map(t), fill: [...s.querySelectorAll(".calm-fill")].map(t) }));
    return { greeting: t(h.querySelector(".home-greeting")), secs,
      date: t(h.querySelector(".calm-date") || h.querySelector(".home-date")),
      budget: t(h.querySelector(".calm-budget")), fills: h.querySelectorAll(".calm-fill").length };
  });
  const sec = (r, label) => r && r.secs.find((s) => s.label === label);
  const { rest, rpc } = restFor(p);
  let HH, goal0, eventId = null, mealId = null, letter0 = null, prices0 = null;
  const cids = {};
  try {
    await home();
    check("a calm-on build (data-op-calm-home = op-calm-home:on)", await p.evaluate(() => document.querySelector("[data-op-calm-home]")?.getAttribute("data-op-calm-home") === "op-calm-home:on"));
    const hh = (await rest("GET", `households?select=id,budget_goal&name=eq.${encodeURIComponent(HOUSE)}&deleted_at=is.null`))[0];
    if (!hh) throw new Error(`no household "${HOUSE}"`);
    HH = hh.id; goal0 = hh.budget_goal;
    letter0 = await p.evaluate(() => localStorage.getItem("op_lettering"));
    prices0 = await p.evaluate(() => localStorage.getItem("op_showPrices"));
    const names = [...ITEMS.map((i) => i[0]), ...MEAL_ITEMS, ...EVENT_ITEMS];
    const rows = await rest("GET", `catalog_items?select=id,name&is_global=eq.true&deleted_at=is.null&name=in.(${names.map((n) => `"${n}"`).join(",")})`);
    for (const r of rows) cids[r.name] = cids[r.name] || r.id;
    const missing = names.filter((n) => !cids[n]);
    if (missing.length) log(`NOTE  no seed item named ${missing.join(", ")} — left out`);

    // ── new: empty list, nothing planned, no event ──
    let r = await read();
    const L = sec(r, "Shopping list");
    check("new: \"Shopping list\" / \"Let's build our list.\" with ONE filled button, \"+ Add items\"", !!L && /Let's build our list\./.test(L.text) && r.fills === 1 && L.fill[0] === "+ Add items", JSON.stringify(L));
    check("new: \"Invite your household\" (a solo house; it opens today's invite share)", !!L && L.links.some((x) => /^Invite your household/.test(x)), JSON.stringify(L && L.links));
    check("new: no \"Coming up\" with no event", !sec(r, "Coming up"));
    const D0 = sec(r, "On deck tonight");
    check("new: \"On deck tonight\" — \"Choose a meal and what it needs goes on the list.\" + \"+ Add a meal\"", !!D0 && /Choose a meal and what it needs goes on the list\./.test(D0.text) && /\+ Add a meal/.test(D0.text), JSON.stringify(D0));
    await shot("calm-new-household");

    // ── both: priced items + goal, a meal on deck (on the list), an event in 5 days ──
    for (const [n, price] of ITEMS) if (cids[n]) {
      await rpc("adjust_list_item_quantity", { p_household_id: HH, p_catalog_item_id: cids[n], p_delta: 1, p_price_per_unit: price });
      await rest("PATCH", `list_items?household_id=eq.${HH}&catalog_item_id=eq.${cids[n]}`, { price_per_unit: price });   // the List's price (budget-goal's way)
    }
    await rest("PATCH", `households?id=eq.${HH}`, { budget_goal: 150 });
    const me = (await rest("GET", `household_members?select=user_id&household_id=eq.${HH}`))[0]?.user_id || null;
    const meal = (await rest("POST", "meals", { household_id: HH, name: "Lemon Chicken", base_servings: 1, created_by: me }))[0];
    mealId = meal.id;
    for (const n of MEAL_ITEMS) if (cids[n]) await rest("POST", "meal_ingredients", { meal_id: mealId, catalog_item_id: cids[n], quantity_per_serving: 1 });
    const now = new Date().toISOString();
    await rest("POST", "meal_placements?on_conflict=household_id,meal_id", { household_id: HH, meal_id: mealId, sort_order: 0, ready_at: null, cooked_at: null, skipped_at: null, planned_at: now, updated_at: now, updated_by: me }, "resolution=merge-duplicates,return=representation");
    await rpc("add_meal_to_list", { p_meal_id: mealId, p_servings: 1 });
    for (const [n, price] of [["Chicken breast", 8.99], ["Lemons", 0.79]]) if (cids[n]) await rest("PATCH", `list_items?household_id=eq.${HH}&catalog_item_id=eq.${cids[n]}`, { price_per_unit: price });
    eventId = await rpc("create_event", { p_name: "Holiday dinner", p_starts_on: plus(5), p_ends_on: plus(5), p_host_household_id: HH });
    for (const n of EVENT_ITEMS) if (cids[n]) {
      await rpc("adjust_list_item_quantity", { p_household_id: eventId, p_catalog_item_id: cids[n], p_delta: 1, p_price_per_unit: null });
      await rest("PATCH", `list_items?household_id=eq.${eventId}&catalog_item_id=eq.${cids[n]}`, { price_per_unit: 3.49 });
    }
    // prices off (this device's default): the list keeps its count and no budget line shows (spec V2: prices off → absent)
    await p.evaluate(() => localStorage.setItem("op_showPrices", "false"));
    await home(); await sleep(1500);
    r = await read();
    check("prices off: no budget line, the count still shows", !r.budget && /things? to get/.test(sec(r, "Shopping list")?.text || ""), JSON.stringify({ budget: r.budget, list: sec(r, "Shopping list")?.text }));
    await p.evaluate(() => localStorage.setItem("op_showPrices", "true"));
    await home(); await sleep(1500);
    r = await read();
    const order = r ? r.secs.map((s) => s.label) : [];
    check("both: the order Shopping list → Coming up → On deck tonight", JSON.stringify(order) === JSON.stringify(["Shopping list", "Coming up", "On deck tonight"]), JSON.stringify(order));
    const homeN = ITEMS.filter(([n]) => cids[n]).length + MEAL_ITEMS.filter((n) => cids[n]).length;
    const L2 = sec(r, "Shopping list");
    const nShown = L2 && Number((L2.text.match(/(\d+) things? to get/) || [])[1]);
    check(`both: the list's count is the All view (home ${homeN} + the hosted event's ${EVENT_ITEMS.filter((n) => cids[n]).length})`, nShown === homeN + EVENT_ITEMS.filter((n) => cids[n]).length, L2 && L2.text);
    check("both: every item priced — \"~$… of $150 · $… to spare\"", /^~\$[\d.]+ of \$150 · \$[\d.]+ to spare$/.test(r.budget), r.budget);
    const E = sec(r, "Coming up");
    check("both: \"Coming up\" — the event's name and \"IN 5 DAYS · <WEEKDAY>, <MON> <D>\" in caps", !!E && /Holiday dinner/.test(E.text) && /IN 5 DAYS · [A-Z]+DAY, [A-Z]{3} \d{1,2}/.test(E.text), E && E.text);
    const D1 = sec(r, "On deck tonight");
    check("both: \"On deck tonight\" — Lemon Chicken, \"Ingredients are on the list\", \"Eating out instead?\"", !!D1 && /Lemon Chicken/.test(D1.text) && /Ingredients are on the list/.test(D1.text) && D1.links.some((x) => /^Eating out instead\?/.test(x)), D1 && D1.text);
    check("both: no \"{member}'s pick\" line (the data holds no picker, Q2)", !/'s pick/.test(r.secs.map((s) => s.text).join(" ")));
    // the spec (V2): Home's figure is exactly the List's line on the All pill, "~" included
    await p.evaluate(() => { location.hash = "#/shop"; }); await sleep(2500);
    await p.evaluate(() => document.querySelector('.op-list-filter button[data-filter="all"]')?.click()); await sleep(800);
    const listAmt = await p.evaluate(() => (document.querySelector(".budget-line .bl-left b, .budget-line .bl-total")?.textContent || document.querySelector(".budget-line")?.textContent || "").replace(/\s+/g, " ").trim());
    await p.evaluate(() => { location.hash = "#/home"; }); await sleep(2500);
    const homeAmt = await p.evaluate(() => document.querySelector(".home.calm .calm-budget b")?.textContent.trim() || "");
    check("both: Home's amount is the List's (All pill), \"~\" included", !!homeAmt && homeAmt.startsWith("~$") && listAmt.includes(homeAmt), JSON.stringify({ homeAmt, listAmt }));
    await shot("calm-meal-and-event");

    // ── Q3: Eating out instead? → the hold-a-night choices ──
    const toggle = () => p.evaluate(() => { const bt = [...document.querySelectorAll(".home.calm .calm-link")].find((e) => /^Eating out instead\?/.test(e.textContent.trim())); bt?.click(); return bt ? bt.getAttribute("aria-expanded") : null; });
    await toggle(); await sleep(600);
    const open = await p.evaluate(() => { const bt = [...document.querySelectorAll(".home.calm .calm-link")].find((e) => /^Eating out instead\?/.test(e.textContent.trim())); const hn = document.querySelector(".home.calm .hold-night"); return { expanded: bt?.getAttribute("aria-expanded"), choices: hn ? [...hn.querySelectorAll("button")].map((x) => x.textContent.replace(/\s+/g, " ").trim()) : [] }; });
    check("Q3: \"Eating out instead?\" opens today's hold-a-night choices (aria-expanded true)", open.expanded === "true" && open.choices.length >= 2, JSON.stringify(open));
    await shot("calm-eating-out-open");
    await toggle(); await sleep(500);
    check("Q3: … and closes them again", await p.evaluate(() => !document.querySelector(".home.calm .hold-night")));

    // ── pill: the List's event pill, then Home — the numbers don't change ──
    const before = (await read()).secs.find((s) => s.label === "Shopping list")?.text;
    await p.evaluate(() => { location.hash = "#/shop"; }); await sleep(2500);
    const picked = await p.evaluate(() => { const bt = document.querySelector('.op-list-filter button[data-filter="event"]'); bt?.click(); return !!bt; });
    await sleep(1500);
    const pressed = await p.evaluate(() => document.querySelector('.op-list-filter button[data-filter="event"]')?.getAttribute("aria-pressed"));
    await p.evaluate(() => { location.hash = "#/home"; }); await sleep(2500);
    const after = (await read())?.secs.find((s) => s.label === "Shopping list")?.text;
    check("pill: the event's pill picked on the List, then Home — Home's numbers don't change", picked && pressed === "true" && !!before && before === after, JSON.stringify({ picked, pressed, before, after }));
    await p.evaluate(() => { location.hash = "#/shop"; }); await sleep(1500);
    await p.evaluate(() => document.querySelector('.op-list-filter button[data-filter="all"]')?.click()); await sleep(800);

    // ── over budget ──
    await rest("PATCH", `households?id=eq.${HH}`, { budget_goal: 25 });
    await home();
    r = await read();
    check("over: \"~$… of $25\" and \"$… over\"", /of \$25/.test(r.budget) && /over/.test(r.budget), r.budget);
    await shot("calm-over-budget");

    // ── neither: no event, nothing on deck ──
    await rpc("delete_household", { p_household_id: eventId }); eventId = null;
    await rest("PATCH", `meal_placements?household_id=eq.${HH}&meal_id=eq.${mealId}`, { skipped_at: new Date().toISOString() });
    await rest("PATCH", `households?id=eq.${HH}`, { budget_goal: 150 });
    await home();
    r = await read();
    const D2 = sec(r, "On deck tonight");
    check("neither: no \"Coming up\"; On deck tonight's empty state; the list keeps its count and budget", !sec(r, "Coming up") && !!D2 && /\+ Add a meal/.test(D2.text) && /things? to get/.test(sec(r, "Shopping list")?.text || "") && /of \$150/.test(r.budget), JSON.stringify(r.secs.map((s) => s.text)));
    await shot("calm-neither");

    // ── prefs: Profile → Display (Text size, Lettering), Shopping (Show prices) ──
    await p.evaluate(() => document.querySelector('button[aria-label="Open profile"]')?.click()); await sleep(1500);
    const pr = await p.evaluate(() => {
      const t = (e) => (e?.textContent || "").replace(/\s+/g, " ").trim();
      const g = document.querySelector(".op-lettering");
      const sheet = g?.closest('[role="dialog"]') || document.body;
      const txt = t(sheet);
      const choices = g ? [...g.querySelectorAll(".op-lettering-choice")].map((c) => ({ label: t(c), family: getComputedStyle(c).fontFamily.split(",")[0], on: c.classList.contains("on") })) : [];
      return { display: txt.indexOf("Display"), text: txt.indexOf("Text size"), lettering: txt.indexOf("Lettering"), shopping: txt.indexOf("Shopping"), prices: txt.search(/Show prices/i), choices };
    });
    check("prefs: Display → Text size → Lettering, then Shopping → Show prices", pr.display >= 0 && pr.display < pr.text && pr.text < pr.lettering && pr.lettering < pr.shopping && pr.shopping < pr.prices, JSON.stringify(pr));
    check("prefs: four Lettering choices, each in its own hand, one on", pr.choices.length === 4 && new Set(pr.choices.map((c) => c.family)).size === 4 && pr.choices.filter((c) => c.on).length === 1, JSON.stringify(pr.choices));
    await p.evaluate(() => document.querySelector(".op-lettering")?.scrollIntoView({ block: "center" })); await sleep(1500);
    // the account's address stays out of the picture (it goes on the relay): masked on screen, never in the log
    await p.evaluate(() => { const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { const tag = n.parentElement?.tagName; if (tag === "STYLE" || tag === "SCRIPT") continue; if (/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(n.nodeValue.trim())) n.nodeValue = "harness user"; } });   // visible text only: the app's CSS lives in a <style> (its @media / @font-face)
    const faces = await p.evaluate(() => Promise.all(["Kalam", "Patrick Hand", "Dancing Script"].map((f) => document.fonts.load(`24px "${f}"`, "BallpointPrintJournal").then((r) => `${f}: ${r.length ? "loaded" : "missing"}`))));
    check("prefs: each choice in its own hand — the three hand faces loaded for the labels", faces.every((x) => /loaded/.test(x)), JSON.stringify(faces));
    await p.evaluate(() => document.fonts.ready); await sleep(1000);
    await p.screenshot({ path: path.join(SHOTS, "prefs-lettering.png"), fullPage: false }); log(`SHOT  ${path.join(SHOTS, "prefs-lettering.png")}`);
    const fam = () => p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--op-font-household").trim());
    const f0 = await fam();
    await p.evaluate(() => [...document.querySelectorAll(".op-lettering-choice")].find((c) => c.textContent.trim() === "Print")?.click()); await sleep(800);
    const f1 = await fam();
    check("prefs: Print chosen — the label face changes and is kept (op_lettering = print)", f0 !== f1 && /Patrick Hand/.test(f1) && (await p.evaluate(() => localStorage.getItem("op_lettering"))) === "print", JSON.stringify({ f0, f1 }));
    await p.evaluate(() => [...document.querySelectorAll(".op-lettering-choice")].find((c) => c.textContent.trim() === "Ballpoint")?.click()); await sleep(500);
  } catch (e) {
    check("the walk ran to its end", false, e.message);
  } finally {
    if (eventId) await rpc("delete_household", { p_household_id: eventId }).catch((e) => log(`NOTE  event delete: ${e.message}`));
    if (mealId) {
      await rest("PATCH", `meal_placements?household_id=eq.${HH}&meal_id=eq.${mealId}&skipped_at=is.null&cooked_at=is.null`, { skipped_at: new Date().toISOString() }).catch(() => {});
      await rest("PATCH", `meals?id=eq.${mealId}`, { deleted_at: new Date().toISOString() }).catch((e) => log(`NOTE  meal delete: ${e.message}`));
    }
    if (HH) {
      for (const id of Object.values(cids)) await rpc("remove_list_item", { p_household_id: HH, p_catalog_item_id: id }).catch(() => {});
      await rest("PATCH", `households?id=eq.${HH}`, { budget_goal: goal0 }).catch(() => {});
    }
    await p.evaluate((v, w) => { if (v === null) localStorage.removeItem("op_lettering"); else localStorage.setItem("op_lettering", v); if (w === null) localStorage.removeItem("op_showPrices"); else localStorage.setItem("op_showPrices", w); }, letter0, prices0).catch(() => {});
  }
  log(`${checks - fails}/${checks} ${fails ? "FAIL" : "ALL PASS"}`);
  b.disconnect();
})().catch((e) => { console.error(e); process.exit(1); });
