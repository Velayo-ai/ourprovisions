// New item and New meal with the keyboard up (Dan 2026-12-16, IMG on dev 5866476: New item with 4+ custom categories,
// the keyboard up, the whole sheet scrolled and "New item" and its ✕ went off the top). The fix caps both sheets to the
// visible area above the keyboard (KB_SHEET_MAX: --op-vv-h, which useKeyboardLift sets while a field in a scrim has
// focus), so the scrim has nothing to scroll, the head stays at the top and only the body scrolls, as View & filter.
// Also: New item's name field is autocomplete="off" (iPhone offered "AutoFill Contact" there), and New meal's name.
//
// The keyboard is simulated: headless Chrome has no on-screen keyboard and never shrinks visualViewport, so before the
// app loads the walk puts a stand-in window.visualViewport in place whose height is innerHeight minus a keyboard the
// walk sets (window.__opKb(px)), firing "resize" as iOS does. With no keyboard it reports the real viewport.
// Phone view 390×844; a 380 px keyboard (iPhone's keyboard + bar), so 464 px stay visible.
//   For each sheet (New item from the List feeder's "+ New item" row, its category grid showing the walk's 5 own
//   aisles; New meal from the Meals feeder's "Create … as a new meal"):
//   - keyboard up with the name field focused: the scrim is fitted to the visible area; the sheet ends inside it; the
//     scrim has nothing to scroll; the ✕ and the title are wholly inside the visible area at the sheet's top
//   - the body scrolls to its end (the last button visible above the keyboard); the scrim still at 0; the head unmoved
//   - keyboard down: the sheet's cap is the 88% it was (taller than with the keyboard)
//   - New item: the name field is autocomplete="off"; New meal: the meal name field too
//   View & filter (Dan 2026-12-20; from the List feeder's View & filter button), twice: "+ New category"'s field, then
//   a tap on one of the walk's own aisles to rename it:
//   - the field is autocomplete="off"; keyboard up: the scrim is fitted, the sheet ends inside the visible area, the
//     scrim has nothing to scroll, the ✕ and the title are whole at the top, and the field and its two buttons
//     (Create / Cancel, Save / Cancel) are wholly visible above the keyboard
//   - keyboard down: the sheet's cap is what it was; Cancel closes the field, never saving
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
  let kb = 0;
  const vv = {
    get width() { return window.innerWidth; }, get height() { return window.innerHeight - kb; },
    get offsetTop() { return 0; }, get offsetLeft() { return 0; }, get pageTop() { return window.scrollY; }, get pageLeft() { return window.scrollX; }, get scale() { return 1; },
    addEventListener: (...a) => et.addEventListener(...a), removeEventListener: (...a) => et.removeEventListener(...a), dispatchEvent: (e) => et.dispatchEvent(e),
  };
  Object.defineProperty(window, "visualViewport", { configurable: true, get: () => vv });
  window.__opKb = (px) => { kb = px; et.dispatchEvent(new Event("resize")); };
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
      cats: [...sh.querySelectorAll(".cat-grid .cat-pill")].map((c) => c.textContent.trim()) };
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
  const inVis = (e) => !!e && e.top >= 0 && e.bottom <= VIS;
  check(`${NAME}: keyboard up — a field in the sheet has focus`, !!a.active, `active ${a.active}`);
  check(`${NAME}: keyboard up — the scrim is fitted to the visible area`, a.ovLift === "fit" && a.ov.top === 0 && a.ov.bottom === VIS && a.vvh === `${VIS}px`, JSON.stringify({ lift: a.ovLift, ov: a.ov, vvh: a.vvh }));
  check(`${NAME}: keyboard up — the sheet ends inside the visible area (capped to it, less the scrim's padding)`, a.sheet.top >= 0 && a.sheet.bottom <= VIS && a.sheet.h <= VIS - 40 + 1, JSON.stringify({ sheet: a.sheet, maxH: a.maxH }));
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

// View & filter's two text fields: "+ New category" and a rename (one of the walk's own aisles).
async function walkViewFilter(p) {
  const SHEET = '[role=dialog][aria-label="View and filter"]';
  await nav.feederOpenSheet(p, BASE);
  check("View & filter: the sheet opens", !!(await p.$(SHEET)));
  if (!(await p.$(SHEET))) return;
  const st = (FIELD) => p.evaluate((SHEET, FIELD) => {
    const sh = document.querySelector(SHEET);
    if (!sh) return null;
    const r = (e) => { if (!e) return null; const q = e.getBoundingClientRect(); return { top: Math.round(q.top), bottom: Math.round(q.bottom), h: Math.round(q.height) }; };
    const ov = sh.closest(".modal-overlay"), f = sh.querySelector(FIELD);
    const row = f ? f.parentElement : null;
    const btns = row ? [...row.querySelectorAll("button")] : [];
    return { sheet: r(sh), x: r(sh.querySelector(".sheet-close")), h2: r(sh.querySelector("h2")), ov: r(ov), ovLift: ov?.getAttribute("data-op-kb-lift") || null,
      ovTop: ov ? Math.round(ov.scrollTop) : null, ovMax: ov ? ov.scrollHeight - ov.clientHeight : null, vvh: document.documentElement.style.getPropertyValue("--op-vv-h"),
      field: r(f), ac: f?.getAttribute("autocomplete"), focused: !!f && document.activeElement === f,
      btns: btns.map((b) => ({ t: b.textContent.trim(), ...r(b) })) };
  }, SHEET, FIELD);
  const inVis = (e) => !!e && e.top >= 0 && e.bottom <= VIS;
  const fieldRound = async (NAME, FIELD, open, labels) => {
    const before = await st(FIELD);
    const opened = await p.evaluate(open);
    await sleep(700);
    await p.evaluate((SHEET, FIELD) => { const f = document.querySelector(SHEET)?.querySelector(FIELD); if (f && document.activeElement !== f) f.focus(); }, SHEET, FIELD);
    const d0 = await st(FIELD);
    check(`View & filter, ${NAME}: the field opens with focus`, opened && !!d0?.field && d0.focused, `opened ${opened} · focused ${d0?.focused}`);
    if (!d0?.field) return;
    check(`View & filter, ${NAME}: the field is autocomplete="off" (not a contact field)`, d0.ac === "off", `autocomplete=${d0.ac}`);
    await p.evaluate((kb) => window.__opKb(kb), KB); await sleep(700);
    const a = await st(FIELD);
    check(`View & filter, ${NAME}: keyboard up — the scrim is fitted to the visible area`, a.ovLift === "fit" && a.ov.top === 0 && a.ov.bottom === VIS && a.vvh === `${VIS}px`, JSON.stringify({ lift: a.ovLift, ov: a.ov, vvh: a.vvh }));
    check(`View & filter, ${NAME}: keyboard up — the sheet ends inside the visible area`, a.sheet.top >= 0 && a.sheet.bottom <= VIS && a.sheet.h <= VIS - 40 + 1, JSON.stringify({ sheet: a.sheet }));
    check(`View & filter, ${NAME}: keyboard up — the scrim has nothing to scroll`, a.ovMax <= 1 && a.ovTop === 0, `scrim scrollTop ${a.ovTop} · max ${a.ovMax}`);
    check(`View & filter, ${NAME}: keyboard up — the ✕ and the title are whole at the sheet's top`, inVis(a.x) && inVis(a.h2) && a.h2.top < a.sheet.top + 80, JSON.stringify({ sheet: a.sheet, x: a.x, h2: a.h2 }));
    const names = a.btns.map((b) => b.t);
    check(`View & filter, ${NAME}: keyboard up — the field and its ${labels.join(" / ")} are wholly visible above the keyboard`,
      inVis(a.field) && labels.every((l) => names.includes(l)) && a.btns.every(inVis), JSON.stringify({ field: a.field, btns: a.btns }));
    await p.evaluate(() => window.__opKb(0)); await sleep(700);
    const d = await st(FIELD);
    check(`View & filter, ${NAME}: keyboard down — the scrim is back and the sheet's cap is what it was`, d.ovLift === null && d.vvh === "" && d.sheet.h >= a.sheet.h && (!before || d.sheet.h >= before.sheet.h - 2), JSON.stringify({ lift: d.ovLift, vvh: d.vvh, h: [before?.sheet.h, a.sheet.h, d.sheet.h] }));
    await p.evaluate((SHEET, FIELD) => { const f = document.querySelector(SHEET)?.querySelector(FIELD); [...(f?.parentElement?.querySelectorAll("button") || [])].find((b) => b.textContent.trim() === "Cancel")?.click(); }, SHEET, FIELD);
    await sleep(500);
    check(`View & filter, ${NAME}: Cancel closes the field, nothing saved`, !(await p.$(`${SHEET} ${FIELD}`)));
  };
  await fieldRound("New category", 'input[aria-label="New category name"]',
    () => { const b = document.querySelector('[role=dialog][aria-label="View and filter"] .cat-pill-new'); if (!b) return false; b.scrollIntoView({ block: "center" }); b.click(); return true; },
    ["Create", "Cancel"]);
  const aisle = AISLES[0];
  await fieldRound("rename", 'input[aria-label="Category name"]',
    new Function(`const b = [...document.querySelectorAll('[role=dialog][aria-label="View and filter"] button[aria-label="Rename this category"]')].find((x) => x.textContent.includes(${JSON.stringify(aisle)}));
      if (!b) return false; b.scrollIntoView({ block: "center" }); b.click(); return true;`),
    ["Save", "Cancel"]);
  await p.evaluate((SHEET) => document.querySelector(SHEET)?.querySelector(".sheet-close")?.click(), SHEET); await sleep(600);
  check("View & filter: the ✕ closes the sheet", !(await p.$(SHEET)));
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
    await p.goto(BASE + "#/home", { waitUntil: "networkidle2" }); await sleep(1200);
    await walkViewFilter(p);
    await nav.closeFeeder(p).catch(() => {});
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
