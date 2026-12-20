// toast-place.js — ONE TOAST PLACEMENT (Dan 2026-12-19, prompt 105e71c): every toast in the one host (the bottom status
// stack, a <body> child), bottom-centred in the same place, fully visible and tappable. Phone view 390×844, flag-on (one
// add) build, signed in; local or `remote`.
// The keyboard is simulated as sheet-keyboard.js does: headless Chrome never shrinks visualViewport, so a stand-in is put
// in place before the app loads, its height innerHeight minus a keyboard the walk sets (window.__opKb(px)).
//   a  nothing open: the List's swipe-remove → "{item} off the list · Undo": in the host, wholly on screen, 92 px over the
//      bottom (150 with the Wrap Up bar), never the top half; the Undo is what a finger at its centre hits; a real tap on
//      it puts the row back (the List and the server)
//   c  a sheet open (View & filter): the empty category's trash → "Category deleted · Undo": the same place as (a), over
//      the sheet (the Undo is hit, not the sheet); a real tap brings the category back (the sheet's rows and the server)
//   b  the keyboard up (380 px) with that sheet open, its New category field focused: the same toast sits 12 px above the
//      keyboard, wholly inside the visible area, tappable; Undo brings it back
// Tidy: the walk's category deleted (the app's RPC) and its item off the list, read back.
const lib = require("../lib.js");
const nav = require("../oneadd-nav.js");
const { restFor } = require("./rest.js");
const REMOTE = process.argv[2] === "remote";
const BASE = REMOTE ? lib.DEV_URL : require("./use-local.js").LOCAL_URL;
const HOUSE = process.env.OP_HOUSE || "Cody Test House";
const { sleep, log, connect, firstPage } = lib;

let checks = 0, fails = 0;
const check = (name, ok, detail = "") => { checks++; if (!ok) fails++; log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`); };
const stamp = Date.now().toString(36).slice(-5);
const CAT = `TP Cat ${stamp}`;
const ITEM = "Carrots";   // a seed item
const SHEET = '[role=dialog][aria-label="View and filter"]';
const KB = 380, W = 390, H = 844, VIS = H - KB;
const waitFor = async (fn, ms = 8000, step = 150) => { const t0 = Date.now(); let v; while (Date.now() - t0 < ms) { v = await fn(); if (v) return v; await sleep(step); } return v; };

// the stand-in visual viewport (installed before every document of the page)
const FAKE_VV = () => {
  const et = new EventTarget();
  let kb = 0;
  const vv = {
    get width() { return window.innerWidth; }, get height() { return window.innerHeight - kb; },
    get offsetTop() { return 0; }, get offsetLeft() { return 0; }, get pageTop() { return window.scrollY; }, get pageLeft() { return window.scrollX; }, get scale() { return 1; },
    addEventListener: (...a) => et.addEventListener(...a), removeEventListener: (...a) => et.removeEventListener(...a), dispatchEvent: (e) => et.dispatchEvent(e),
  };
  Object.defineProperty(window, "visualViewport", { configurable: true, get: () => vv });
  window.__opKb = (px) => { kb = px; et.dispatchEvent(new Event("resize")); };
};

// the toast carrying an Undo, where it is, and what a finger at the Undo's centre would hit
const geo = (p) => p.evaluate(() => {
  const btn = [...document.querySelectorAll("button")].find((b) => /^undo$/i.test(b.textContent.trim()) && b.offsetParent);
  if (!btn) return null;
  const host = document.querySelector("body > .bottom-stack");
  const toast = btn.closest(".op-toast, .check-undo, .pick-toast") || btn.parentElement;
  const r = (e) => { const q = e.getBoundingClientRect(); return { top: Math.round(q.top), bottom: Math.round(q.bottom), left: Math.round(q.left), right: Math.round(q.right) }; };
  const b = btn.getBoundingClientRect();
  const hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
  return { text: toast.innerText.replace(/\s+/g, " ").trim(), inHost: !!host && host.contains(btn), toast: r(toast), stack: host ? r(host) : null,
    x: Math.round(b.left + b.width / 2), y: Math.round(b.top + b.height / 2), hit: !!hit && (hit === btn || btn.contains(hit)), hitWas: hit ? `${hit.tagName}.${hit.className}`.slice(0, 60) : null,
    ih: window.innerHeight, iw: window.innerWidth, wrapbar: !!document.querySelector(".wrapbar"), kbInset: host ? host.style.getPropertyValue("--op-kb-inset") : null };
});
// wholly on screen, inside the visible area (vis: the visible height)
const whole = (g, vis) => !!g && g.toast.top >= 0 && g.toast.bottom <= vis && g.toast.left >= 0 && g.toast.right <= g.iw;

(async () => {
  const b = await connect(); const p = await firstPage(b);
  await p.setViewport({ width: W, height: H, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await p.evaluateOnNewDocument(FAKE_VV);
  await p.goto(`${BASE}?tp=${Date.now()}#/shop`, { waitUntil: "networkidle2" }); await sleep(2500);
  const { rest, rpc } = restFor(p);
  const HH = (await rest("GET", `households?select=id&name=eq.${encodeURIComponent(HOUSE)}&deleted_at=is.null`))[0]?.id;
  if (!HH) { log(`FAIL  no household "${HOUSE}"`); process.exit(1); }
  const cid = (await rest("GET", `catalog_items?select=id&is_global=eq.true&deleted_at=is.null&name=eq.${ITEM}`))[0]?.id;
  const saved = async () => (await rest("GET", `household_categories?select=name&household_id=eq.${HH}`)).map((r) => r.name);
  const live = async () => (await rest("GET", `list_items?select=id,quantity,deleted_at&household_id=eq.${HH}&catalog_item_id=eq.${cid}&deleted_at=is.null`))[0] || null;
  const rowOn = () => p.evaluate((n) => [...document.querySelectorAll(".list-item")].some((r) => !r.closest(".tray-body") && r.offsetParent && (r.querySelector(".li-name")?.childNodes[0]?.textContent || "").trim() === n), ITEM);
  const catRow = () => p.evaluate((SHEET, CAT) => [...document.querySelectorAll(`${SHEET} [aria-labelledby="manage-categories"] [role="listitem"]`)].some((x) => (x.querySelector('button[aria-label="Rename this category"] span')?.textContent || "").includes(CAT)), SHEET, CAT);
  const trashCat = () => p.evaluate((SHEET, CAT) => {
    const row = [...document.querySelectorAll(`${SHEET} [aria-labelledby="manage-categories"] [role="listitem"]`)].find((x) => (x.querySelector('button[aria-label="Rename this category"] span')?.textContent || "").includes(CAT));
    const t = row?.querySelector('button[aria-label="Delete this category"]'); t?.click(); return !!t;
  }, SHEET, CAT);
  const tidy = async () => {
    await rpc("remove_list_item", { p_household_id: HH, p_catalog_item_id: cid }).catch(() => {});
    for (const n of await saved()) if (n.startsWith("TP Cat ")) await rpc("delete_household_category", { p_household_id: HH, p_name: n, p_move_to: "Pantry" }).catch(() => {});
  };
  try {
    if (!cid) throw new Error(`no seed item ${ITEM}`);
    if (!(await nav.isOneAdd(p))) throw new Error("not a one-add build");
    await tidy();

    // ── a: nothing open — the List's swipe-remove ──
    await rpc("adjust_list_item_quantity", { p_household_id: HH, p_catalog_item_id: cid, p_delta: 1 });
    await p.goto(`${BASE}?tp=${Date.now()}#/shop`, { waitUntil: "networkidle2" }); await sleep(2500);
    check(`a: set-up — ${ITEM} is on the List`, !!(await waitFor(rowOn, 8000)));
    await p.evaluate((n) => [...document.querySelectorAll(".list-item")].find((r) => !r.closest(".tray-body") && r.offsetParent && (r.querySelector(".li-name")?.childNodes[0]?.textContent || "").trim() === n)?.scrollIntoView({ block: "center" }), ITEM);
    await sleep(400);
    const at = await p.evaluate((n) => { const r = [...document.querySelectorAll(".list-item")].find((x) => !x.closest(".tray-body") && x.offsetParent && (x.querySelector(".li-name")?.childNodes[0]?.textContent || "").trim() === n); const q = r.getBoundingClientRect(); return { x: q.left + q.width * 0.7, y: q.top + q.height / 2 }; }, ITEM);
    await lib.touchDrag(p, at.x, at.y, at.x - 160, at.y, 10); await sleep(700);
    const ga = await waitFor(() => geo(p), 3000, 100);
    const gapA = ga && ga.stack ? ga.ih - ga.stack.bottom : null;
    const wantA = ga && ga.wrapbar ? 150 : 92;
    check("a: the swipe's toast with Undo is in the one host", !!ga && ga.inHost && /off the list/.test(ga.text), JSON.stringify(ga && { text: ga.text, inHost: ga.inHost }));
    check(`a: wholly on screen, ${wantA} px over the bottom (${ga && ga.wrapbar ? "the Wrap Up bar" : "the Helm"}), never in the top half`, whole(ga, H) && gapA === wantA && ga.toast.top > H / 2, JSON.stringify(ga && { toast: ga.toast, gap: gapA }));
    check("a: the Undo is what a finger at its centre hits", !!ga && ga.hit, ga && ga.hitWas);
    if (ga) await p.touchscreen.tap(ga.x, ga.y);
    const backA = await waitFor(async () => (await rowOn()) && (await live()), 6000, 250);
    check(`a: a tap on Undo puts ${ITEM} back (the List and the server)`, !!backA, JSON.stringify(await live()));

    // ── c: a sheet open — View & filter's "Category deleted · Undo" ──
    await nav.openFeeder(p, BASE);
    await p.evaluate(() => document.querySelector('.item-picker .pick-tool[aria-label="View and filter"]')?.click());
    await lib.waitSel(p, SHEET, { visible: true }); await sleep(500);
    await p.evaluate((SHEET) => [...document.querySelectorAll(`${SHEET} .cat-pill-new`)].find((x) => /New category/.test(x.textContent))?.click(), SHEET);
    // the Category sheet (2026-12-20, prompt 11922e9): New category types in its own sheet, which closes on Create
    await lib.waitSel(p, '[role=dialog].op-cat-sheet input[aria-label="Category"]', { visible: true });
    await p.type('[role=dialog].op-cat-sheet input[aria-label="Category"]', CAT, { delay: 8 });
    await p.evaluate(() => document.querySelector("[role=dialog].op-cat-sheet .op-cat-sheet-go")?.click());
    const made = await waitFor(async () => (await catRow()) && (await saved()).includes(CAT), 8000, 300);
    check("c: set-up — the walk's empty category is made (the sheet and the server)", !!made, JSON.stringify(await saved()));
    await p.evaluate(() => document.activeElement?.blur?.()); await sleep(300);
    check("c: trash the empty category", await trashCat());
    const gc = await waitFor(() => geo(p), 3000, 100);
    const gapC = gc && gc.stack ? gc.ih - gc.stack.bottom : null;
    check('c: "Category deleted" with Undo is in the one host', !!gc && gc.inHost && /Category deleted/.test(gc.text), JSON.stringify(gc && { text: gc.text, inHost: gc.inHost }));
    check("c: wholly on screen in the same place as with nothing open (92 px over the bottom), never the top", whole(gc, H) && gapC === 92 && gc.toast.top > H / 2, JSON.stringify(gc && { toast: gc.toast, gap: gapC }));
    check("c: over the sheet — the Undo is what a finger at its centre hits", !!gc && gc.hit, gc && gc.hitWas);
    if (gc) await p.touchscreen.tap(gc.x, gc.y);
    const backC = await waitFor(async () => (await catRow()) && (await saved()).includes(CAT), 6000, 300);
    check("c: a tap on Undo brings the category back (the sheet's rows and the server)", !!backC, JSON.stringify(await saved()));

    // ── b: the keyboard up over that sheet ──
    // View & filter has no text field since 2026-12-20 (New category is its own sheet), so the field is the Category
    // sheet's, opened over View & filter; the trash under it is tapped through the DOM — what this walks is where the
    // toast sits with the keyboard up.
    await p.evaluate((SHEET) => [...document.querySelectorAll(`${SHEET} .cat-pill-new`)].find((x) => /New category/.test(x.textContent))?.click(), SHEET);
    await lib.waitSel(p, '[role=dialog].op-cat-sheet input[aria-label="Category"]', { visible: true });
    await p.evaluate(() => document.querySelector('[role=dialog].op-cat-sheet input[aria-label="Category"]')?.focus());
    await p.evaluate((kb) => window.__opKb(kb), KB); await sleep(700);
    check("b: set-up — the Category sheet's field is focused with the keyboard up", await p.evaluate(() => document.querySelector("[role=dialog].op-cat-sheet")?.contains(document.activeElement) && document.activeElement.tagName === "INPUT"));
    check("b: trash the empty category (keyboard still up)", await trashCat());
    const gb = await waitFor(() => geo(p), 3000, 100);
    check('b: "Category deleted" with Undo is in the one host', !!gb && gb.inHost && /Category deleted/.test(gb.text), JSON.stringify(gb && { text: gb.text, inHost: gb.inHost }));
    check(`b: 12 px above the keyboard, wholly inside the visible ${VIS} px`, whole(gb, VIS) && !!gb.stack && gb.stack.bottom === VIS - 12 && gb.kbInset === `${KB}px`, JSON.stringify(gb && { toast: gb.toast, stackBottom: gb.stack ? gb.stack.bottom : null, kbInset: gb.kbInset }));
    check("b: the Undo is what a finger at its centre hits", !!gb && gb.hit, gb && gb.hitWas);
    if (gb) await p.touchscreen.tap(gb.x, gb.y);
    const backB = await waitFor(async () => (await catRow()) && (await saved()).includes(CAT), 6000, 300);
    check("b: a tap on Undo brings the category back", !!backB, JSON.stringify(await saved()));
    await p.evaluate(() => window.__opKb(0)); await sleep(500);
    const down = await p.evaluate(() => document.querySelector("body > .bottom-stack")?.style.getPropertyValue("--op-kb-inset"));
    check("b: keyboard down — the lift is gone", down === "", `--op-kb-inset "${down}"`);
    await p.evaluate(() => document.querySelector("[role=dialog].op-cat-sheet .sheet-close")?.click()); await sleep(300);
    await p.evaluate((SHEET) => document.querySelector(`${SHEET} .lib-show`)?.click(), SHEET); await sleep(400);
    await nav.closeFeeder(p);
  } catch (e) {
    check("the walk ran to its end", false, e.message);
  } finally {
    await tidy().catch((e) => log(`NOTE  tidy: ${e.message}`));
    const left = { cats: (await saved().catch(() => [])).filter((n) => n.startsWith("TP Cat ")), item: await live().catch(() => "?") };
    check("tidy: the walk's category and item are gone (read back)", left.cats.length === 0 && !left.item, JSON.stringify(left));
    log(fails ? `${checks - fails}/${checks} FAIL` : `${checks}/${checks} ALL PASS`);
    b.disconnect();
    process.exit(fails ? 1 : 0);
  }
})();
