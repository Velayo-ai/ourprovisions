// One add: the aisle sheet in Add to our list scrolls by touch (prod bug, Dan's iPhone 2026-12-15 00:05 on 67d8019:
// the "Add “…” to" sheet opened, but its aisles wouldn't scroll, so those below Beverages couldn't be reached).
// Cause: ItemSearchView's no-leak touchmove guard cancelled every drag that didn't start in the view's own list or a
// sideways rail. Fix: the sheet's list carries data-scroller="y", and the guard treats it as a list.
// Phone view, touch emulation, real touch events through CDP Input.dispatchTouchEvent (never a wheel, never a JS
// scrollTop). The keyboard is emulated as sheet-frame does (visualViewport wrapped, its height minus 380 px).
//   A. keyboard down (a short phone, 390×560, so the aisles overflow): the pill opens the sheet; a finger swipe up on its list scrolls it; a tap on the backdrop closes it
//   B. keyboard up: the field focused, a new name typed ("Gala apples …", guessed Produce), the pill opens the sheet
//      - the pill puts the keyboard away (Dan 2026-12-18: the field blurs; the emulation drops the keyboard on blur,
//        as iOS does): the view has the whole screen, and the sheet's "Add “…” to" title is wholly visible
//      - the title's name in the primary ink (#2C1A0E), the rest muted, one size; the pill has no aria-label (its text
//        names the aisle), only the fixed hint "Change the aisle" (Dan 2026-12-19)
//      - built-ins read in full in the sheet ("Bakery & Bread"); the rail, before typing, keeps the short "Bakery"
//      - finger swipes scroll the list to its end (when it overflows); the last aisle is Other (Dan 2026-12-15:
//        always last), wholly visible; one more swipe at the end moves nothing behind it
//      - a tap on Other closes the sheet, the pill reads Other, the keyboard stays away
//      - the + Add row adds it: catalog row in Other, on the list
//      - all along, the page behind never moved (window.scrollY, the view's top, the list behind's scrollTop)
// Tidy: the new item off the list and deleted (remove_list_item / delete_custom_catalog_item), read back.
// Flag-on (one add) build, signed in; local or `remote`.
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
const NAME = `Gala apples ${stamp}s`;   // guessed Produce, so picking Other is a real change
const KB_PX = 380;

// A one-finger swipe from (x0, y0) to (x1, y1) in `steps` moves, as touch events.
async function swipe(cdp, x0, y0, x1, y1, steps = 12) {
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: x0, y: y0 }] });
  for (let i = 1; i <= steps; i++) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x0 + ((x1 - x0) * i) / steps, y: y0 + ((y1 - y0) * i) / steps }] });
    await sleep(16);
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await sleep(600);
}

(async () => {
  const b = await connect(); const p = await firstPage(b);
  await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const cdp = await p.createCDPSession();
  const { rest, rpc } = restFor(p);
  const field = ".item-picker .item-search-field input";
  const HH = (await rest("GET", `households?select=id&name=eq.${encodeURIComponent(HOUSE)}&deleted_at=is.null`))[0]?.id;
  const catalogRow = async (name) => (await rest("GET", `catalog_items?select=id,name,category,is_global&name=eq.${encodeURIComponent(name)}&deleted_at=is.null`))[0] || null;
  const onList = async (id) => (await rest("GET", `list_items?select=quantity&household_id=eq.${HH}&catalog_item_id=eq.${id}&quantity=gt.0&status=neq.bought&deleted_at=is.null`)).length > 0;
  // the keyboard emulation (sheet-frame's): the real visualViewport, minus __opKb(px) from its height
  const kbScript = await p.evaluateOnNewDocument(() => {
    const real = window.visualViewport; if (!real) return;
    const et = new EventTarget(); let kb = 0;
    const fake = {
      get height() { return real.height - kb; }, get width() { return real.width; }, get offsetTop() { return real.offsetTop; },
      get offsetLeft() { return real.offsetLeft; }, get pageTop() { return real.pageTop; }, get pageLeft() { return real.pageLeft; }, get scale() { return real.scale; },
      addEventListener: (...a) => { et.addEventListener(...a); real.addEventListener(...a); },
      removeEventListener: (...a) => { et.removeEventListener(...a); real.removeEventListener(...a); },
      dispatchEvent: (e) => et.dispatchEvent(e),
    };
    Object.defineProperty(window, "visualViewport", { configurable: true, get: () => fake });
    window.__opKb = (px) => { kb = px; et.dispatchEvent(new Event("resize")); };
    // iOS puts the keyboard away when the focused field blurs
    document.addEventListener("focusout", (e) => { if (kb && e.target && e.target.tagName === "INPUT") { kb = 0; et.dispatchEvent(new Event("resize")); } }, true);
  });
  const type = async (text) => {
    await p.evaluate((sel) => { const i = document.querySelector(sel); i.focus(); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set; set.call(i, ""); i.dispatchEvent(new Event("input", { bubbles: true })); }, field);
    if (text) await p.type(field, text, { delay: 12 });
    await sleep(500);
  };
  // where everything is: the page behind, the view, the sheet and its list, the visible area
  const state = () => p.evaluate((fieldSel) => {
    const v = document.querySelector(".item-picker"), behind = v.querySelector(".ask-search-list");
    const sh = v.querySelector(".pick-aisle-sheet"), sl = sh?.querySelector(".pick-aisle-sheet-list");
    const opts = sl ? [...sl.querySelectorAll(".pick-aisle-opt")] : [];
    const last = opts[opts.length - 1], vv = window.visualViewport;
    const r = (e) => { if (!e) return null; const q = e.getBoundingClientRect(); return { top: Math.round(q.top), bottom: Math.round(q.bottom), x: Math.round(q.left + q.width / 2), y: Math.round(q.top + q.height / 2), h: Math.round(q.height) }; };
    const sr = r(sl), lr = r(last);
    return {
      scrollY: window.scrollY, docTop: document.scrollingElement.scrollTop, viewTop: Math.round(v.getBoundingClientRect().top), viewH: Math.round(v.getBoundingClientRect().height),
      behindTop: Math.round(behind.scrollTop), vvBottom: Math.round(vv.offsetTop + vv.height),
      sheet: r(sh), list: sr, mark: sl ? sl.getAttribute("data-scroller") : null,
      top: sl ? Math.round(sl.scrollTop) : null, max: sl ? sl.scrollHeight - sl.clientHeight : null,
      labels: opts.map((o) => (o.querySelector(".pick-aisle-opt-label")?.textContent || "").trim()),
      head: r(sh?.querySelector(".pick-aisle-sheet-head")), headText: (sh?.querySelector(".pick-aisle-sheet-head")?.textContent || "").trim(),
      headClipped: (() => { const h = sh?.querySelector(".pick-aisle-sheet-head"); return !h || h.scrollWidth > h.clientWidth + 1 || h.scrollHeight > h.clientHeight + 1; })(),
      rail: [...v.querySelectorAll(".feeder-rail .cat-pill.txt")].map((x) => x.textContent.trim()),
      n: opts.length, lastLabel: last ? (last.querySelector(".pick-aisle-opt-label")?.textContent || "").trim() : null, lastBox: lr,
      lastVisible: !!lr && !!sr && lr.top >= sr.top - 1 && lr.bottom <= sr.bottom + 1,
      pill: v.querySelector(".pick-aisle-pill")?.textContent.replace("▾", "").replace(/\s+/g, " ").trim() || null,
      pillBox: r(v.querySelector(".pick-aisle-pill")), addBox: r(v.querySelector(".pick-add-new")),
      pillAria: v.querySelector(".pick-aisle-pill")?.getAttribute("aria-label") ?? null,
      pillHint: (() => { const id = v.querySelector(".pick-aisle-pill")?.getAttribute("aria-describedby"); return id ? (document.getElementById(id)?.textContent || "").trim() : null; })(),
      nameInk: (() => { const e = sh?.querySelector(".pick-aisle-sheet-name"); return e ? getComputedStyle(e).color : null; })(),
      headInk: (() => { const e = sh?.querySelector(".pick-aisle-sheet-head"); return e ? getComputedStyle(e).color : null; })(),
      nameSize: (() => { const e = sh?.querySelector(".pick-aisle-sheet-name"), h = sh?.querySelector(".pick-aisle-sheet-head"); return e && h ? [getComputedStyle(e).fontSize, getComputedStyle(h).fontSize] : null; })(),
      focused: document.activeElement === document.querySelector(fieldSel), value: document.querySelector(fieldSel)?.value,
    };
  }, field);
  const still = (a, z) => a.scrollY === z.scrollY && a.docTop === z.docTop && a.viewTop === z.viewTop && a.behindTop === z.behindTop;
  const where = (s) => JSON.stringify({ scrollY: s.scrollY, docTop: s.docTop, viewTop: s.viewTop, behindTop: s.behindTop });
  let made = null;
  try {
    // a fresh load, so the keyboard emulation is on this document
    await p.goto(BASE + "#/home", { waitUntil: "networkidle2" }); await p.reload({ waitUntil: "networkidle2" }); await sleep(1500);
    await nav.openFeeder(p, BASE);
    const r0 = await state();
    check('the rail (before typing) keeps the short "Bakery", never "Bakery & Bread"', r0.rail.includes("Bakery") && !r0.rail.includes("Bakery & Bread"), JSON.stringify(r0.rail));
    await type(NAME);
    let s = await state();
    check(`"${NAME}": the + Add row with its aisle pill, guessed Produce`, !!s.addBox && s.pill === "Produce", JSON.stringify({ pill: s.pill }));
    check("the pill has no aria-label (its visible text names the aisle); its hint is the fixed \"Change the aisle\"", s.pillAria === null && s.pillHint === "Change the aisle", JSON.stringify({ aria: s.pillAria, hint: s.pillHint }));

    // ── A. keyboard down ── on a short phone (390×560), so the harness house's aisles overflow the sheet
    await p.setViewport({ width: 390, height: 560, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); await sleep(800);
    await p.evaluate(() => document.querySelector(".item-picker .pick-aisle-pill").click()); await sleep(500);
    let a = await state();
    check("A · keyboard down: the pill opens the sheet; its list is marked data-scroller=\"y\" and overflows", !!a.sheet && a.mark === "y" && a.max > 20, JSON.stringify({ n: a.n, max: a.max, mark: a.mark }));
    if (a.list && a.max > 20) {
      await swipe(cdp, a.list.x, a.list.bottom - 12, a.list.x, a.list.top + 12);
      const a2 = await state();
      check("A · a finger swipe up on the sheet's list scrolls it", a2.top > a.top + 20, `scrollTop ${a.top} → ${a2.top} (max ${a2.max})`);
      check("A · … and the page behind didn't move", still(a, a2), `${where(a)} → ${where(a2)}`);
    }
    await p.touchscreen.tap(195, Math.max(20, (a.sheet ? a.sheet.top : 300) - 60)); await sleep(500);
    check("A · a tap on the backdrop closes the sheet", !(await p.$(".item-picker .pick-aisle-sheet")));
    await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); await sleep(800);

    // ── B. keyboard up ──
    await p.evaluate((sel) => document.querySelector(sel).focus(), field);
    await p.evaluate((kb) => window.__opKb(kb), KB_PX); await sleep(700);
    let z = await state();
    check(`B · keyboard up (${KB_PX} px): the view follows the visible area`, z.focused && Math.abs(z.viewTop + z.viewH - z.vvBottom) <= 2, JSON.stringify({ viewTop: z.viewTop, viewH: z.viewH, vvBottom: z.vvBottom, focused: z.focused }));
    await p.touchscreen.tap(z.pillBox.x, z.pillBox.y); await sleep(600);
    let s0 = await state();
    check("B · a tap on the pill opens the sheet and puts the keyboard away (the field blurred)", !!s0.sheet && !s0.focused, JSON.stringify({ sheet: !!s0.sheet, focused: s0.focused }));
    check("B · the keyboard away: the view has the whole screen", s0.vvBottom === 844 && Math.abs(s0.viewTop + s0.viewH - s0.vvBottom) <= 2, JSON.stringify({ viewTop: s0.viewTop, viewH: s0.viewH, vvBottom: s0.vvBottom }));
    check(`B · the sheet's title "Add “…” to" is wholly visible, not clipped`, !!s0.head && s0.head.top >= Math.max(0, s0.sheet.top) && s0.head.bottom <= s0.vvBottom && !s0.headClipped && s0.headText.startsWith("Add “") && s0.headText.endsWith("” to"), JSON.stringify({ head: s0.head, sheet: s0.sheet, clipped: s0.headClipped, text: s0.headText.length }));
    check("B · the title: the item's name in the primary ink (#2C1A0E), the rest muted (#8a7a60), same size", s0.nameInk === "rgb(44, 26, 14)" && s0.headInk === "rgb(138, 122, 96)" && !!s0.nameSize && s0.nameSize[0] === s0.nameSize[1], JSON.stringify({ name: s0.nameInk, head: s0.headInk, size: s0.nameSize }));
    check("B · the sheet sits inside the visible area", !!s0.sheet && s0.sheet.bottom <= s0.vvBottom + 1 && s0.sheet.top >= 0, JSON.stringify({ sheet: s0.sheet, vvBottom: s0.vvBottom }));
    check('B · built-ins read in full in the sheet: "Bakery & Bread", never the short "Bakery"', s0.labels.includes("Bakery & Bread") && !s0.labels.includes("Bakery"), JSON.stringify(s0.labels));
    // swipe up until the end (at most 8 swipes)
    let s1 = s0, first = null;
    for (let i = 0; i < 8 && s1.top < s1.max - 1; i++) {
      await swipe(cdp, s1.list.x, s1.list.bottom - 10, s1.list.x, s1.list.top + 10);
      const nx = await state();
      if (first === null) first = nx.top;
      if (nx.top === s1.top) { s1 = nx; break; }
      s1 = nx;
    }
    if (s0.max > 20) check("B · a finger swipe up scrolls the sheet's list", first !== null && first > s0.top + 20, `scrollTop ${s0.top} → ${first}`);
    else log(`(B · the list fits the full-height sheet: ${s0.n} aisles, nothing to scroll; A covers the scroll)`);
    check("B · swiped to its end, the last aisle is Other, wholly visible", s1.top >= s1.max - 1 && s1.lastLabel === "Other" && s1.lastVisible, JSON.stringify({ top: s1.top, max: s1.max, last: s1.lastLabel, lastBox: s1.lastBox, list: s1.list }));
    await swipe(cdp, s1.list.x, s1.list.bottom - 10, s1.list.x, s1.list.top + 10);
    const s2 = await state();
    check("B · one more swipe at its end: nothing behind moves (no chain out)", s2.top === s1.top && still(s0, s2), `${where(s0)} → ${where(s2)} · sheet ${s1.top} → ${s2.top}`);
    await p.touchscreen.tap(s2.lastBox.x, s2.lastBox.y); await sleep(600);
    const s3 = await state();
    check("B · a tap on Other closes the sheet; the pill reads Other; the keyboard stays away", !s3.sheet && s3.pill === "Other" && !s3.focused && s3.vvBottom === 844, JSON.stringify({ sheet: !!s3.sheet, pill: s3.pill, focused: s3.focused }));
    await p.touchscreen.tap(s3.addBox.x, s3.addBox.y); await sleep(2800);
    made = await catalogRow(NAME);
    check("B · the + Add row adds it in Other, on the list", !!made && made.category === "Other" && !made.is_global && await onList(made.id), JSON.stringify(made));
    const s4 = await state();
    check("B · the page behind never moved, start to end", still(z, s4) && s4.scrollY === 0, `${where(z)} → ${where(s4)}`);
    await p.evaluate(() => window.__opKb(0)); await sleep(400);
  } catch (e) {
    check("the walk ran to the end", false, e.message);
  } finally {
    await p.evaluate(() => window.__opKb && window.__opKb(0)).catch(() => {});
    await nav.closeFeeder(p).catch(() => {});
    if (!made) made = await catalogRow(NAME).catch(() => null);
    if (made) {
      await rpc("remove_list_item", { p_household_id: HH, p_catalog_item_id: made.id }).catch((e) => log(`unlist: ${e.message}`));
      await rpc("delete_custom_catalog_item", { p_household_id: HH, p_catalog_item_id: made.id }).catch((e) => log(`delete: ${e.message}`));
    }
    const left = await catalogRow(NAME);
    const live = await rest("GET", `list_items?select=id&household_id=eq.${HH}&quantity=gt.0&status=neq.bought&deleted_at=is.null`);
    check("tidied: the new item deleted, nothing left on the list", !left && live.length === 0, `left ${left ? left.name : "none"} · live rows ${live.length}`);
    await p.removeScriptToEvaluateOnNewDocument(kbScript.identifier).catch(() => {});
    await p.goto(BASE + "#/home", { waitUntil: "networkidle2" }).catch(() => {});
    await p.reload({ waitUntil: "networkidle2" }).catch(() => {});
  }
  log(`${checks - fails}/${checks} ${fails ? "FAIL" : "ALL PASS"}`);
  b.disconnect();
})().catch((e) => { console.error(e); process.exit(1); });
