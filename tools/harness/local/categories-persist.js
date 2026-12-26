// categories-persist — a household's categories are SAVED (SPEC_household_categories, migration 100; Dan's phone walk
// 2026-12-17: Test2 vanished when View & filter reopened, Edit item didn't offer it). Two sessions: the walk's user (A)
// and the house's other member, the pair (A2, its own harness Chrome; tier.js gives Harness A's worker the pair).
// The spec's Done-when rows it drives:
//   1  create CAT in View & filter; close and reopen it; reload the app → still there, "0 items", in the Aisles chips,
//      and in Add to our list as the faded empty aisle; saved on the server (read back)
//   2  the pair sees CAT within one catalog poll (20 s)
//   9a Edit item offers every standard category (Bakery included), then the household's own — CAT among them
//   3  Edit a custom item into CAT → saved there (read back), CAT reads "1 item"
//   4  move that last item out → CAT stays, "0 items" (the 11-06 case)
//   5  "+ Add item" on CAT's row (fixed aria-label) → New item opens with CAT picked (closed with ✕, nothing saved)
//   6  trash CAT (empty) → gone from the rows and the server at once, the "Category deleted" toast; Undo → back
//   8  rename (with its item) on A → the item and the name move (read back); the pair shows the new name, 1 item, and
//      no old name, within one poll
//   7  trash a category with items → the confirm's move picker is required; the item lands in Pantry, nothing deleted
//   9  "dairy" is refused (the built-in error line), the field stays open with it; the line clears as soon as the field
//      changes (prompt 105e71c); a case-and-spaces variant of CAT makes no second row and shows the calm "{CAT} already
//      exists." under the field (the stored name, never in an aria-label), nothing saved
//   9b "bakery & BREAD", Bakery's on-screen label, is refused the same way (migration 101)
// THE CATEGORY SHEET (2026-12-20, prompt 11922e9): create and rename type in their own full-screen sheet (like New ask),
// opened from View & filter's "+ New category" and a row's tap; the lines above are that sheet's line under its field.
// On Create it closes back onto View & filter with the new row in view. Also:
//   10 New item's "+ New category" opens the same sheet over New item; Create returns to New item with the new
//      category picked and the item's name still typed (closed with ✕, nothing saved)
// The walk's item is made through the app's New item sheet and deleted the app's way at the end (read back), and every
// category it made is deleted through the RPC (read back). Flag-on (one add) build, signed in; local or `remote`.
// SHORT FORM (OP_SHORT=1; the smoke set, SPEC_fast_dev_push, 2026-12-21): row 1 only (create, close / reopen, reload:
// still there, saved on the server), then the same tidy. No pair session (the smoke's categories-persist-short).
const lib = require("../lib.js");
const nav = require("../oneadd-nav.js");
const { restFor } = require("./rest.js");
const REMOTE = process.argv[2] === "remote";
const BASE = REMOTE ? lib.DEV_URL : require("./use-local.js").LOCAL_URL;
const HOUSE = process.env.OP_HOUSE || "Harness A";
const SHORT = process.env.OP_SHORT === "1";
const PAIR = !!process.env.OP_PAIR_PORT && !SHORT;
const { sleep, log, connect, firstPage } = lib;

let checks = 0, fails = 0;
const check = (name, ok, detail = "") => { checks++; if (!ok) fails++; log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`); };
const stamp = Date.now().toString(36).slice(-5);
const CAT = `CP Cat ${stamp}`;
const CAT2 = `CP Renamed ${stamp}`;
const CAT3 = `CP NewItem ${stamp}`;
const ITEM = `CP Item ${stamp}`;
const STANDARD = ["Produce", "Meat & Seafood", "Dairy", "Pantry", "Beverages", "Household", "Bakery & Bread", "Other"];
const SHEET = '[role=dialog][aria-label="View and filter"]';
const CS = "[role=dialog].op-cat-sheet";               // the Category sheet (New category / Edit category; "Rename category" with the estimate off)
const CF = `${CS} input[aria-label="Category"]`;
const PHONE = { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true };

// View & filter, as one tab sees it: Your categories' rows and the Aisles chips
const readSheet = (p) => p.evaluate((SHEET, CS) => {
  const d = document.querySelector(SHEET);
  if (!d) return null;
  const rows = [...d.querySelectorAll('[aria-labelledby="manage-categories"] [role="listitem"]')].map((r) => ({
    name: (r.querySelector('button[aria-label="Rename this category"] span')?.textContent || "").replace(/^\S+\s/, "").trim(),
    text: r.innerText.replace(/\s+/g, " ").trim(),
    addLabel: r.querySelector("button.cat-add-item")?.getAttribute("aria-label") || null,
  }));
  // a chip is the glyph (.cat-em) then the label, with no space between them
  const chips = [...d.querySelectorAll('[role=group][aria-labelledby="feeder-aisles"] button')].map((b) => b.textContent.replace(b.querySelector(".cat-em")?.textContent || "", "").trim());
  const cs = document.querySelector(CS);
  const line = cs?.querySelector(".op-cat-sheet-line") || null;
  const error = line && line.classList.contains("is-error") ? line.textContent.trim() : (d.querySelector(".modal-error")?.textContent.trim() || null);
  const exists = line && !line.classList.contains("is-error") ? line.textContent.trim() : null;
  const field = cs?.querySelector('input[aria-label="Category"]') || null;
  const labels = [...d.querySelectorAll("[aria-label]"), ...(cs ? cs.querySelectorAll("[aria-label]") : [])].map((e) => e.getAttribute("aria-label"));
  // the row a name lands on, and whether it is inside the sheet body's visible box
  const body = d.querySelector(".sheet-body");
  const box = body ? body.getBoundingClientRect() : null;
  const inView = rows.map((x, i) => {
    const el = d.querySelectorAll('[aria-labelledby="manage-categories"] [role="listitem"]')[i];
    const r = el && el.getBoundingClientRect();
    return !!(r && box && r.top >= box.top - 1 && r.bottom <= box.bottom + 1);
  });
  return { rows: rows.map((x, i) => ({ ...x, inView: inView[i] })), chips, error, exists, field: field ? field.value : null, labels,
    catSheet: cs ? { title: cs.querySelector("h2")?.textContent.trim() || null } : null };
}, SHEET, CS);
const rowOf = (s, name) => (s && s.rows.find((r) => r.name === name)) || null;

async function openSheet(p) {
  await nav.openFeeder(p, BASE);
  await p.evaluate(() => document.querySelector('.item-picker .pick-tool[aria-label="View and filter"]')?.click());
  await lib.waitSel(p, SHEET, { visible: true }); await sleep(500);
}
async function closeSheet(p) {
  await p.evaluate((SHEET) => document.querySelector(`${SHEET} .lib-show`)?.click(), SHEET); await sleep(500);
}
// a poll for a condition on a page; returns the last value and how long it took
async function waitFor(p, fn, ms) {
  const t0 = Date.now(); let v = null;
  while (Date.now() - t0 < ms) { v = await fn(); if (v && v.ok) return { ...v, at: Date.now() - t0 }; await sleep(500); }
  return { ...(v || {}), ok: false, at: Date.now() - t0 };
}
// (the field stays open after a refused name, with what was typed — prompt 105e71c: it's emptied first, as a person would)
// (the Category sheet: opened from View & filter's "+ New category" when it isn't already up)
async function typeNewCategory(p, name) {
  if (!(await p.$(CS))) {
    await p.evaluate((SHEET) => [...document.querySelectorAll(`${SHEET} .cat-pill-new`)].find((b) => /New category/.test(b.textContent))?.click(), SHEET);
  }
  await lib.waitSel(p, CF, { visible: true });
  await p.click(CF, { clickCount: 3 }); await p.keyboard.press("Backspace");
  await p.type(CF, name, { delay: 8 });
}
const tapGo = (p) => p.evaluate((CS) => document.querySelector(`${CS} .op-cat-sheet-go`)?.click(), CS);
async function createInSheet(p, name) {
  await typeNewCategory(p, name);
  await tapGo(p);
  await sleep(1500);
}
const closeCatSheet = async (p) => { await p.evaluate((CS) => document.querySelector(`${CS} .sheet-close`)?.click(), CS); await sleep(400); };
// the Edit item sheet for a feeder row (the swipe's Edit, clicked in the DOM)
async function openEdit(p, item) {
  await nav.openFeeder(p, BASE);
  await p.type(".item-picker .item-search-field input", item, { delay: 8 }); await sleep(800);
  const ok = await p.evaluate((item) => {
    const row = [...document.querySelectorAll(".item-picker .pick-row")].find((r) => (r.querySelector(".pick-name")?.innerText || "").replace(/^★\s*/, "").replace(/, on the list$/, "").trim() === item);
    let el = row;
    while (el && !([...el.querySelectorAll("button")].some((b) => b.textContent.trim() === "Edit"))) el = el.parentElement;
    const edit = el && [...el.querySelectorAll("button")].find((b) => b.textContent.trim() === "Edit");
    if (!edit) return false;
    edit.click(); return true;
  }, item);
  if (!ok) return false;
  await lib.waitSel(p, '[role=dialog][aria-label="Edit item"] select', { visible: true }); await sleep(300);
  return true;
}
const editOptions = (p) => p.evaluate(() => [...document.querySelectorAll('[role=dialog][aria-label="Edit item"] select option')].map((o) => o.textContent.replace(/^\S+\s/, "").trim()));
async function editTo(p, item, catLabel) {
  if (!(await openEdit(p, item))) return { ok: false, why: "no Edit for the item" };
  const opts = await editOptions(p);
  const i = opts.indexOf(catLabel);
  if (i < 0) return { ok: false, why: `"${catLabel}" not offered`, opts };
  await p.select('[role=dialog][aria-label="Edit item"] select', String(i)); await sleep(200);
  await p.evaluate(() => [...document.querySelectorAll('[role=dialog][aria-label="Edit item"] .modal-confirm')].find((b) => b.textContent.trim() === "Save")?.click());
  await sleep(1800);
  await nav.closeFeeder(p);
  return { ok: true, opts };
}

// the pair's own harness Chrome, signed in as OP_PAIR_USER, its active place this house (as others.js does)
async function openPair(HH, rpc) {
  const path = require("path");
  const { spawnSync } = require("child_process");
  const puppeteer = require("puppeteer-core");
  const dir = path.join(__dirname, "..");
  const env = { ...process.env, OP_PORT: process.env.OP_PAIR_PORT, OP_PROFILE: process.env.OP_PAIR_PROFILE };
  spawnSync("node", ["chrome.js", "start"], { cwd: dir, env, timeout: 60000 });
  const open = async () => {
    const pb = await puppeteer.connect({ browserURL: `http://127.0.0.1:${process.env.OP_PAIR_PORT}`, defaultViewport: PHONE });
    const q = await firstPage(pb);
    await q.goto(`${BASE}?pair=${Date.now()}#/shop`, { waitUntil: "networkidle2" });
    await q.waitForFunction(() => window.Clerk && window.Clerk.loaded, { timeout: 30000 });
    return { pb, q };
  };
  let { pb, q } = await open();
  if (!(await q.evaluate(() => !!window.Clerk.user))) {
    pb.disconnect();
    spawnSync("node", [...(REMOTE ? [] : ["-r", "./local/use-local.js"]), "signin.js"], { cwd: dir, env: { ...env, OP_USER: process.env.OP_PAIR_USER, OP_HOUSE: HOUSE }, timeout: 180000 });
    ({ pb, q } = await open());
  }
  const clerk = await q.evaluate(() => window.Clerk.user.id);
  const me = (await rpc("get_household_member_profiles", { p_household_id: HH })).find((x) => x.clerk_id === clerk);
  if (!me) throw new Error(`the pair (${process.env.OP_PAIR_USER}) is not a member of ${HOUSE}`);
  const key = "activeHouseholdId:" + clerk;
  if ((await q.evaluate((k) => localStorage.getItem(k), key)) !== HH) {
    await q.evaluate((k, v) => localStorage.setItem(k, v), key, HH);
    await q.goto(`${BASE}?pair=${Date.now()}#/shop`, { waitUntil: "networkidle2" });
    await q.waitForFunction(() => window.Clerk && window.Clerk.loaded && window.Clerk.user, { timeout: 30000 });
    await sleep(2000);
  }
  return { pb, q };
}

(async () => {
  const b = await connect(); const p = await firstPage(b);
  await p.setViewport(PHONE);
  await p.goto(BASE + "#/shop", { waitUntil: "networkidle2" }); await sleep(2000);
  const { rest, rpc } = restFor(p);
  const HH = (await rest("GET", `households?select=id&name=eq.${encodeURIComponent(HOUSE)}&deleted_at=is.null`))[0]?.id;
  const saved = async () => (await rest("GET", `household_categories?select=name&household_id=eq.${HH}`)).map((r) => r.name);
  const itemRow = async () => (await rest("GET", `catalog_items?select=id,category,deleted_at&household_id=eq.${HH}&name=eq.${encodeURIComponent(ITEM)}`))[0] || null;
  let pb = null, q = null;
  try {
    if (!(await nav.isOneAdd(p))) throw new Error("not a one-add build");
    if (PAIR) ({ pb, q } = await openPair(HH, rpc));
    else log(SHORT ? "short form (OP_SHORT=1): row 1 only, no pair" : "no pair (OP_PAIR_PORT unset): rows 2 and 8's second session are not walked — run under tier.js (Harness A)");

    // ── 1: create, close / reopen, reload ──
    await openSheet(p);
    await createInSheet(p, CAT);
    let s = await readSheet(p);
    let r = rowOf(s, CAT);
    check('1: create in View & filter → a row "0 items · + Add item" and an Aisles chip', !!r && /0 items · \+ Add item/.test(r.text) && s.chips.includes(CAT), JSON.stringify({ row: r, chips: s && s.chips.slice(-4) }));
    check("1: the row's link has the fixed aria-label (never the name)", !!r && r.addLabel === "Add an item to this category", r && r.addLabel);
    check("1: Create closes the Category sheet back onto View & filter, the new row in view", !s.catSheet && !!r && r.inView, JSON.stringify({ catSheet: s.catSheet, inView: r && r.inView }));
    check("1: saved on the server (household_categories, read back)", (await saved()).includes(CAT), JSON.stringify(await saved()));
    await closeSheet(p);
    await p.evaluate((SHEET) => !document.querySelector(SHEET), SHEET);
    await p.evaluate(() => document.querySelector('.item-picker .pick-tool[aria-label="View and filter"]')?.click());
    await lib.waitSel(p, SHEET, { visible: true }); await sleep(500);
    check("1: View & filter closed and opened again → still there (no prune)", !!rowOf(await readSheet(p), CAT), JSON.stringify((await readSheet(p))?.rows.map((x) => x.name)));
    await closeSheet(p); await nav.closeFeeder(p);
    await p.goto(`${BASE}?r=${Date.now()}#/shop`, { waitUntil: "networkidle2" }); await sleep(2500);
    await nav.openFeeder(p, BASE);
    const aisle = await p.evaluate((CAT) => {
      const g = [...document.querySelectorAll(".item-picker .pick-group")].find((x) => (x.querySelector(".pick-aisle-name")?.textContent || "").includes(CAT));
      return g ? { empty: !!g.querySelector(".pick-aisle.is-empty"), rows: g.querySelectorAll(".pick-row").length } : null;
    }, CAT);
    check("1: after a reload, Add to our list shows it as the faded empty aisle", !!aisle && aisle.empty && aisle.rows === 0, JSON.stringify(aisle));
    const bakery = await p.evaluate(() => [...document.querySelectorAll(".item-picker .pick-aisle-name")].some((x) => /Bakery/.test(x.textContent)));
    check("9a: Add to our list has a Bakery aisle (the standard set is always there)", bakery);
    await p.evaluate(() => document.querySelector('.item-picker .pick-tool[aria-label="View and filter"]')?.click());
    await lib.waitSel(p, SHEET, { visible: true }); await sleep(500);
    s = await readSheet(p);
    check('1: after a reload, View & filter still lists it, "0 items", and its chip', !!rowOf(s, CAT) && /0 items/.test(rowOf(s, CAT).text) && s.chips.includes(CAT), JSON.stringify(rowOf(s, CAT)));
    check("9a: View & filter's Aisles: the standard set first, Bakery included, then the household's own", JSON.stringify(s.chips.slice(0, STANDARD.length).map((c) => c.replace(" & Bread", ""))) === JSON.stringify(STANDARD.map((c) => c.replace(" & Bread", ""))), JSON.stringify(s.chips));

    rest: {   // the short form (OP_SHORT=1) stops after row 1
    if (SHORT) { await closeSheet(p); await nav.closeFeeder(p); break rest; }
    // ── 9: refused and duplicate names ──
    await createInSheet(p, "dairy");
    s = await readSheet(p);
    check('9: "dairy" is refused — the built-in error line, no row', s.error === "That's one of the built-in categories." && !s.rows.some((x) => /^dairy$/i.test(x.name)), JSON.stringify({ error: s.error }));
    check('9: the field stays open with "dairy" in it', s.field === "dairy", JSON.stringify({ field: s.field }));
    check("9: the Category sheet stays up (New category)", !!s.catSheet && s.catSheet.title === "New category", JSON.stringify(s.catSheet));
    await p.type(CF, "s", { delay: 8 }); await sleep(300);
    s = await readSheet(p);
    check("9: the red line clears as soon as the field changes", s.error === null && s.field === "dairys", JSON.stringify({ error: s.error, field: s.field }));
    // 101 (Dan 2026-12-18): a built-in's on-screen label is refused too, any case
    const rowsBefore = s.rows.map((x) => x.name);
    await createInSheet(p, "bakery & BREAD");
    s = await readSheet(p);
    const labelSaved = (await saved()).filter((n) => n.trim().toLowerCase() === "bakery & bread");
    check('9b: "bakery & BREAD" (Bakery\'s label) is refused — the built-in error line, no new row, nothing saved', s.error === "That's one of the built-in categories." && JSON.stringify(s.rows.map((x) => x.name)) === JSON.stringify(rowsBefore) && labelSaved.length === 0, JSON.stringify({ error: s.error, labelSaved }));
    const variant = ` ${CAT.toLowerCase().replace(/ /g, "  ")} `;   // other case, runs of spaces, spaces around
    await createInSheet(p, variant);
    s = await readSheet(p);
    const dupes = (await saved()).filter((n) => n.toLowerCase() === CAT.toLowerCase());
    check("9: a case-and-spaces variant of CAT makes no second category (one row, one saved name)", dupes.length === 1 && s.rows.filter((x) => x.name.toLowerCase() === CAT.toLowerCase()).length === 1, JSON.stringify({ dupes, rows: s.rows.map((x) => x.name) }));
    check(`9: the calm line under the field: "${CAT} already exists." (the stored name), no red line, the field still open`, s.exists === `${CAT} already exists.` && s.error === null && s.field === variant, JSON.stringify({ exists: s.exists, error: s.error, field: s.field }));
    check("9: the name is in no aria-label in the sheet", !s.labels.some((l) => (l || "").toLowerCase().includes(CAT.toLowerCase())), JSON.stringify(s.labels.filter((l) => /cp cat/i.test(l || ""))));
    await p.type(CF, "x", { delay: 8 }); await sleep(300);
    check("9: the calm line clears as the field changes", (await readSheet(p)).exists === null);
    await closeCatSheet(p);
    check("9: the ✕ closes the Category sheet, nothing saved", !(await p.$(CS)) && (await saved()).filter((n) => /^cp cat/i.test(n.trim())).length === 1, JSON.stringify(await saved()));
    await closeSheet(p); await nav.closeFeeder(p);

    // ── 2: the pair sees it within one poll ──
    if (q) {
      await openSheet(q);
      const seen = await waitFor(q, async () => ({ ok: !!rowOf(await readSheet(q), CAT) }), lib.funcMs(30000));
      check("2: the other member sees CAT within one catalog poll (≤ 30 s)", seen.ok, `${Math.round(seen.at / 1000)} s`);
      await closeSheet(q); await nav.closeFeeder(q);
    }

    // ── 10: New item's "+ New category" → the Category sheet over New item → back with it picked, the name kept ──
    await nav.openFeeder(p, BASE);
    await p.evaluate(() => { const c = document.querySelector(".item-picker .pick-create"); c?.scrollIntoView({ block: "center" }); c?.click(); });
    await lib.waitSel(p, '[role=dialog][aria-label="New item"] input.modal-input', { visible: true });
    await p.type('[role=dialog][aria-label="New item"] input.modal-input', ITEM, { delay: 8 });
    // ITEM BACK IN VIEW (prompt 23093b7, Dan's phone): "+ New category" sits low in the grid, so the body is scrolled
    // down to it (the walk caps the body at 160 px so it scrolls headless too, and scrolls it to its end); when the card
    // closes — Create here, Cancel below — New item's ITEM field (with its label) is back in view inside the body.
    const lowDown = () => p.evaluate(() => { const b = document.querySelector('[role=dialog][aria-label="New item"] .sheet-body');
      if (!b) return null; b.style.maxHeight = "160px"; b.scrollTop = b.scrollHeight; return Math.round(b.scrollTop); });
    const itemInView = () => p.evaluate(() => { const d = document.querySelector('[role=dialog][aria-label="New item"]'); const b = d?.querySelector(".sheet-body");
      const f = d?.querySelector('input[placeholder="e.g. Kombucha"]'); if (!b || !f) return null;
      const q = (f.closest(".modal-field") || f).getBoundingClientRect(), r = b.getBoundingClientRect();
      return { inView: q.top >= r.top - 1 && q.bottom <= r.bottom + 1, field: [Math.round(q.top), Math.round(q.bottom)], body: [Math.round(r.top), Math.round(r.bottom)], scrollTop: Math.round(b.scrollTop) }; });
    const scrolled1 = await lowDown(); await sleep(200);
    await p.evaluate(() => [...document.querySelectorAll('[role=dialog][aria-label="New item"] .cat-pill-new')].find((x) => /New category/.test(x.textContent))?.click());
    await lib.waitSel(p, CF, { visible: true }); await sleep(300);
    const over = await p.evaluate((CS) => ({ cat: document.querySelector(CS)?.querySelector("h2")?.textContent.trim(), item: !!document.querySelector('[role=dialog][aria-label="New item"]'), vf: !!document.querySelector('[role=dialog][aria-label="View and filter"]'), focused: document.activeElement?.getAttribute("aria-label") }), CS);
    check('10: New item\'s "+ New category" opens the Category sheet over New item (not View & filter), its field focused', over.cat === "New category" && over.item && !over.vf && over.focused === "Category", JSON.stringify(over));
    await p.type(CF, CAT3, { delay: 8 });
    await tapGo(p); await sleep(1800);
    const back = await p.evaluate(() => { const d = document.querySelector('[role=dialog][aria-label="New item"]'); return d ? { picked: d.querySelector(".cat-pill.on")?.textContent.trim() || null, name: d.querySelector("input.modal-input")?.value } : null; });
    check("10: Create → back on New item with the new category picked and the item's name still typed", !(await p.$(CS)) && !!back && (back.picked || "").includes(CAT3) && back.name === ITEM, JSON.stringify(back));
    check("10: the new category is saved (read back)", (await saved()).includes(CAT3), JSON.stringify(await saved()));
    await sleep(400);
    const iv1 = await itemInView();
    check("10: after Create, New item's ITEM field is back in view in its body (it had been scrolled down to + New category)", scrolled1 > 0 && !!iv1 && iv1.inView, JSON.stringify({ scrolledBefore: scrolled1, ...iv1 }));
    const scrolled2 = await lowDown(); await sleep(200);
    await p.evaluate(() => [...document.querySelectorAll('[role=dialog][aria-label="New item"] .cat-pill-new')].find((x) => /New category/.test(x.textContent))?.click());
    await lib.waitSel(p, CF, { visible: true }); await sleep(300);
    await p.evaluate((CS) => document.querySelector(`${CS} .op-cat-sheet-cancel`)?.click(), CS); await sleep(900);
    const iv2 = await itemInView();
    check("10: after Cancel, the same: the ITEM field back in view, the card gone", !(await p.$(CS)) && scrolled2 > 0 && !!iv2 && iv2.inView, JSON.stringify({ scrolledBefore: scrolled2, ...iv2 }));
    await p.evaluate(() => document.querySelector('[role=dialog][aria-label="New item"] .sheet-close')?.click()); await sleep(500);
    await nav.closeFeeder(p);
    check("10: New item closed with ✕ — no item saved", !(await itemRow()), JSON.stringify(await itemRow()));

    // ── the walk's item, made in Pantry through the app's New item sheet ──
    await nav.openFeeder(p, BASE);
    await p.evaluate(() => { const c = document.querySelector(".item-picker .pick-create"); c?.scrollIntoView({ block: "center" }); c?.click(); });
    await lib.waitSel(p, '[role=dialog][aria-label="New item"] input.modal-input', { visible: true });
    await p.type('[role=dialog][aria-label="New item"] input.modal-input', ITEM, { delay: 8 });
    await p.evaluate(() => [...document.querySelectorAll('[role=dialog][aria-label="New item"] .cat-pill')].find((x) => /Pantry/.test(x.textContent))?.click());
    await sleep(200);
    await p.evaluate(() => { const d = document.querySelector('[role=dialog][aria-label="New item"]'); [...d.querySelectorAll(".modal-confirm")].pop()?.click(); });
    await sleep(2500);
    await nav.closeFeeder(p);
    check("setup: the walk's item is made in Pantry (read back)", (await itemRow())?.category === "Pantry", JSON.stringify(await itemRow()));

    // ── 9a + 3: Edit item offers every standard category and CAT; save it there ──
    const e1 = await editTo(p, ITEM, CAT);
    const opts = e1.opts || [];
    check("9a: Edit item offers every standard category, Bakery included, then the household's own", STANDARD.every((c) => opts.includes(c)) && opts.indexOf("Other") < opts.indexOf(CAT), JSON.stringify(opts));
    check("3: Edit item offers CAT; saved there (read back)", e1.ok && (await itemRow())?.category === CAT, JSON.stringify({ e1: e1.why, row: await itemRow() }));
    await openSheet(p);
    check('3: CAT reads "1 item"', /1 item\b/.test(rowOf(await readSheet(p), CAT)?.text || ""), rowOf(await readSheet(p), CAT)?.text);
    await closeSheet(p); await nav.closeFeeder(p);

    // ── 4: the last item moves out; CAT stays ──
    const e2 = await editTo(p, ITEM, "Pantry");
    await openSheet(p);
    r = rowOf(await readSheet(p), CAT);
    check('4: the last item moved out (Edit item → Pantry) → CAT stays, "0 items"', e2.ok && !!r && /0 items/.test(r.text) && (await itemRow())?.category === "Pantry", JSON.stringify({ e2: e2.why, row: r }));

    // ── 5: "+ Add item" opens New item with CAT picked ──
    await p.evaluate((SHEET, CAT) => {
      const row = [...document.querySelectorAll(`${SHEET} [aria-labelledby="manage-categories"] [role="listitem"]`)].find((x) => (x.querySelector('button[aria-label="Rename this category"] span')?.textContent || "").includes(CAT));
      row?.querySelector("button.cat-add-item")?.click();
    }, SHEET, CAT);
    await lib.waitSel(p, '[role=dialog][aria-label="New item"]', { visible: true }); await sleep(400);
    const picked = await p.evaluate(() => document.querySelector('[role=dialog][aria-label="New item"] .cat-pill.on')?.textContent.trim() || null);
    check('5: "+ Add item" → New item opens with CAT picked (View & filter closed)', !!picked && picked.includes(CAT) && !(await p.$(SHEET)), JSON.stringify(picked));
    await p.evaluate(() => document.querySelector('[role=dialog][aria-label="New item"] .sheet-close')?.click()); await sleep(500);
    await nav.closeFeeder(p);

    // ── 6: trash the empty CAT → gone at once, the toast; Undo → back ──
    await openSheet(p);
    await p.evaluate((SHEET, CAT) => {
      const row = [...document.querySelectorAll(`${SHEET} [aria-labelledby="manage-categories"] [role="listitem"]`)].find((x) => (x.querySelector('button[aria-label="Rename this category"] span')?.textContent || "").includes(CAT));
      row?.querySelector('button[aria-label="Delete this category"]')?.click();
    }, SHEET, CAT);
    await sleep(1500);
    const toast = await p.evaluate(() => { const t = [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === "Undo"); const box = t?.closest("[role=status], .toast, .op-toast, div"); return t ? (box?.innerText || "").replace(/\s+/g, " ") : null; });
    s = await readSheet(p);
    check("6: trash an empty category → no confirm, gone from the rows and chips at once", !rowOf(s, CAT) && !s.chips.includes(CAT) && !(await p.$("#delete-category-title")), JSON.stringify(s.rows.map((x) => x.name)));
    check("6: gone on the server (read back)", !(await saved()).includes(CAT), JSON.stringify(await saved()));
    check('6: the toast reads "Category deleted" with Undo (fixed text)', !!toast && /Category deleted/.test(toast) && !toast.includes(CAT), JSON.stringify(toast));
    await p.evaluate(() => [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === "Undo")?.click());
    await sleep(2000);
    check("6: Undo brings it back (the row and the server)", !!rowOf(await readSheet(p), CAT) && (await saved()).includes(CAT), JSON.stringify(await saved()));
    await closeSheet(p); await nav.closeFeeder(p);

    // ── 8: rename with its item; the pair follows ──
    const e3 = await editTo(p, ITEM, CAT);
    await openSheet(p);
    await p.evaluate((SHEET, CAT) => {
      [...document.querySelectorAll(`${SHEET} button[aria-label="Rename this category"]`)].find((x) => (x.querySelector("span")?.textContent || "").includes(CAT))?.click();
    }, SHEET, CAT);
    await lib.waitSel(p, CF, { visible: true }); await sleep(300);
    const rn = await p.evaluate((CS) => { const d = document.querySelector(CS); const f = d?.querySelector('input[aria-label="Category"]'); return d ? { title: d.querySelector("h2")?.textContent.trim(), value: f?.value, selected: f ? f.value.slice(f.selectionStart, f.selectionEnd) : null, go: d.querySelector(".op-cat-sheet-go")?.textContent.trim() } : null; }, CS);
    check("8: a row's tap opens the Category sheet to edit it: the name filled in and selected, Save", !!rn && rn.title === "Edit category" && rn.value === CAT && rn.selected === CAT && rn.go === "Save", JSON.stringify(rn));
    await p.click(CF, { clickCount: 3 });
    await p.keyboard.press("Backspace");
    await p.type(CF, CAT2, { delay: 8 });
    await tapGo(p);
    await sleep(2500);
    s = await readSheet(p);
    check("8: Save closes the Category sheet back onto View & filter, the renamed row in view", !s.catSheet && !!rowOf(s, CAT2) && rowOf(s, CAT2).inView, JSON.stringify({ catSheet: s.catSheet, row: rowOf(s, CAT2) }));
    const names = await saved();
    check('8: rename on A → the new name with "1 item", the old one gone (rows)', e3.ok && /1 item\b/.test(rowOf(s, CAT2)?.text || "") && !rowOf(s, CAT), JSON.stringify(s.rows.map((x) => x.text)));
    check("8: the server moved the name and the item (read back)", names.includes(CAT2) && !names.includes(CAT) && (await itemRow())?.category === CAT2, JSON.stringify({ names, item: await itemRow() }));
    await closeSheet(p); await nav.closeFeeder(p);
    if (q) {
      await openSheet(q);
      const seen = await waitFor(q, async () => { const t = await readSheet(q); return { ok: /1 item\b/.test(rowOf(t, CAT2)?.text || "") && !rowOf(t, CAT), rows: t && t.rows.map((x) => x.text) }; }, lib.funcMs(30000));
      check("8: the other member shows the new name with its item and no old name, within one poll", seen.ok, `${Math.round(seen.at / 1000)} s ${JSON.stringify(seen.rows)}`);
      await closeSheet(q); await nav.closeFeeder(q);
    }

    // ── 7: trash a category with items → the move picker; the item lands in Pantry, nothing deleted ──
    await openSheet(p);
    await p.evaluate((SHEET, CAT2) => {
      const row = [...document.querySelectorAll(`${SHEET} [aria-labelledby="manage-categories"] [role="listitem"]`)].find((x) => (x.querySelector('button[aria-label="Rename this category"] span')?.textContent || "").includes(CAT2));
      row?.querySelector('button[aria-label="Delete this category"]')?.click();
    }, SHEET, CAT2);
    await lib.waitSel(p, "#delete-category-title", { visible: true }); await sleep(300);
    const conf = await p.evaluate(() => {
      const d = document.querySelector("#delete-category-title").closest("[role=alertdialog]");
      const sel = d.querySelector("select");
      return { sel: !!sel, picked: sel ? sel.options[sel.selectedIndex]?.textContent.trim() : null, empty: sel ? [...sel.options].some((o) => o.value === "") : null, btn: d.querySelector(".modal-remove")?.textContent.trim() };
    });
    check("7: a category with items opens the confirm: the move picker required (no empty choice), Pantry preselected", conf.sel && conf.empty === false && /Pantry/.test(conf.picked || "") && conf.btn === "Move & Delete Category", JSON.stringify(conf));
    await p.evaluate(() => document.querySelector("#delete-category-title").closest("[role=alertdialog]").querySelector(".modal-remove").click());
    await sleep(2500);
    const it = await itemRow();
    check("7: the item lands in Pantry, not deleted; the name is gone (read back)", it?.category === "Pantry" && !it.deleted_at && !(await saved()).includes(CAT2), JSON.stringify({ it, saved: await saved() }));
    await closeSheet(p); await nav.closeFeeder(p);
    }   // rest
  } catch (e) {
    check("the walk ran to the end", false, e.message);
  } finally {
    try {
      for (const it of await rest("GET", `catalog_items?select=id&household_id=eq.${HH}&name=eq.${encodeURIComponent(ITEM)}&deleted_at=is.null`)) {
        await rpc("remove_list_item", { p_household_id: HH, p_catalog_item_id: it.id }).catch(() => {});
        await rpc("delete_custom_catalog_item", { p_household_id: HH, p_catalog_item_id: it.id }).catch((e) => log(`delete item: ${e.message}`));
      }
      for (const n of (await saved()).filter((x) => x.startsWith("CP "))) await rpc("delete_household_category", { p_household_id: HH, p_name: n, p_move_to: "Pantry" }).catch((e) => log(`delete category: ${e.message}`));
      const leftItems = (await rest("GET", `catalog_items?select=id&household_id=eq.${HH}&name=eq.${encodeURIComponent(ITEM)}&deleted_at=is.null`)).length;
      const leftCats = (await saved()).filter((x) => x.startsWith("CP ")).length;
      check("tidied: the walk's item and categories deleted the app's way (read back)", leftItems === 0 && leftCats === 0, `items ${leftItems} · categories ${leftCats}`);
    } catch (e) { check("the tidy ran", false, e.message); }
    if (pb) pb.disconnect();
    await p.goto(BASE + "#/home", { waitUntil: "networkidle2" }).catch(() => {});
  }
  log(`${checks - fails}/${checks} ${fails ? "FAIL" : "ALL PASS"}`);
  b.disconnect();
})().catch((e) => { console.error(e); process.exit(1); });
