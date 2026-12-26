// calm-home.js — CALM HOME (SPEC_home_calm; round 1 prompt cd20625, round 2 = Amendment 1, prompt 08f41ad; round 3 =
// Amendment 2, prompt ad59504, 2026-12-22): a calm-on build only (REACT_APP_FEATURE_CALM_HOME=on, with Events and one add,
// as the exp/calm-home preview). Phone view 390×844, signed in as a harness house's user. Each scene is checked, and the
// ones Dan looks at are saved to out/calm/ twice: at default text and at XXL (`-xxl`), full page, 390 wide.
// Round 3 (Amendment 2 A): the list says one thing — "11 things to get, all in budget." — the count (or 1 to 3 names) and
// the budget in words; no figure, no over colour anywhere on Home. The List keeps its figures.
//   new        an empty list, nothing planned, no event, no photo: "Let's build our list." + "Everyone in the house can add
//              to it." (D2), the one filled button, "Invite your household"; the staples tip (if shown) under the buttons,
//              no "·" (D3); no "Coming up"                                                     → calm-new-household
//   prices off turned off in Preferences (it starts on, G11), eleven items all priced, a $150 goal: "11 things to get." (no words) → calm-prices-off
//   no photo   prices on: the wordmark 28 px (Amendment 3 C: Large = today's Small) at full opacity (Dan 2026-12-23: and over
//              a photo too, both sizes), the greeting larger                                   → calm-no-photo
//   both       a header photo (uploaded for the walk): "11 things to get, all in budget." (A), Newsreader 22, the text
//              colour; "Coming up" with its quiet count and "DEC 27" kept together at XXL (C1); On deck tonight with
//              "Change of plan?"; the spacing table (B, A's 6 px) measured; the dinner's clearance above the nav (C2); the
//              Helm compacts once the greeting and date are off screen (E); the List keeps its figure
//                                                                                              → calm-all-in-budget
//   slightly   goal $42 (the list ~$45, under 10 % over): "11 things to get, slightly over budget." → calm-slightly-over
//   pill       the List's event pill picked, then Home: the line doesn't change
//   change     a meal next ("Tacos"): one "Change of plan?", no swap button; its own row "Tacos · Next in your week", the
//              three buttons, no "Or hold the night"; a second tap closes                       → calm-change-meal-next
//              Eating out next: shown once, as its button with "Next in your week"; a tap swaps (no second night made)
//                                                                                              → calm-change-out-next
//              then Eating out tonight: the link shows, tonight's kind left out, the × stays; the meal row swaps back
//   over       goal $25: "11 things to get, over budget."; one item unpriced, goal $150: "…, all in budget." (its typical price counts)
//   meal only  the event deleted: "8 things to get, all in budget.", no Coming up                → calm-meal-only
//   14 items   the meal skipped, 14 home items: "14 things to get, all in budget."               → calm-14-items
//   2 items    "Apples and Carrots, all in budget." (newest first, each name as the List shows it)  → calm-2-items
//   share      (Dan 2026-12-23) a hosted event's 3 + the home's 2: Coming up "3 of those 5"            → calm-share
//              the home's 2 removed (the line names the 3): Coming up keeps "3 things to get"
//              a 4th on the event: Coming up "All 4 are for this"                                    → calm-share-all
//   prefs      Display (Text size, Lettering: 4 choices in their own hands), Shopping (Show estimate & goal); Print applies
// Round 3 addition, type sizes (Dan 2026-12-22): headings start smaller and grow less, small text keeps its full growth.
// In `new` and `both`, at Default, XL and XXL: the greeting 30 px k .2, every headline 22 px k .45 (was .35), the Ballpoint label
// 20 px k .35, the wordmark 28 px (Amendment 3 C; was 26); the greeting the largest line; each headline larger than every Lato line and action
// under it (font size; the cap heights are logged beside it, NOTE only). Shots at all three: calm-new-household(-xl|-xxl),
// calm-all-in-budget(-xl|-xxl).
// Tidy: the photo, the event, the meals and their placements, the list, the goal, Lettering / prices / text size as found.
// Run it after a reset (OP_RESET=… runwalk.sh) or `node local/reset-state.js` with the same env, under the lock.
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
const EXTRA = ["Milk", "Rice", "Onions", "Garlic", "Tomatoes", "Cheese", "Potatoes", "Yogurt", "Pasta", "Spinach"];   // the first 6 that exist
const plus = (d) => { const t = new Date(); t.setDate(t.getDate() + d); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`; };
const near = (v, want, tol = 3) => typeof v === "number" && Math.abs(v - want) <= tol;

(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  const b = await connect(); const p = await firstPage(b);
  const VP = { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
  await p.setViewport(VP);
  const home = async () => { await p.goto(`${BASE}?calm=${Date.now()}#/home`, { waitUntil: "networkidle2" }); await filled(); };
  // Home's sections, not a fixed 3.5 s (a slow night read an empty Home, 2026-12-25): up to 15 s for the list and the
  // deck, the time logged, then the rest of the old 3.5 s (at least 1 s) to settle. A Home that never fills in is a FAIL.
  const filled = async () => {
    const t0 = Date.now();
    const there = () => p.evaluate(() => { const l = document.querySelector(".home.calm .calm-list"); return !!l && l.dataset.state !== "unknown" && !!document.querySelector(".home.calm .deck"); }).catch(() => false);
    let ok = await there();
    while (!ok && Date.now() - t0 < 15000) { await sleep(100); ok = await there(); }
    const ms = Date.now() - t0;
    if (ok) log(`NOTE  Home's sections were there ${ms} ms after the load`);
    else check("Home's sections fill in within 15 s", false, `still missing after ${ms} ms`);
    await sleep(Math.max(1000, 3500 - ms));
  };
  const mask = () => p.evaluate(() => { const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { const tag = n.parentElement?.tagName; if (tag === "STYLE" || tag === "SCRIPT") continue; if (/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(n.nodeValue.trim())) n.nodeValue = "harness user"; } });
  // the whole page in one picture, the nav at its foot where a person sees it: the viewport made as tall as the page
  const shot1 = async (name) => {
    await p.evaluate(() => window.scrollTo(0, 0)); await p.evaluate(() => document.fonts.ready); await sleep(300);
    const h = await p.evaluate(() => Math.max(844, document.documentElement.scrollHeight, document.body.scrollHeight));
    await p.setViewport({ ...VP, height: h }); await sleep(700);
    await p.screenshot({ path: path.join(SHOTS, `${name}.png`) });
    await p.setViewport(VP); await sleep(300);
    log(`SHOT  ${path.join(SHOTS, name + ".png")}`);
  };
  // default text, then XXL (op_list_text_size 4) after a reload; `prep` re-opens what the reload closed
  const shotBoth = async (name, prep = null) => {
    await shot1(name);
    const was = await p.evaluate(() => localStorage.getItem("op_list_text_size"));
    await p.evaluate(() => localStorage.setItem("op_list_text_size", "4"));
    await home(); if (prep) await prep();
    await shot1(`${name}-xxl`);
    await p.evaluate((v) => { if (v === null) localStorage.removeItem("op_list_text_size"); else localStorage.setItem("op_list_text_size", v); }, was);
    await home(); if (prep) await prep();
  };
  // Home as a person reads it: the sections in order, each one's label, headline, quiet lines and links
  // Round 3 type sizes: every line's computed size, and its cap height drawn in its own face (canvas "H")
  const STEPS = [0.9, 1.0, 1.2, 1.45, 1.75];
  const sizes = () => p.evaluate(() => {
    const cv = document.createElement("canvas").getContext("2d");
    const m = (e) => { if (!e || !e.getClientRects().length) return null; const st = getComputedStyle(e); const px = parseFloat(st.fontSize);
      cv.font = `${st.fontStyle} ${st.fontWeight} 1000px ${st.fontFamily}`;   // drawn large, scaled down: the canvas rounds small sizes
      return { px: Math.round(px * 100) / 100, cap: Math.round(cv.measureText("H").actualBoundingBoxAscent * px / 100) / 10, f: st.fontFamily.split(",")[0].replace(/["']/g, ""), t: e.textContent.trim().slice(0, 40) }; };
    const h1 = [...document.querySelectorAll("h1")].find((e) => /Provisions/.test(e.textContent));
    const SMALL = ".calm-sub, .calm-caps, .deck-status, .op-event-status, .board-mark, .onhand-note, .calm-link, .deck-primary, .calm-fill, .hold-night-label";
    // the label → headline gap as the eye sees it: from the label's box to where the headline's text starts (its line
    // box top plus its half-leading), Dan 2026-12-23: every one is Shopping list's
    const ink = (s) => { const l = s.querySelector(".calm-label"), hd = s.querySelector(".calm-title, .deck-title"); if (!l || !hd || !hd.getClientRects().length) return null;
      const st = getComputedStyle(hd); const lh = parseFloat(st.lineHeight), fs = parseFloat(st.fontSize);
      return Math.round((hd.getBoundingClientRect().top + (lh - fs) / 2 - l.getBoundingClientRect().bottom) * 100) / 100; };
    const secs = [...document.querySelectorAll(".home.calm .calm-sec")].map((s) => ({ label: m(s.querySelector(".calm-label")), head: m(s.querySelector(".calm-title, .deck-title")),
      small: [...s.querySelectorAll(SMALL)].map(m).filter(Boolean), ink: ink(s) }));
    const all = [...document.querySelectorAll(".home.calm *")].filter((e) => e.children.length === 0 && e.textContent.trim()).map(m).filter(Boolean);
    return { greeting: m(document.querySelector(".home.calm .home-greeting")), wordmark: h1 ? parseFloat(getComputedStyle(h1).fontSize) : null, secs,
      largestOther: Math.max(...all.filter((x) => x.t !== document.querySelector(".home.calm .home-greeting").textContent.trim().slice(0, 40)).map((x) => x.px)) };
  });
  const typeAt = async (scene, idx) => {
    const k = STEPS[idx], tag = ["Compact", "Default", "Large", "XL", "XXL"][idx];
    const want = (px, f) => Math.round(px * (1 + (k - 1) * f) * 100) / 100;
    const z = await sizes();
    const heads = z.secs.filter((x) => x.head), labels = z.secs.filter((x) => x.label);
    check(`type ${scene} at ${tag}: greeting ${want(30, 0.2)} px (30 k .2), the largest line on Home (wordmark ${z.wordmark})`,
      near(z.greeting?.px, want(30, 0.2), 0.2) && z.greeting.px > z.wordmark && z.greeting.px > z.largestOther && z.wordmark === 28, JSON.stringify({ g: z.greeting, wm: z.wordmark, next: z.largestOther }));
    check(`type ${scene} at ${tag}: every headline ${want(22, 0.45)} px (22 k .45) — ${heads.map((x) => `"${x.head.t}"`).join(", ")}`,
      heads.length >= 2 && heads.every((x) => near(x.head.px, want(22, 0.45), 0.2)), JSON.stringify(heads.map((x) => x.head)));
    check(`type ${scene} at ${tag}: every hand label ${want(20, 0.35)} px (Ballpoint 20 k .35)`, labels.length >= 2 && labels.every((x) => near(x.label.px, want(20, 0.35), 0.2)), JSON.stringify(labels.map((x) => x.label.px)));
    const inks = z.secs.filter((x) => x.label && x.head).map((x) => ({ l: x.label.t, ink: x.ink }));
    const listInk = inks.find((x) => x.l === "Shopping list");
    check(`type ${scene} at ${tag}: every label → headline gap is Shopping list's (${listInk && listInk.ink} px to the text, within 0.5)`,
      !!listInk && inks.length >= 2 && inks.every((x) => x.ink !== null && Math.abs(x.ink - listInk.ink) <= 0.5), JSON.stringify(inks));
    const under = heads.map((x) => { const big = x.small.reduce((a, b) => (b.px > (a ? a.px : 0) ? b : a), null); return { head: x.head.t, px: x.head.px, cap: x.head.cap, small: big && big.t, spx: big && big.px, scap: big && big.cap }; });
    check(`type ${scene} at ${tag}: each headline larger than the small text under it`, under.every((u) => u.spx === null || u.px > u.spx), JSON.stringify(under.map((u) => `${u.head} ${u.px} > ${u.small} ${u.spx}`)));
    log(`NOTE  type ${scene} at ${tag}, cap heights (ink of "H"): ${under.map((u) => `"${u.head}" ${u.cap} vs "${u.small}" ${u.scap}`).join(" · ")}`);
  };
  // Default, XL, XXL: measure, then the shot (390 wide); back to the size found
  const shotThree = async (name) => {
    const was = await p.evaluate(() => localStorage.getItem("op_list_text_size"));
    for (const [idx, sfx] of [[1, ""], [3, "-xl"], [4, "-xxl"]]) {
      await p.evaluate((v) => localStorage.setItem("op_list_text_size", v), String(idx)); await home();
      await typeAt(name.replace(/^calm-/, ""), idx);
      await shot1(`${name}${sfx}`);
    }
    await p.evaluate((v) => { if (v === null) localStorage.removeItem("op_list_text_size"); else localStorage.setItem("op_list_text_size", v); }, was);
    await home();
  };
  const read = () => p.evaluate(() => {
    const h = document.querySelector(".home.calm");
    if (!h) return null;
    const t = (e) => { if (!e) return ""; const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT), o = []; while (w.nextNode()) o.push(w.currentNode.nodeValue); return o.join(" ").replace(/\s+/g, " ").trim(); };
    const secs = [...h.querySelectorAll(".calm-sec")].map((s) => ({ label: t(s.querySelector(".calm-label")), text: t(s),
      title: t(s.querySelector(".calm-title, .deck-title")), subs: [...s.querySelectorAll(":scope > .calm-sub")].map(t),
      links: [...s.querySelectorAll(".calm-link")].map(t), fill: [...s.querySelectorAll(".calm-fill")].map(t) }));
    return { greeting: t(h.querySelector(".home-greeting")), secs, date: t(h.querySelector(".home-date")),
      dollar: /\$/.test(t(h)), tone: h.querySelectorAll(".over, .spare, .calm-budget, .budget-line").length, fills: h.querySelectorAll(".calm-fill").length };
  });
  // The list line once it says what's expected, and still so after the app's next list read (every 2 s).
  // On a slow line Home shows this phone's saved copy until the first answer, so one read could catch the count before the
  // last add (13 for 14, 2026-12-24). Never there in 12 s: the last read, for the check to fail on.
  const readList = async (want) => {
    const is = (v) => sec(v, "Shopping list")?.title === want;
    let v = await read();
    for (const t0 = Date.now(); Date.now() - t0 < 12000; await sleep(250), v = await read()) if (is(v)) { await sleep(2300); v = await read(); if (is(v)) return v; }
    return v;
  };
  const sec = (r, label) => r && r.secs.find((s) => s.label === label);
  const changeLink = () => p.evaluate(() => { const bt = [...document.querySelectorAll(".home.calm .calm-link")].find((e) => e.textContent.trim() === "Change of plan?"); if (bt) bt.click(); return bt ? true : false; });
  const choices = () => p.evaluate(() => {
    const c = document.querySelector(".home.calm .calm-choices");
    const tx = (e) => { const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT), o = []; while (w.nextNode()) o.push(w.currentNode.nodeValue); return o.join(" ").replace(/\s+/g, " ").trim(); };
    const link = [...document.querySelectorAll(".home.calm .calm-link")].find((e) => e.textContent.trim() === "Change of plan?");
    return { open: !!c, expanded: link ? link.getAttribute("aria-expanded") : null, next: c && c.querySelector(".calm-next") ? tx(c.querySelector(".calm-next")) : null,
      buttons: c ? [...c.querySelectorAll(".plan-noshop")].map(tx) : [], label: !!(c && c.querySelector(".hold-night-label")),
      swaps: document.querySelectorAll(".home.calm .deck-switch").length, x: !!document.querySelector(".home.calm .deck-x"),
      deckTitle: tx(document.querySelector(".home.calm .deck .deck-title") || document.body).slice(0, 60) };
  });
  const { rest, rpc, storage } = restFor(p);
  let HH, goal0, eventId = null, letter0 = null, prices0 = null, size0 = null, photoSet = false;
  const mealIds = [];
  const cids = {};
  const addItem = async (n, price) => {
    await rpc("adjust_list_item_quantity", { p_household_id: HH, p_catalog_item_id: cids[n], p_delta: 1, p_price_per_unit: price });
    await rest("PATCH", `list_items?household_id=eq.${HH}&catalog_item_id=eq.${cids[n]}`, { price_per_unit: price });   // the List's price (budget-goal's way)
    await sleep(60);   // a distinct added_at per item (newest added first)
  };
  const place = async (mealId, order) => {
    const now = new Date().toISOString();
    await rest("POST", "meal_placements?on_conflict=household_id,meal_id", { household_id: HH, meal_id: mealId, sort_order: order, ready_at: null, cooked_at: null, skipped_at: null, planned_at: now, updated_at: now, updated_by: me }, "resolution=merge-duplicates,return=representation");
  };
  const skip = (mealId) => rest("PATCH", `meal_placements?household_id=eq.${HH}&meal_id=eq.${mealId}&skipped_at=is.null&cooked_at=is.null`, { skipped_at: new Date().toISOString() });
  const openPlacements = async () => (await rest("GET", `meal_placements?select=meal_id,sort_order&household_id=eq.${HH}&skipped_at=is.null&cooked_at=is.null&order=sort_order`)) || [];
  let me = null;
  try {
    await home();
    check("a calm-on build (data-op-calm-home = op-calm-home:on)", await p.evaluate(() => document.querySelector("[data-op-calm-home]")?.getAttribute("data-op-calm-home") === "op-calm-home:on"));
    const hh = (await rest("GET", `households?select=id,budget_goal,photo_path&name=eq.${encodeURIComponent(HOUSE)}&deleted_at=is.null`))[0];
    if (!hh) throw new Error(`no household "${HOUSE}"`);
    if (hh.photo_path) throw new Error(`${HOUSE} already has a header photo; the walk adds and removes its own`);
    HH = hh.id; goal0 = hh.budget_goal;
    // Amendment 3 D: a trip closed in the last 7 days makes the empty list "All set."; `new` needs a list never shopped
    // lately, so the house's recent trips are aged 8 days (harness data only)
    { const week = new Date(Date.now() - 7 * 24 * 3600e3).toISOString(), aged = new Date(Date.now() - 8 * 24 * 3600e3).toISOString();
      await rest("PATCH", `provision_cycles?household_id=eq.${HH}&closed_at=gt.${week}&deleted_at=is.null`, { closed_at: aged }).catch((e) => log(`NOTE  aging the house's recent trips: ${e.message}`)); }
    me = (await rest("GET", `household_members?select=user_id&household_id=eq.${HH}`))[0]?.user_id || null;
    [letter0, prices0, size0] = await p.evaluate(() => ["op_lettering", "op_showPrices", "op_list_text_size"].map((k) => localStorage.getItem(k)));
    await p.evaluate(() => localStorage.setItem("op_list_text_size", "1"));
    // Family news (SPEC_trip_records §4): another member's trip today would put its line between the date and the list;
    // this walk measures that gap without one, so the house's records from today are cleared on this phone first.
    { const midnight = new Date(); midnight.setHours(0, 0, 0, 0);
      const recs = (await rest("GET", `trip_records?select=id&household_id=eq.${HH}&wrapped_at=gte.${midnight.toISOString()}`).catch(() => [])) || [];
      await p.evaluate((ids) => { let v = []; try { v = JSON.parse(localStorage.getItem("op_news_cleared") || "[]"); } catch (e) { v = []; } localStorage.setItem("op_news_cleared", JSON.stringify([...v, ...ids])); }, recs.map((x) => x.id)); }
    const names = [...ITEMS.map((i) => i[0]), ...MEAL_ITEMS, ...EVENT_ITEMS, ...EXTRA];
    const rows = await rest("GET", `catalog_items?select=id,name&is_global=eq.true&deleted_at=is.null&name=in.(${names.map((n) => `"${n}"`).join(",")})`);
    for (const r of rows) cids[r.name] = cids[r.name] || r.id;
    const missing = [...ITEMS.map((i) => i[0]), ...MEAL_ITEMS, ...EVENT_ITEMS].filter((n) => !cids[n]);
    if (missing.length) throw new Error(`no seed item named ${missing.join(", ")}`);
    const extra = EXTRA.filter((n) => cids[n]).slice(0, 6);
    if (extra.length < 6) throw new Error(`only ${extra.length} of the extra seed items exist`);
    await home();

    // ── new: empty list, nothing planned, no event, no photo ──
    let r = await read();
    const L = sec(r, "Shopping list");
    check("new: \"Let's build our list.\" with ONE filled button, \"+ Add items\"", !!L && L.title === "Let's build our list." && r.fills === 1 && L.fill[0] === "+ Add items", JSON.stringify(L));
    check("new (D2): \"Everyone in the house can add to it.\" under it", !!L && L.subs.includes("Everyone in the house can add to it."), JSON.stringify(L && L.subs));
    check("new: \"Invite your household\" (a solo house; it opens today's invite share)", !!L && L.links.some((x) => /^Invite your household/.test(x)), JSON.stringify(L && L.links));
    const tip = await p.evaluate(() => { const t = document.querySelector(".home.calm .calm-tip"); const a = document.querySelector(".home.calm .calm-list .calm-actions");
      return t ? { text: t.textContent.trim(), gap: Math.round(t.getBoundingClientRect().top - a.getBoundingClientRect().bottom) } : null; });
    check("new (D3): the staples tip, when it shows, has no leading \"·\" and sits under the buttons with room", !tip || (!/^·/.test(tip.text) && tip.gap >= 12), JSON.stringify(tip || "tip not shown here"));
    check("new: no \"Coming up\" with no event", !sec(r, "Coming up"));
    const D0 = sec(r, "On deck tonight");
    check("new: On deck tonight — \"Choose a meal and what it needs goes on the list.\" + \"+ Add a meal\"", !!D0 && /Choose a meal and what it needs goes on the list\./.test(D0.text) && /\+ Add a meal/.test(D0.text), JSON.stringify(D0));
    await shotThree("calm-new-household");

    // ── set up: six priced items, a goal, Lemon Chicken on deck (its two items on the list), Holiday dinner in 5 days ──
    for (const [n, price] of ITEMS) await addItem(n, price);
    await rest("PATCH", `households?id=eq.${HH}`, { budget_goal: 150 });
    const meal = (await rest("POST", "meals", { household_id: HH, name: "Lemon Chicken", base_servings: 1, created_by: me }))[0];
    mealIds.push(meal.id);
    for (const n of MEAL_ITEMS) await rest("POST", "meal_ingredients", { meal_id: meal.id, catalog_item_id: cids[n], quantity_per_serving: 1 });
    await place(meal.id, 0);
    await rpc("add_meal_to_list", { p_meal_id: meal.id, p_servings: 1 });
    for (const [n, price] of [["Chicken breast", 8.99], ["Lemons", 0.79]]) await rest("PATCH", `list_items?household_id=eq.${HH}&catalog_item_id=eq.${cids[n]}`, { price_per_unit: price });
    eventId = await rpc("create_event", { p_name: "Holiday dinner", p_starts_on: plus(5), p_ends_on: plus(5), p_host_household_id: HH });
    for (const n of EVENT_ITEMS) {
      await rpc("adjust_list_item_quantity", { p_household_id: eventId, p_catalog_item_id: cids[n], p_delta: 1, p_price_per_unit: null });
      await rest("PATCH", `list_items?household_id=eq.${eventId}&catalog_item_id=eq.${cids[n]}`, { price_per_unit: 3.49 });
    }
    // prices off (it starts on, G11; this phone turned it off): the list keeps its count and no budget line shows (spec V2: prices off → absent)
    await p.evaluate(() => localStorage.setItem("op_showPrices", "false"));
    await home(); await sleep(1500);
    r = await readList(`${ITEMS.length + MEAL_ITEMS.length + EVENT_ITEMS.length} things to get.`);
    const allN = ITEMS.length + MEAL_ITEMS.length + EVENT_ITEMS.length;
    check(`prices off (A): "${allN} things to get." — no budget words though a goal is set and every item priced, no figure`, sec(r, "Shopping list")?.title === `${allN} things to get.` && !r.dollar && !r.tone, JSON.stringify({ list: sec(r, "Shopping list"), dollar: r.dollar }));
    await shotBoth("calm-prices-off");
    await p.evaluate(() => localStorage.setItem("op_showPrices", "true"));
    await home(); await sleep(1500);

    // ── no photo (D1): the wordmark lighter and smaller, the greeting the largest line ──
    const wordmark = () => p.evaluate(() => {
      const h1 = [...document.querySelectorAll("h1")].find((e) => /Provisions/.test(e.textContent));
      const prov = h1 && [...h1.querySelectorAll("span")].find((s) => s.textContent.trim() === "Provisions");
      const g = document.querySelector(".home.calm .home-greeting");
      return { size: h1 ? parseFloat(getComputedStyle(h1).fontSize) : null, weight: prov ? getComputedStyle(prov).fontWeight : null, opacity: h1 ? getComputedStyle(h1).opacity : null,
        band: h1 ? getComputedStyle(h1.parentElement).paddingTop : null,
        greeting: g ? parseFloat(getComputedStyle(g).fontSize) : null, photo: !!document.querySelector('[style*="header.jpg"], [style*="household-photos"]') };
    });
    let wm = await wordmark();
    check("no photo (Amendment 3 C + Dan 2026-12-23): the wordmark 28 px at full opacity, the 16 px band, \"Provisions\" 700 — the greeting larger", wm.size === 28 && wm.opacity === "1" && wm.band === "16px" && String(wm.weight) === "700" && wm.greeting > wm.size, JSON.stringify(wm));
    await shotBoth("calm-no-photo");

    // ── both, with a header photo (uploaded for the walk) ──
    const jpg = await p.evaluate(async () => {
      const c = document.createElement("canvas"); c.width = 1200; c.height = 600; const x = c.getContext("2d");
      const g = x.createLinearGradient(0, 0, 1200, 600); g.addColorStop(0, "#6b8f71"); g.addColorStop(0.5, "#c9a66b"); g.addColorStop(1, "#7a4b3a");
      x.fillStyle = g; x.fillRect(0, 0, 1200, 600);
      for (let i = 0; i < 40; i++) { x.fillStyle = `rgba(255,255,255,${0.05 + (i % 5) * 0.03})`; x.beginPath(); x.arc((i * 137) % 1200, (i * 89) % 600, 30 + (i % 7) * 12, 0, 7); x.fill(); }
      return c.toDataURL("image/jpeg", 0.85).split(",")[1];
    });
    await storage("POST", `household-photos/${HH}/header.jpg`, Buffer.from(jpg, "base64"), "image/jpeg");
    await rest("PATCH", `households?id=eq.${HH}`, { photo_path: `${HH}/header.jpg` }); photoSet = true;
    await home(); await sleep(2000);
    wm = await wordmark();
    check("photo, Large (Amendment 3 C; Dan 2026-12-23: full opacity over a photo too): 28 px at 1 in the 16 px band, over a photo", wm.size === 28 && wm.opacity === "1" && wm.band === "16px" && wm.greeting > wm.size, JSON.stringify(wm));
    // Small 20 px (smaller than Large), Hidden none — the household's setting, on a place with a photo
    await rest("PATCH", `households?id=eq.${HH}`, { banner_wordmark: "small" }); await home(); await sleep(1500);
    const wmS = await wordmark();
    check("photo, Small (Amendment 3 C): 20 px at full opacity — smaller than Large (Dan's bug: they looked swapped)", wmS.size === 20 && wmS.opacity === "1" && wmS.size < wm.size, JSON.stringify(wmS));
    await shotBoth("calm-wordmark-small");
    await rest("PATCH", `households?id=eq.${HH}`, { banner_wordmark: "hidden" }); await home(); await sleep(1500);
    const wmH = await wordmark();
    check("photo, Hidden (Amendment 3 C): no wordmark", wmH.size === null, JSON.stringify(wmH));
    await rest("PATCH", `households?id=eq.${HH}`, { banner_wordmark: "large" }); await home(); await sleep(1500);
    r = await readList(`${allN} things to get, all in budget.`);
    const order = r ? r.secs.map((s) => s.label) : [];
    check("both: the order Shopping list → Coming up → On deck tonight", JSON.stringify(order) === JSON.stringify(["Shopping list", "Coming up", "On deck tonight"]), JSON.stringify(order));
    const L2 = sec(r, "Shopping list");
    check(`both (A): one line — "${allN} things to get, all in budget." (the All view: home ${ITEMS.length + MEAL_ITEMS.length} + the event's ${EVENT_ITEMS.length}, every one priced, under $150)`, L2 && L2.title === `${allN} things to get, all in budget.`, L2 && L2.title);
    check("both (A): nothing else under it — no count line, no budget line; no \"$\" and no over/spare colour anywhere on Home", L2 && L2.subs.length === 0 && !r.dollar && !r.tone, JSON.stringify({ subs: L2 && L2.subs, dollar: r.dollar, tone: r.tone }));
    const styles = await p.evaluate(() => {
      const cs = (sel) => { const e = document.querySelector(sel); if (!e) return null; const s = getComputedStyle(e); return { f: s.fontFamily.split(",")[0].replace(/["']/g, ""), px: parseFloat(s.fontSize), w: s.fontWeight, color: s.color }; };
      return { line: cs(".home.calm .calm-list .calm-title"), event: cs(".home.calm .calm-event .op-event-status") };
    });
    check("both (A): the line Newsreader 22 px in the normal text colour; the event's count quiet Lato 15", styles.line?.f === "Newsreader" && styles.line?.px === 22 && styles.line?.color === "rgb(43, 33, 27)" && styles.event?.f === "Lato" && styles.event?.px === 15, JSON.stringify(styles));
    const E = sec(r, "Coming up");
    check(`both: Coming up — the event's name as its headline, "IN 5 DAYS · <WEEKDAY>, <MON> <D>", "3 of those ${allN}" (its 3 are in the list's ${allN}: Dan 2026-12-23)`, !!E && E.title === "Holiday dinner" && /IN 5 DAYS · [A-Z]+DAY, [A-Z]{3} \d{1,2}/.test(E.text) && E.subs.includes(`3 of those ${allN}`), E && E.text);
    const D1 = sec(r, "On deck tonight");
    check("both: On deck tonight — Lemon Chicken, \"Ingredients are on the list\", one \"Change of plan?\" (C)", !!D1 && D1.title === "Lemon Chicken" && /Ingredients are on the list/.test(D1.text) && JSON.stringify(D1.links) === JSON.stringify(["Change of plan?"]), D1 && JSON.stringify({ t: D1.text, l: D1.links }));
    check("both: no \"{member}'s pick\" line (the data holds no picker, Q2)", !/'s pick/.test(r.secs.map((s) => s.text).join(" ")));
    // B — the spacing, between line boxes (a text block's box; a text action's text, its tap padding left out)
    const gaps = await p.evaluate(() => {
      const box = (e) => { if (!e) return null; const r = e.getBoundingClientRect(); const s = getComputedStyle(e);
        return { top: r.top + parseFloat(s.paddingTop), bottom: r.bottom - parseFloat(s.paddingBottom) }; };
      const g = (a, b2) => (a && b2 ? Math.round((b2.top - a.bottom) * 10) / 10 : null);
      const h = document.querySelector(".home.calm"); const secs = [...h.querySelectorAll(".calm-sec")];
      const [ls, es, ds] = secs; const q = (s, sel) => box(s && s.querySelector(sel));
      const rule = (s) => (s ? { top: s.getBoundingClientRect().top, bottom: s.getBoundingClientRect().top } : null);
      return {
        "date → first label (28)": g(box(h.querySelector(".home-date")), q(ls, ".calm-label")),
        "label → the line (6)": g(q(ls, ".calm-label"), q(ls, ".calm-title")),
        "the line → Open list (12)": g(q(ls, ".calm-title"), q(ls, ".calm-link")),
        "Open list → rule (20)": g(q(ls, ".calm-link"), rule(es)),
        "rule → Coming up (20)": g(rule(es), q(es, ".calm-label")),
        "event name → date (6)": g(q(es, ".calm-title"), q(es, ".calm-caps")),
        "event action → rule (20)": g(q(es, ".calm-link"), rule(ds)),
        "rule → On deck (20)": g(rule(ds), q(ds, ".calm-label")),
        "Coming up label → name (6.6)": g(q(es, ".calm-label"), q(es, ".calm-title")),
        "On deck label → meal (7.1)": g(q(ds, ".calm-label"), q(ds, ".deck-title")),
        "meal → its status (6)": g(q(ds, ".deck-title"), q(ds, ".deck-mark")),
        "status → Change of plan (12)": g(q(ds, ".deck-mark"), q(ds, ".calm-change")),
      };
    });
    const want = { "date → first label (28)": 28, "label → the line (6)": 6, "the line → Open list (12)": 12, "Open list → rule (20)": 20, "rule → Coming up (20)": 20, "event name → date (6)": 6, "event action → rule (20)": 20, "rule → On deck (20)": 20, "Coming up label → name (6.6)": 6.55, "On deck label → meal (7.1)": 7.1, "meal → its status (6)": 6, "status → Change of plan (12)": 12 };
    const off = Object.entries(want).filter(([k, v]) => !near(gaps[k], v));
    check("both (B): the spacing table, each gap within 3 px (line boxes)", off.length === 0, JSON.stringify(gaps));
    const taps = await p.evaluate(() => { const ls = [...document.querySelectorAll(".home.calm .calm-link, .home.calm .deck-primary:not(.add), .home.calm .onhand-review")].map((e) => e.getBoundingClientRect());
      let overlap = 0; for (let i = 0; i < ls.length; i++) for (let j = i + 1; j < ls.length; j++) { const a = ls[i], c = ls[j]; if (a.left < c.right && c.left < a.right && a.top < c.bottom && c.top < a.bottom) overlap++; }
      return { n: ls.length, minH: Math.min(...ls.map((x) => Math.round(x.height))), overlap }; });
    check("both (B): every text action keeps a 44 px tap height, no two tap areas overlap", taps.minH >= 44 && taps.overlap === 0, JSON.stringify(taps));
    const target = await p.evaluate(() => {
      const nav = document.querySelector("nav.helm").getBoundingClientRect().top;
      const t = document.querySelector(".home.calm .deck .deck-title").getBoundingClientRect().bottom;
      const m = document.querySelector(".home.calm .deck .deck-mark")?.getBoundingClientRect().bottom ?? null;
      return { navTop: Math.round(nav), dinnerBottom: Math.round(t), markBottom: m === null ? null : Math.round(m), clear: m === null ? null : Math.round(nav - m) };
    });
    log(`NOTE  C2: dinner's "Ingredients are on the list" sits ${target.clear} px above the nav at 390×844 (photo, no news line — B isn't built)`);
    check(`both (B target): at 390×844 with the photo, the dinner and "Ingredients are on the list" above the nav${target.clear !== null ? ` (${target.clear >= 0 ? `${target.clear} px clear` : `${-target.clear} px short`})` : ""}`, target.clear !== null && target.clear >= 0 && target.dinnerBottom <= target.navTop, JSON.stringify(target));
    // E — the Helm compacts once the greeting and date are off screen, full again when they're back
    const helm = async (y) => p.evaluate(async (y2) => {
      const se = document.scrollingElement; se.scrollTop = y2; window.dispatchEvent(new Event("scroll")); document.dispatchEvent(new Event("scroll"));
      await new Promise((res) => setTimeout(res, 500));
      return { y: Math.round(se.scrollTop), dateBottom: Math.round(document.querySelector(".home.calm .home-date").getBoundingClientRect().bottom), compact: document.querySelector("nav.helm").classList.contains("compact"), plus: !!document.querySelector("nav.helm .helm-plus, nav.helm .helm-divider") };
    }, y);
    // At default text this Home overflows by less than the greeting and date are tall (they can't leave the screen, so the
    // Helm rightly stays full); at XXL it scrolls far enough.
    const room = () => p.evaluate(() => ({ scrollable: document.scrollingElement.scrollHeight - innerHeight, dateBottom: document.querySelector(".home.calm .home-date").getBoundingClientRect().bottom }));
    let rm = await room();
    const atDefault = rm;
    if (rm.scrollable <= rm.dateBottom + 20) {
      const top0 = await helm(Math.max(0, rm.scrollable));
      check("E: at default text the greeting and date never leave the screen — the Helm stays full scrolled to the bottom", !top0.compact, JSON.stringify({ ...rm, top0 }));
      await p.evaluate(() => localStorage.setItem("op_list_text_size", "4")); await home(); rm = await room();
    }
    // C1: at the largest text size the event's "DEC 27" stays on one line (month and day share one line box)
    if (!(atDefault.scrollable <= atDefault.dateBottom + 20)) { await p.evaluate(() => localStorage.setItem("op_list_text_size", "4")); await home(); rm = await room(); }
    const md = await p.evaluate(() => {
      const caps = document.querySelector(".home.calm .calm-event .calm-caps"); if (!caps) return null;
      const node = [...caps.childNodes].find((n) => n.nodeType === 3 && /[A-Z]{3}\u00a0\d/.test(n.nodeValue)) || caps.firstChild;
      const m = /([A-Z]{3})[\u00a0 ](\d{1,2})/.exec(node.nodeValue || ""); if (!m) return { text: caps.textContent, found: false };
      const rg = document.createRange(); rg.setStart(node, m.index); rg.setEnd(node, m.index + m[0].length);
      const tops = [...rg.getClientRects()].map((x) => Math.round(x.top));
      return { text: caps.textContent, nbsp: m[0].includes("\u00a0"), lines: new Set(tops).size, capsLines: Math.round(caps.getBoundingClientRect().height / parseFloat(getComputedStyle(caps).lineHeight)) };
    });
    check("C1 (XXL): the event's month and day stay together on one line (a no-break space)", !!md && md.nbsp && md.lines === 1, JSON.stringify(md));
    // Round 3's one line made this Home shorter: at XXL it may still not scroll the date off. Then the Helm stays full
    // (the spec's rule), and the choices opened under "Change of plan?" give it the room to test compaction.
    let opened = false;
    if (rm.scrollable <= rm.dateBottom + 20) {
      const full = await helm(Math.max(0, rm.scrollable));
      check("E (XXL): the date still can't leave the screen — the Helm stays full scrolled to the bottom", !full.compact, JSON.stringify({ ...rm, full }));
      await helm(0); opened = await changeLink(); await sleep(600); rm = await room();
    }
    // The round 3 type sizes made it shorter again: then a smaller phone (390 × 667, an iPhone SE's height) gives the room.
    let short = false;
    if (rm.scrollable <= rm.dateBottom + 20) { await p.setViewport({ ...VP, height: 667 }); short = true; await sleep(500); rm = await room(); }
    if (rm.scrollable > rm.dateBottom + 20) {
      const top0 = await helm(0);
      const down = await helm(Math.ceil(rm.dateBottom + 20));
      const back = await helm(0);
      check(`E (XXL${opened ? ", Change of plan? open" : ""}${short ? ", 390 × 667" : ""}): the Helm full at the top, compact once the greeting and date have scrolled off (no + on Home), full again back at the top`, !top0.compact && down.compact && !down.plus && !back.compact, JSON.stringify({ top0, down, back }));
    } else check("E: Home scrolls far enough to test the Helm", false, JSON.stringify({ atDefault, xxl: rm }));
    if (short) { await p.setViewport(VP); await sleep(300); }
    if (opened) { await changeLink(); await sleep(300); }
    await p.evaluate(() => localStorage.setItem("op_list_text_size", "1")); await home();
    // the figures live on the List: its budget line keeps its amount (All pill)
    await p.evaluate(() => { location.hash = "#/shop"; }); await sleep(2500);
    await p.evaluate(() => document.querySelector('.op-list-filter button[data-filter="all"]')?.click()); await sleep(800);
    const listAmt = await p.evaluate(() => (document.querySelector("#list-money-text")?.textContent || "").trim());
    check("both: the List keeps its figures — its line says \"Estimate $… · $… remaining\"", /^Estimate \$[\d.]+ · \$[\d.]+ remaining$/.test(listAmt), listAmt);
    await home();
    await shotThree("calm-all-in-budget");

    // ── slightly over: goal $42, the list ~$45 (over by under 10 %) ──
    await rest("PATCH", `households?id=eq.${HH}`, { budget_goal: 42 });
    await home();
    r = await readList(`${allN} things to get, slightly over budget.`);
    check(`slightly over (A): "${allN} things to get, slightly over budget." — no figure, no over colour`, sec(r, "Shopping list")?.title === `${allN} things to get, slightly over budget.` && !r.dollar && !r.tone, JSON.stringify({ list: sec(r, "Shopping list"), dollar: r.dollar, tone: r.tone }));
    await shotBoth("calm-slightly-over");
    await rest("PATCH", `households?id=eq.${HH}`, { budget_goal: 150 });
    await home();

    // ── pill: the List's event pill, then Home — the numbers don't change ──
    const before = JSON.stringify(sec(await read(), "Shopping list"));
    await p.evaluate(() => { location.hash = "#/shop"; }); await sleep(2500);
    const picked = await p.evaluate(() => { const bt = document.querySelector('.op-list-filter button[data-filter="event"]'); bt?.click(); return !!bt; });
    await sleep(1500);
    const pressed = await p.evaluate(() => document.querySelector('.op-list-filter button[data-filter="event"]')?.getAttribute("aria-pressed"));
    await p.evaluate(() => { location.hash = "#/home"; }); await sleep(2500);
    const after = JSON.stringify(sec(await read(), "Shopping list"));
    check("pill: the event's pill picked on the List, then Home — Home's line doesn't change", picked && pressed === "true" && before === after, JSON.stringify({ picked, pressed, before, after }));
    await p.evaluate(() => { location.hash = "#/shop"; }); await sleep(1500);
    await p.evaluate(() => document.querySelector('.op-list-filter button[data-filter="all"]')?.click()); await sleep(800);
    await home();

    // ── C: Change of plan? with a meal next ──
    const tacos = (await rest("POST", "meals", { household_id: HH, name: "Tacos", base_servings: 1, created_by: me }))[0];
    mealIds.push(tacos.id); await place(tacos.id, 1);
    await home();
    let c0 = await choices();
    check("C, a meal next: one \"Change of plan?\" and no swap button", c0.swaps === 0 && !c0.open && (await p.evaluate(() => [...document.querySelectorAll(".home.calm .deck .calm-link")].map((e) => e.textContent.trim()).join("|"))) === "Change of plan?", JSON.stringify(c0));
    await changeLink(); await sleep(500);
    let c1 = await choices();
    check("C, a meal next: opens in place — \"Tacos · Next in your week\", then Leftovers · Eating out · Something else, no \"Or hold the night\"",
      c1.open && c1.expanded === "true" && c1.next === "Tacos Next in your week" && JSON.stringify(c1.buttons) === JSON.stringify(["Leftovers", "Eating out", "Something else"]) && !c1.label, JSON.stringify(c1));
    await shotBoth("calm-change-meal-next", async () => { await changeLink(); await sleep(500); });
    await changeLink(); await sleep(400);
    check("C: a second tap closes them", !(await choices()).open);

    // ── C: Eating out next ──
    await skip(tacos.id);
    const outNight = (await rest("POST", "meals", { household_id: HH, name: "Eating out", kind: "out", base_servings: 1, created_by: me }))[0];
    mealIds.push(outNight.id); await place(outNight.id, 1);
    await home();
    await changeLink(); await sleep(500);
    c1 = await choices();
    check("C, Eating out next: shown once, as its button with \"Next in your week\"; no meal row",
      c1.open && c1.next === null && JSON.stringify(c1.buttons) === JSON.stringify(["Leftovers", "Eating out Next in your week", "Something else"]), JSON.stringify(c1));
    await shotBoth("calm-change-out-next", async () => { await changeLink(); await sleep(500); });
    const before2 = await openPlacements();
    await p.evaluate(() => document.querySelector(".home.calm .calm-choices .plan-noshop.next")?.click()); await sleep(2500);
    const after2 = await openPlacements();
    const outs = await rest("GET", `meals?select=id&household_id=eq.${HH}&kind=eq.out&deleted_at=is.null`);
    c1 = await choices();
    check("C: tapping it swaps Eating out forward — tonight is Eating out, no second night made",
      /Eating out/i.test(c1.deckTitle) && after2.length === before2.length && after2[0]?.meal_id === outNight.id && outs.length === 1, JSON.stringify({ deck: c1.deckTitle, before2, after2, outs: outs.length }));
    // ── C: a no-shop night tonight, a meal next ──
    await changeLink(); await sleep(500);
    c1 = await choices();
    check("C, Eating out tonight: the link shows, tonight's kind left out, the × stays — Lemon Chicken · Next in your week, Leftovers, Something else",
      c1.open && c1.x && c1.next === "Lemon Chicken Next in your week" && JSON.stringify(c1.buttons) === JSON.stringify(["Leftovers", "Something else"]), JSON.stringify(c1));
    await p.evaluate(() => document.querySelector(".home.calm .calm-choices .calm-next")?.click()); await sleep(2500);
    c1 = await choices();
    check("C: the meal row swaps it back — Lemon Chicken tonight", /Lemon Chicken/.test(c1.deckTitle), JSON.stringify(c1));

    // ── over budget ──
    await rest("PATCH", `households?id=eq.${HH}`, { budget_goal: 25 });
    await home();
    r = await readList(`${allN} things to get, over budget.`);
    check(`over (A): goal $25 — "${allN} things to get, over budget.", no figure, no over colour`, sec(r, "Shopping list")?.title === `${allN} things to get, over budget.` && !r.dollar && !r.tone, JSON.stringify({ list: sec(r, "Shopping list"), dollar: r.dollar, tone: r.tone }));
    await rest("PATCH", `households?id=eq.${HH}`, { budget_goal: 150 });
    await rest("PATCH", `list_items?household_id=eq.${HH}&catalog_item_id=eq.${cids.Butter}`, { price_per_unit: null });
    await home();
    r = await readList(`${allN} things to get, all in budget.`);
    check(`a goal, one item unpriced (A): its typical price counts, so "${allN} things to get, all in budget." (SPEC_category_estimates)`, sec(r, "Shopping list")?.title === `${allN} things to get, all in budget.`, JSON.stringify(sec(r, "Shopping list")));
    await rest("PATCH", `list_items?household_id=eq.${HH}&catalog_item_id=eq.${cids.Butter}`, { price_per_unit: 6.29 });

    // ── meal only: no event, Eating out off the week ──
    await rpc("delete_household", { p_household_id: eventId }); eventId = null;
    await skip(outNight.id);
    await rest("PATCH", `households?id=eq.${HH}`, { budget_goal: 150 });
    await home();
    r = await readList("8 things to get, all in budget.");
    const L3 = sec(r, "Shopping list");
    check("meal only (A): \"8 things to get, all in budget.\", no Coming up", !sec(r, "Coming up") && L3?.title === "8 things to get, all in budget." && L3?.subs.length === 0, JSON.stringify(L3));
    await shotBoth("calm-meal-only");

    // ── 14 items, no meal or event ──
    await skip(meal.id);
    for (const n of extra) await addItem(n, 1.99);
    await home();
    r = await readList("14 things to get, all in budget.");
    const L4 = sec(r, "Shopping list");
    check("14 items (A): \"14 things to get, all in budget.\"", L4?.title === "14 things to get, all in budget." && L4?.subs.length === 0, JSON.stringify(L4));
    check("14 items: On deck tonight's empty state", /\+ Add a meal/.test(sec(r, "On deck tonight")?.text || ""));
    await shotBoth("calm-14-items");

    // ── 2 items ──
    for (const n of [...ITEMS.slice(2).map((i) => i[0]), ...MEAL_ITEMS, ...extra]) await rpc("remove_list_item", { p_household_id: HH, p_catalog_item_id: cids[n] });
    await home();
    r = await readList("Apples and Carrots, all in budget.");
    const L5 = sec(r, "Shopping list");
    check("2 items (A): \"Apples and Carrots, all in budget.\" (newest first, each name as the List shows it), no count line", L5?.title === "Apples and Carrots, all in budget." && L5?.subs.length === 0, JSON.stringify(L5));
    const fits = await p.evaluate(() => document.scrollingElement.scrollHeight - innerHeight);
    if (fits <= 8) check("E: a Home that doesn't scroll keeps the Helm full", !(await p.evaluate(() => document.querySelector("nav.helm").classList.contains("compact"))), `overflow ${fits} px`);
    else log(`NOTE  2 items: Home still scrolls (${fits} px), so the "doesn't scroll" case isn't reached here`);
    await shotBoth("calm-2-items");

    // ── Coming up's share of the list's number (Dan 2026-12-23) — a hosted event is in the All view's count ──
    const until = async (ok) => { let v = null; for (let i = 0; i < 16; i++) { await home(); v = await read(); if (ok(v)) break; await sleep(500); } return v; };
    const evLine = (v) => (sec(v, "Coming up")?.subs || []).join(" | ");
    eventId = await rpc("create_event", { p_name: "Holiday dinner", p_starts_on: plus(5), p_ends_on: plus(5), p_host_household_id: HH });
    for (const n of EVENT_ITEMS) await rpc("adjust_list_item_quantity", { p_household_id: eventId, p_catalog_item_id: cids[n], p_delta: 1, p_price_per_unit: null });
    r = await until((v) => /^5 things to get/.test(sec(v, "Shopping list")?.title || "") && !!sec(v, "Coming up"));
    check("share: home 2 + the event's 3 — the list \"5 things to get…\", Coming up \"3 of those 5\"", /^5 things to get/.test(sec(r, "Shopping list")?.title || "") && evLine(r) === "3 of those 5", JSON.stringify({ list: sec(r, "Shopping list")?.title, event: evLine(r) }));
    await shotBoth("calm-share");
    for (const n of ["Carrots", "Apples"]) await rpc("remove_list_item", { p_household_id: HH, p_catalog_item_id: cids[n] });
    r = await until((v) => !/things to get/.test(sec(v, "Shopping list")?.title || "x things to get") && !!sec(v, "Coming up"));
    check("share: the list names the event's 3 (no number) — Coming up keeps today's \"3 things to get\"", !/\d/.test(sec(r, "Shopping list")?.title || "1") && evLine(r) === "3 things to get", JSON.stringify({ list: sec(r, "Shopping list")?.title, event: evLine(r) }));
    await rpc("adjust_list_item_quantity", { p_household_id: eventId, p_catalog_item_id: cids[extra[0]], p_delta: 1, p_price_per_unit: null });
    r = await until((v) => /^4 things to get/.test(sec(v, "Shopping list")?.title || ""));
    check("share: every open item is the event's — the list \"4 things to get…\", Coming up \"All 4 are for this\"", /^4 things to get/.test(sec(r, "Shopping list")?.title || "") && evLine(r) === "All 4 are for this", JSON.stringify({ list: sec(r, "Shopping list")?.title, event: evLine(r) }));
    await shotBoth("calm-share-all");

    // ── prefs: Profile → Display (Text size, Lettering), Shopping (Show prices) ──
    await p.evaluate(() => document.querySelector('button[aria-label="Open profile"]')?.click()); await sleep(1500);
    const pr = await p.evaluate(() => {
      const t = (e) => (e?.textContent || "").replace(/\s+/g, " ").trim();
      const g = document.querySelector(".op-lettering");
      const sheet = g?.closest('[role="dialog"]') || document.body;
      const txt = t(sheet);
      const choices2 = g ? [...g.querySelectorAll(".op-lettering-choice")].map((c) => ({ label: t(c), family: getComputedStyle(c).fontFamily.split(",")[0], on: c.classList.contains("on") })) : [];
      return { display: txt.indexOf("Display"), text: txt.indexOf("Text size"), lettering: txt.indexOf("Lettering"), shopping: txt.indexOf("Shopping"), prices: txt.indexOf("Show estimate & goal"), choices: choices2 };
    });
    check("prefs: Display → Text size → Lettering, then Shopping → Show estimate & goal", pr.display >= 0 && pr.display < pr.text && pr.text < pr.lettering && pr.lettering < pr.shopping && pr.shopping < pr.prices, JSON.stringify(pr));
    check("prefs: four Lettering choices, each in its own hand, one on", pr.choices.length === 4 && new Set(pr.choices.map((c) => c.family)).size === 4 && pr.choices.filter((c) => c.on).length === 1, JSON.stringify(pr.choices));
    const fam = () => p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--op-font-household").trim());
    const f0 = await fam();
    await p.evaluate(() => [...document.querySelectorAll(".op-lettering-choice")].find((c) => c.textContent.trim() === "Print")?.click()); await sleep(800);
    const f1 = await fam();
    check("prefs: Print chosen — the label face changes and is kept (op_lettering = print)", f0 !== f1 && /Patrick Hand/.test(f1) && (await p.evaluate(() => localStorage.getItem("op_lettering"))) === "print", JSON.stringify({ f0, f1 }));
    await p.evaluate(() => [...document.querySelectorAll(".op-lettering-choice")].find((c) => c.textContent.trim() === "Ballpoint")?.click()); await sleep(500);
    await mask();
  } catch (e) {
    check("the walk ran to its end", false, e.message);
  } finally {
    if (eventId) await rpc("delete_household", { p_household_id: eventId }).catch((e) => log(`NOTE  event delete: ${e.message}`));
    for (const id of mealIds) {
      await rest("PATCH", `meal_placements?household_id=eq.${HH}&meal_id=eq.${id}&skipped_at=is.null&cooked_at=is.null`, { skipped_at: new Date().toISOString() }).catch(() => {});
      await rest("PATCH", `meals?id=eq.${id}`, { deleted_at: new Date().toISOString() }).catch((e) => log(`NOTE  meal delete: ${e.message}`));
    }
    if (HH) {
      for (const id of Object.values(cids)) await rpc("remove_list_item", { p_household_id: HH, p_catalog_item_id: id }).catch(() => {});
      await rest("PATCH", `households?id=eq.${HH}`, { budget_goal: goal0 }).catch(() => {});
      if (photoSet) {
        await rest("PATCH", `households?id=eq.${HH}`, { photo_path: null, banner_wordmark: "large" }).catch((e) => log(`NOTE  photo_path: ${e.message}`));
        await storage("DELETE", `household-photos/${HH}/header.jpg`).catch((e) => log(`NOTE  photo delete: ${e.message}`));
      }
    }
    await p.evaluate((vals) => { ["op_lettering", "op_showPrices", "op_list_text_size"].forEach((k, i) => { if (vals[i] === null) localStorage.removeItem(k); else localStorage.setItem(k, vals[i]); }); }, [letter0, prices0, size0]).catch(() => {});
  }
  log(`${checks - fails}/${checks} ${fails ? "FAIL" : "ALL PASS"}`);
  b.disconnect();
})().catch((e) => { console.error(e); process.exit(1); });
