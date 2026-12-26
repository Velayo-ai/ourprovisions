// New item and New meal with the keyboard up (Dan 2026-12-16, IMG on dev 5866476: New item with 4+ custom categories,
// the keyboard up, the whole sheet scrolled and "New item" and its ✕ went off the top). The fix caps both sheets to the
// visible area above the keyboard (KB_SHEET_MAX: --op-vv-h, which useKeyboardLift sets while a field in a scrim has
// focus), so the scrim has nothing to scroll, the head stays at the top and only the body scrolls, as View & filter.
// Also: New item's name field is autocomplete="off" (iPhone offered "AutoFill Contact" there), and New meal's name.
//
// The keyboard is simulated: headless Chrome has no on-screen keyboard and never shrinks visualViewport, so before the
// app loads the walk puts a stand-in window.visualViewport in place whose height is innerHeight minus a keyboard the
// walk sets (window.__opKb(px)), firing "resize" as iOS does. With no keyboard it reports the real viewport.
// AS iOS DOES IT (2026-12-20, prompts 7e108cb / 11922e9 — the stand-in passed View & filter, the real phone didn't):
// only visualViewport shrinks (innerHeight never moves), and when the focused field would sit under the keyboard
// iOS PANS the visual viewport down to it: offsetTop = how far (at most the keyboard's height), with a "scroll" event.
// The stand-in does the same from the focused field's rect, and the walk's "visible" is the band [offsetTop,
// offsetTop + visible height]. A field near the top never pans (offsetTop 0): that is the rule the Category sheet keeps.
// Phone view 390×844; a 380 px keyboard (iPhone's keyboard + bar), so 464 px stay visible.
//   For each sheet (New item from the List feeder's "+ New item" row, its category grid showing the walk's 5 own
//   aisles; New meal from the Meals feeder's "Create … as a new meal"):
//   - keyboard up with the name field focused: the scrim is fitted to the visible area; the sheet ends inside it; the
//     scrim has nothing to scroll; the ✕ and the title are wholly inside the visible area at the sheet's top
//   - the body scrolls to its end (the last button visible above the keyboard); the scrim still at 0; the head unmoved
//   - keyboard down: the sheet's cap is the 88% it was (taller than with the keyboard)
//   - New item: the name field is autocomplete="off"; New meal: the meal name field too
//   THE CATEGORY CARD (2026-12-20, prompt 11922e9, then af624e2: a compact card at the top over the app's dimmed
//   backdrop, like iOS's "New Folder"), from View & filter, at 390×844 (a 380 px keyboard) and 375×667 (an SE, 300 px):
//   "+ New category", then a tap on one of the walk's own aisles (Edit category, its title with the estimate on: estimates G6, G10; the price field above the keyboard too):
//   - the card opens at the top: its top under the safe area (--op-inset-top + 12 px), its height its content (not the
//     screen's); the field focused, autocomplete / autocorrect off, aria-label "Category" (no "name"); New category's
//     help line, Rename none
//   - keyboard up: no pan needed (offsetTop 0); the card's top hasn't moved; the ✕, the title, the field, Create / Save
//     and Cancel wholly visible above the keyboard; the body not scrolled; the backdrop still covers the WHOLE screen,
//     keyboard area included, never fitted by useKeyboardLift, and the point halfway between the card's bottom and the
//     keyboard is the backdrop itself (no page pixels in a band)
//   - keyboard down: the card where it was; New category closes with Cancel, Rename with a tap on the backdrop (at
//     390×844; at 375×667 the other way round), each onto View & filter, nothing saved
//   View & filter itself has no text field any more (checked).
// The 5 catalog items (one per own aisle) are made with the app's RPC and deleted at the end, read back; both sheets are
// closed with ✕, never saved. Flag-on (one add) build, signed in; local or `remote`.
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
const AISLES = ["Kaa", "Kbb", "Kcc", "Kdd", "Kee"].map((a) => `${a} ${stamp}`);
const ITEMS = AISLES.map((a, i) => [`Harness KB ${i + 1} ${stamp}`, a]);
const KB = 380, W = 390, H = 844, VIS = H - KB;

// the stand-in visual viewport (installed before every document of the page)
const FAKE_VV = () => {
  const et = new EventTarget();
  let kb = 0, pan = 0;
  const vv = {
    get width() { return window.innerWidth; }, get height() { return window.innerHeight - kb; },
    get offsetTop() { return pan; }, get offsetLeft() { return 0; }, get pageTop() { return window.scrollY + pan; }, get pageLeft() { return window.scrollX; }, get scale() { return 1; },
    addEventListener: (...a) => et.addEventListener(...a), removeEventListener: (...a) => et.removeEventListener(...a), dispatchEvent: (e) => et.dispatchEvent(e),
  };
  Object.defineProperty(window, "visualViewport", { configurable: true, get: () => vv });
  // iOS: the keyboard shrinks the visual viewport only; a focused field it would cover is panned into view (offsetTop,
  // at most the keyboard's height, 8 px of air), with a scroll event; the keyboard going pans back to 0
  window.__opKb = (px) => {
    kb = px;
    const f = document.activeElement;
    const isField = f && (f.tagName === "TEXTAREA" || (f.tagName === "INPUT" && !/^(checkbox|radio|button|submit|range)$/i.test(f.type || "")));
    const bottom = isField ? f.getBoundingClientRect().bottom : 0;
    const visible = window.innerHeight - kb;
    pan = kb > 0 && bottom > visible ? Math.min(kb, Math.ceil(bottom - visible + 8)) : 0;
    et.dispatchEvent(new Event("resize"));
    et.dispatchEvent(new Event("scroll"));
  };
  window.__opKbPan = () => pan;
};

async function openSheet(p, which) {
  if (which === "item") {
    await nav.openFeeder(p, BASE);
    const ok = await p.evaluate(() => { const b = document.querySelector(".item-picker .pick-create"); if (!b) return false; b.scrollIntoView({ block: "center" }); b.click(); return true; });
    if (!ok) return "no \"+ New item\" row in the feeder";
  } else {
    await p.goto(BASE + "#/plan", { waitUntil: "networkidle2" }); await sleep(1500);
    await p.evaluate(() => (document.querySelector('.plan-ctl .hdr-action[aria-label="Add a meal to this week"]') || document.querySelector(".plan-welcome-add"))?.click());
    await lib.waitSel(p, ".meals-feeder.open", { visible: true }); await sleep(600);
    const i = await p.$(".meals-feeder .item-search-field input"); if (!i) return "no Meals feeder search";
    await i.type(`KB walk ${stamp}`, { delay: 10 }); await sleep(900);
    const ok = await p.evaluate(() => { const b = document.querySelector(".meals-feeder .meal-create"); if (!b) return false; b.click(); return true; });
    if (!ok) return "no \"Create … as a new meal\" row";
  }
  await sleep(1200);
  return "ok";
}

async function walkSheet(p, which) {
  const NAME = which === "item" ? "New item" : "New meal";
  const SHEET = `[role=dialog][aria-label="${NAME}"]`;
  const st = () => p.evaluate((SHEET) => {
    const sh = document.querySelector(SHEET);
    if (!sh) return null;
    const r = (e) => { if (!e) return null; const q = e.getBoundingClientRect(); return { top: Math.round(q.top), bottom: Math.round(q.bottom), x: Math.round(q.left + q.width / 2), y: Math.round(q.top + q.height / 2), h: Math.round(q.height) }; };
    const ov = sh.closest(".modal-overlay"), body = sh.querySelector(".sheet-body");
    const btns = body ? [...body.querySelectorAll("button")].filter((b) => b.offsetParent) : [];
    const last = btns.length ? btns[btns.length - 1] : null;
    return { sheet: r(sh), x: r(sh.querySelector(".sheet-close")), h2: r(sh.querySelector("h2")), ov: r(ov), ovLift: ov?.getAttribute("data-op-kb-lift") || null,
      ovTop: ov ? Math.round(ov.scrollTop) : null, ovMax: ov ? ov.scrollHeight - ov.clientHeight : null,
      top: body ? Math.round(body.scrollTop) : null, max: body ? body.scrollHeight - body.clientHeight : null, last: r(last), lastText: last?.textContent.trim().slice(0, 30),
      vvh: document.documentElement.style.getPropertyValue("--op-vv-h"), maxH: getComputedStyle(sh).maxHeight,
      active: document.activeElement && sh.contains(document.activeElement) ? document.activeElement.tagName : null,
      cats: [...sh.querySelectorAll(".cat-grid .cat-pill")].map((c) => c.textContent.trim()), pan: window.__opKbPan ? window.__opKbPan() : 0 };
  }, SHEET);
  const o = await openSheet(p, which);
  check(`${NAME}: the sheet opens`, o === "ok" && !!(await p.$(SHEET)), o);
  if (o !== "ok" || !(await p.$(SHEET))) return;
  // the name field focused (New item autofocuses it; New meal has no autoFocus on iOS, so tap its first field)
  await p.evaluate((SHEET) => { const sh = document.querySelector(SHEET); const f = sh.querySelector(".sheet-body input, .sheet-body textarea"); if (f && document.activeElement !== f) f.focus(); }, SHEET);
  if (which === "meal") {
    const mac = await p.evaluate((SHEET) => document.querySelector(SHEET).querySelector('input[placeholder="Taco Night"]')?.getAttribute("autocomplete"), SHEET);
    check("New meal: the meal name field is autocomplete=\"off\" (not a contact field)", mac === "off", `autocomplete=${mac}`);
  }
  if (which === "item") {
    const ac = await p.evaluate((SHEET) => document.querySelector(SHEET).querySelector('input[placeholder="e.g. Kombucha"]')?.getAttribute("autocomplete"), SHEET);
    check("New item: the name field is autocomplete=\"off\" (not a contact field)", ac === "off", `autocomplete=${ac}`);
    const a0 = await st();
    const mine = AISLES.filter((a) => a0.cats.some((c) => c.includes(a)));
    check("New item: the category grid shows the walk's 5 own aisles", mine.length === AISLES.length, `${mine.length}/${AISLES.length} · ${a0.cats.length} pills`);
  }
  const down = await st();
  await p.evaluate((kb) => window.__opKb(kb), KB); await sleep(700);
  const a = await st();
  const inVis = (e) => !!e && e.top >= a.pan && e.bottom <= a.pan + VIS;
  check(`${NAME}: keyboard up — a field in the sheet has focus`, !!a.active, `active ${a.active}`);
  check(`${NAME}: keyboard up — the focused field was already above the keyboard (no pan)`, a.pan === 0, `offsetTop ${a.pan}`);
  check(`${NAME}: keyboard up — the scrim is fitted to the visible area`, a.ovLift === "fit" && a.ov.top === a.pan && a.ov.bottom === a.pan + VIS && a.vvh === `${VIS}px`, JSON.stringify({ lift: a.ovLift, ov: a.ov, vvh: a.vvh, pan: a.pan }));
  // THE WHOLE-SCREEN BACKDROP (prompt 23093b7, Dan's phone: a band of the page above the keyboard): the fitted scrim is
  // transparent and paints its colour on a fixed ::before over the whole screen, so every point below the visible area
  // (the keyboard's place here: the stand-in keyboard is not drawn) is the scrim, never the page.
  const band = await p.evaluate((SHEET, VIS) => {
    const ov = document.querySelector(SHEET)?.closest(".modal-overlay");
    if (!ov) return null;
    const hits = [VIS + 4, VIS + Math.round((innerHeight - VIS) / 2), innerHeight - 4].map((y) => {
      const e = document.elementFromPoint(Math.round(innerWidth / 2), y);
      return e === ov ? "scrim" : e ? String(e.className || e.tagName).slice(0, 40) : null; });
    const b = getComputedStyle(ov, "::before");
    return { hits, own: getComputedStyle(ov).backgroundColor, before: b.backgroundColor, pos: b.position, z: b.zIndex };
  }, SHEET, VIS);
  check(`${NAME}: keyboard up — the backdrop covers the whole screen: below the visible area is the scrim (its colour on a fixed ::before), never the page`,
    !!band && band.hits.every((h) => h === "scrim") && band.before === "rgba(44, 26, 14, 0.55)" && band.pos === "fixed" && band.own === "rgba(0, 0, 0, 0)", JSON.stringify(band));
  check(`${NAME}: keyboard up — the sheet ends inside the visible area (capped to it, less the scrim's padding)`, inVis(a.sheet) && a.sheet.h <= VIS - 40 + 1, JSON.stringify({ sheet: a.sheet, maxH: a.maxH }));
  check(`${NAME}: keyboard up — the scrim has nothing to scroll`, a.ovMax <= 1 && a.ovTop === 0, `scrim scrollTop ${a.ovTop} · max ${a.ovMax}`);
  check(`${NAME}: keyboard up — the ✕ and the title are wholly visible at the sheet's top`, inVis(a.x) && inVis(a.h2) && a.x.top >= a.sheet.top && a.h2.top >= a.sheet.top + 8 && a.h2.top < a.sheet.top + 80, JSON.stringify({ sheet: a.sheet, x: a.x, h2: a.h2 }));
  check(`${NAME}: keyboard up — the body overflows (something to scroll)`, a.max > 40, `body max ${a.max}`);
  // scroll the body to its end, as a finger would (the scroller is the body)
  await p.evaluate((SHEET) => { const b = document.querySelector(SHEET).querySelector(".sheet-body"); b.scrollTop = b.scrollHeight; }, SHEET); await sleep(500);
  const s = await st();
  check(`${NAME}: the body scrolls to its end; its last button ("${s.lastText}") is visible above the keyboard`, s.top >= s.max - 1 && s.top > 0 && inVis(s.last), JSON.stringify({ top: s.top, max: s.max, last: s.last }));
  check(`${NAME}: … the scrim hasn't moved and the head hasn't moved (pinned)`, s.ovTop === 0 && s.x.top === a.x.top && s.h2.top === a.h2.top, `scrim ${s.ovTop} · ✕ ${a.x.top} → ${s.x.top} · title ${a.h2.top} → ${s.h2.top}`);
  await p.evaluate(() => window.__opKb(0)); await sleep(700);
  const d = await st();
  check(`${NAME}: keyboard down — the scrim is back and the sheet's cap is the 88% it was`, d.ovLift === null && d.vvh === "" && d.sheet.h >= a.sheet.h && Math.abs(d.sheet.h - down.sheet.h) <= 2, JSON.stringify({ lift: d.ovLift, vvh: d.vvh, h: [down.sheet.h, a.sheet.h, d.sheet.h] }));
  await p.evaluate((SHEET) => document.querySelector(SHEET)?.querySelector(".sheet-close")?.click(), SHEET); await sleep(800);
  // New meal asks before throwing away a typed draft: the walk typed only into the feeder, so the sheet just closes
  check(`${NAME}: the ✕ closes the sheet`, !(await p.$(SHEET)));
}

// The Category card, twice from View & filter: "+ New category" and a rename (one of the walk's own aisles); at one size.
async function walkCategorySheet(p, { w, h, kb, closeNew }) {
  const SZ = `${w}×${h}`;
  const VISH = h - kb;
  const VF = '[role=dialog][aria-label="View and filter"]';
  const CS = "[role=dialog].op-cat-sheet";
  await p.setViewport({ width: w, height: h, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); await sleep(500);
  await nav.feederOpenSheet(p, BASE);
  check(`${SZ} View & filter: the sheet opens`, !!(await p.$(VF)));
  if (!(await p.$(VF))) return;
  const vfFields = await p.evaluate((VF) => [...document.querySelector(VF).querySelectorAll("input, textarea")].filter((e) => !/^(checkbox|radio|button|submit|range)$/i.test(e.getAttribute("type") || "text")).length, VF);
  check(`${SZ} View & filter has no text field (New category and Rename are the Category card)`, vfFields === 0, `${vfFields} text field(s)`);
  const st = () => p.evaluate((CS) => {
    const d = document.querySelector(CS);
    if (!d) return null;
    const r = (e) => { if (!e) return null; const q = e.getBoundingClientRect(); return { top: Math.round(q.top), bottom: Math.round(q.bottom), h: Math.round(q.height) }; };
    const sc = d.closest(".op-cat-scrim");
    const f = d.querySelector('input[aria-label="Category"]'), body = d.querySelector(".op-cat-sheet-body"), go = d.querySelector(".op-cat-sheet-go"), cancel = d.querySelector(".op-cat-sheet-cancel");
    const inset = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--op-inset-top")) || 0;
    return { title: d.querySelector("h2")?.textContent.trim(), sheet: r(d), scrim: r(sc), scrimLift: sc?.getAttribute("data-op-kb-lift") || null, scrimBg: sc ? getComputedStyle(sc).backgroundColor : null,
      x: r(d.querySelector(".sheet-close")), h2: r(d.querySelector("h2")), field: r(f), price: r(d.querySelector("#op-cat-price")), go: r(go), goText: go?.textContent.trim(), cancel: r(cancel), cancelText: cancel?.textContent.trim(),
      help: d.querySelector(".op-cat-sheet-help")?.textContent.trim() || null, inset,
      value: f?.value, ac: f?.getAttribute("autocomplete"), acor: f?.getAttribute("autocorrect"), focused: !!f && document.activeElement === f,
      bodyTop: body ? Math.round(body.scrollTop) : null, vvh: document.documentElement.style.getPropertyValue("--op-vv-h"),
      pan: window.__opKbPan ? window.__opKbPan() : 0, vh: window.innerHeight };
  }, CS);
  // what is drawn halfway between the card's bottom and the keyboard's top: the backdrop itself, or the page through a band
  const between = (y) => p.evaluate((x, y) => {
    const e = document.elementFromPoint(x, y);
    if (!e) return null;
    if (e.classList.contains("op-cat-scrim")) return "scrim";
    // not the backdrop: name the layer it sits in (its nearest fixed ancestor and that one's z-index), to say what is on top
    let n = e, layer = null;
    for (; n && n !== document.body; n = n.parentElement) { const cs = getComputedStyle(n); if (cs.position === "fixed") { layer = `${n.tagName.toLowerCase()}.${String(n.className).trim().split(/\s+/).join(".")} z ${cs.zIndex}`; break; } }
    return `${e.tagName.toLowerCase()}.${String(e.className).split(" ")[0]} in ${layer || "the page"}`;
  }, Math.round(w / 2), y);
  const round = async (TITLE, open, GO, value, closeBy) => {
    const opened = await p.evaluate(open);
    await sleep(700);
    const d0 = await st();
    const topWant = Math.round((d0?.inset || 0) + 12);
    check(`${SZ} ${TITLE}: opens over View & filter as a card at the top (under the safe area), its field focused`,
      opened && !!d0 && d0.title === TITLE && Math.abs(d0.sheet.top - topWant) <= 1 && d0.focused && !!(await p.$(VF)), JSON.stringify(d0 && { title: d0.title, sheet: d0.sheet, want: topWant, focused: d0.focused }));
    if (!d0) return;
    check(`${SZ} ${TITLE}: its height is its content, not the screen's`, d0.sheet.h < Math.min(320, h * 0.5), `card ${d0.sheet.h} px of ${h}`);
    check(`${SZ} ${TITLE}: the field is autocomplete / autocorrect off${value ? ", filled in with the name" : ", empty"}`, d0.ac === "off" && d0.acor === "off" && d0.value === (value || ""), JSON.stringify({ ac: d0.ac, acor: d0.acor, value: d0.value }));
    check(`${SZ} ${TITLE}: ${value ? "no help line" : "the help line"}; Cancel and ${GO}`, (value ? d0.help === null : /^A shelf of your own/.test(d0.help || "")) && d0.cancelText === "Cancel" && d0.goText === GO, JSON.stringify({ help: d0.help, cancel: d0.cancelText, go: d0.goText }));
    await p.evaluate((kb) => window.__opKb(kb), kb); await sleep(700);
    const a = await st();
    const inVis = (e) => !!e && e.top >= a.pan && e.bottom <= a.pan + VISH;
    check(`${SZ} ${TITLE}: keyboard up — no pan needed (the field is already above the keyboard)`, a.pan === 0, `offsetTop ${a.pan}`);
    check(`${SZ} ${TITLE}: keyboard up — the card's top hasn't moved`, a.sheet.top === d0.sheet.top, `${d0.sheet.top} → ${a.sheet.top}`);
    check(`${SZ} ${TITLE}: keyboard up — the ✕, the title, the field, the price, ${GO} and Cancel are wholly visible above the keyboard`, inVis(a.x) && inVis(a.h2) && inVis(a.field) && inVis(a.price) && inVis(a.go) && inVis(a.cancel), JSON.stringify({ visible: VISH, x: a.x, h2: a.h2, field: a.field, price: a.price, go: a.go, cancel: a.cancel }));
    check(`${SZ} ${TITLE}: keyboard up — nothing had to scroll (the body at its top)`, a.bodyTop === 0, `body scrollTop ${a.bodyTop}`);
    check(`${SZ} ${TITLE}: keyboard up — the backdrop still covers the whole screen, keyboard area included (not fitted)`, !a.scrimLift && a.scrim.top <= 0 && a.scrim.bottom >= a.vh && a.vvh === "" && /rgba\(44, 26, 14, 0\.55\)/.test(a.scrimBg), JSON.stringify({ scrim: a.scrim, lift: a.scrimLift, vh: a.vh, vvh: a.vvh, bg: a.scrimBg }));
    const mid = Math.round((a.sheet.bottom + VISH) / 2);
    const at = await between(mid);
    check(`${SZ} ${TITLE}: keyboard up — between the card's bottom and the keyboard (y ${mid}) the backdrop, no page in a band`, a.sheet.bottom < VISH && at === "scrim", `card bottom ${a.sheet.bottom} · keyboard top ${VISH} · at ${at}`);
    await p.evaluate(() => window.__opKb(0)); await sleep(700);
    const d = await st();
    check(`${SZ} ${TITLE}: keyboard down — the card where it was`, d.sheet.top === d0.sheet.top && !d.scrimLift && d.scrim.bottom >= d.vh, JSON.stringify({ sheet: d.sheet, scrim: d.scrim }));
    if (closeBy === "cancel") {
      await p.evaluate((CS) => document.querySelector(CS)?.querySelector(".op-cat-sheet-cancel")?.click(), CS);
    } else {
      // a tap on the dim below the card (a real touch: pointerdown + click on the backdrop itself)
      await p.touchscreen.tap(Math.round(w / 2), Math.min(h - 40, d.sheet.bottom + 120));
    }
    await sleep(500);
    check(`${SZ} ${TITLE}: ${closeBy === "cancel" ? "Cancel" : "a tap on the backdrop"} closes it onto View & filter, nothing saved`, !(await p.$(CS)) && !!(await p.$(VF)));
  };
  await round("New category",
    () => { const b = document.querySelector('[role=dialog][aria-label="View and filter"] .cat-pill-new'); if (!b) return false; b.scrollIntoView({ block: "center" }); b.click(); return true; },
    "Create", "", closeNew);
  const aisle = AISLES[0];
  await round("Edit category",
    new Function(`const b = [...document.querySelectorAll('[role=dialog][aria-label="View and filter"] button[aria-label="Rename this category"]')].find((x) => x.textContent.includes(${JSON.stringify(aisle)}));
      if (!b) return false; b.scrollIntoView({ block: "center" }); b.click(); return true;`),
    "Save", aisle, closeNew === "cancel" ? "backdrop" : "cancel");
  const still = await p.evaluate((VF, aisle) => !![...document.querySelectorAll(`${VF} button[aria-label="Rename this category"]`)].find((x) => x.textContent.includes(aisle)), VF, aisle);
  check(`${SZ} the aisle kept its name (nothing renamed)`, still, aisle);
  await p.evaluate((VF) => document.querySelector(VF)?.querySelector(".sheet-close")?.click(), VF); await sleep(600);
  check(`${SZ} View & filter: the ✕ closes the sheet`, !(await p.$(VF)));
}

(async () => {
  const b = await connect(); const p = await firstPage(b);
  await p.setViewport({ width: W, height: H, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const fake = await p.evaluateOnNewDocument(FAKE_VV);
  const { rest, rpc } = restFor(p);
  await p.goto(BASE + "#/home", { waitUntil: "networkidle2" }); await sleep(1500);
  const HH = (await rest("GET", `households?select=id&name=eq.${encodeURIComponent(HOUSE)}&deleted_at=is.null`))[0]?.id;
  const cid = async (name) => (await rest("GET", `catalog_items?select=id&name=eq.${encodeURIComponent(name)}&deleted_at=is.null&household_id=eq.${HH}`))[0]?.id;
  const made = [];
  try {
    check("the stand-in keyboard is in place", await p.evaluate(() => typeof window.__opKb === "function"));
    const me = await p.evaluate(() => window.Clerk?.user?.id);
    const uid = (await rest("GET", `users?select=id&clerk_id=eq.${me}`))[0]?.id;
    for (const [name, cat] of ITEMS) {
      const id = await rpc("insert_custom_catalog_item", { p_name: name, p_category: cat, p_household_id: HH, p_created_by: uid });
      if (id) made.push(name);
    }
    check("5 own aisles made (one item in each)", made.length === ITEMS.length, `${made.length}/${ITEMS.length}`);
    await p.reload({ waitUntil: "networkidle2" }); await sleep(1500);
    await walkSheet(p, "item");
    await nav.closeFeeder(p).catch(() => {});
    await p.goto(BASE + "#/home", { waitUntil: "networkidle2" }); await sleep(1200);
    await walkSheet(p, "meal");
    // New meal's ✕ hands back to the Meals feeder (z 2100), and a hash change doesn't close it: start the Category card
    // from a fresh page, or the feeder sits over the card and its backdrop (2026-12-20)
    await p.goto(BASE + "#/home", { waitUntil: "networkidle2" }); await p.reload({ waitUntil: "networkidle2" }); await sleep(1500);
    check("no feeder is left open before the Category card", !(await p.$(".ask-search.open")));
    await walkCategorySheet(p, { w: W, h: H, kb: KB, closeNew: "cancel" });
    await nav.closeFeeder(p).catch(() => {});
    await p.goto(BASE + "#/home", { waitUntil: "networkidle2" }); await sleep(1200);
    await p.reload({ waitUntil: "networkidle2" }); await sleep(1500);
    await walkCategorySheet(p, { w: 375, h: 667, kb: 300, closeNew: "backdrop" });
    await nav.closeFeeder(p).catch(() => {});
    await p.setViewport({ width: W, height: H, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  } catch (e) {
    check("the walk ran to the end", false, e.message);
  } finally {
    await p.evaluate(() => { window.__opKb && window.__opKb(0); document.querySelectorAll("[role=dialog] .sheet-close").forEach((x) => x.click()); }).catch(() => {});
    await nav.closeFeeder(p).catch(() => {});
    await p.removeScriptToEvaluateOnNewDocument(fake.identifier).catch(() => {});
    for (const n of made) { const id = await cid(n).catch(() => null); if (id) await rpc("delete_custom_catalog_item", { p_household_id: HH, p_catalog_item_id: id }).catch((e) => log(`tidy: ${n}: ${e.message}`)); }
    const left = [];
    for (const [n] of ITEMS) if (await cid(n).catch(() => null)) left.push(n);
    check("tidied: the walk's 5 items deleted (their aisles go with them)", left.length === 0, left.join(", "));
    await p.goto(BASE + "#/home", { waitUntil: "networkidle2" }).catch(() => {});
  }
  log(`${checks - fails}/${checks} ${fails ? "FAIL" : "ALL PASS"}`);
  b.disconnect();
})().catch((e) => { console.error(e); process.exit(1); });
