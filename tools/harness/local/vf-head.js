// One add: View & filter keeps its ✕ and title whole while its body scrolls (Dan's IMG_7166, dev 37f0d1c: the ✕ cut in
// half by the sheet's top edge, the title tight against it), and its AISLES chips show one icon per aisle
// (2026-12-15: categoryGlyph is the one source — Other 🛒, a household's own aisle 📦).
// Phone view (390×640, so the sheet's body overflows), touch emulation, real CDP touch swipes.
//   - on open: the ✕ and the title wholly inside the sheet, below its top edge; the body at its top (scrollTop 0)
//   - AISLES: Other shows 🛒, the walk's own aisle 📦
//   - finger swipes scroll the body to its end; the ✕ and the title haven't moved and are still wholly inside the
//     sheet, the ✕ on top at its centre with its 44 px tap area; a tap on it closes the sheet
//   - (2026-12-20, prompts 11922e9 / af624e2) the sheet has no text field; its "+ New category" opens the Category card over it:
//     a compact card at the top under the safe area (its height its content, the backdrop over the whole screen), the ✕
//     and "New category" whole at its top, the field focused right under them, Cancel and Create below, all in the top
//     part of the screen; its ✕ closes it back onto View & filter
// Its two catalog items (one in Other, one in its own aisle) are made with the app's RPC and deleted at the end, read
// back. Flag-on (one add) build, signed in; local or `remote`.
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
const OWN_AISLE = `Ooo ${stamp}`;
const ITEMS = [[`Harness VF Other ${stamp}`, "Other"], [`Harness VF Thing ${stamp}`, OWN_AISLE]];
const SHEET = '[role=dialog][aria-label="View and filter"]';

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
  await p.setViewport({ width: 390, height: 640, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const cdp = await p.createCDPSession();
  const { rest, rpc } = restFor(p);
  await p.goto(BASE + "#/home", { waitUntil: "networkidle2" }); await sleep(1500);
  const HH = (await rest("GET", `households?select=id&name=eq.${encodeURIComponent(HOUSE)}&deleted_at=is.null`))[0]?.id;
  const cid = async (name) => (await rest("GET", `catalog_items?select=id&name=eq.${encodeURIComponent(name)}&deleted_at=is.null&household_id=eq.${HH}`))[0]?.id;
  const made = [];
  const st = () => p.evaluate((SHEET) => {
    const sh = document.querySelector(SHEET);
    if (!sh) return null;
    const r = (e) => { if (!e) return null; const q = e.getBoundingClientRect(); return { top: Math.round(q.top), bottom: Math.round(q.bottom), left: Math.round(q.left), right: Math.round(q.right), w: Math.round(q.width), h: Math.round(q.height), x: Math.round(q.left + q.width / 2), y: Math.round(q.top + q.height / 2) }; };
    const x = sh.querySelector(".sheet-close"), h2 = sh.querySelector("h2");
    // the scroller: .sheet-body when there is one (the fix), else the sheet itself (before it)
    const body = sh.querySelector(".sheet-body") || sh;
    const xr = r(x), hit = xr ? document.elementFromPoint(xr.x, xr.y) : null;
    const chips = [...sh.querySelectorAll('[aria-labelledby="feeder-aisles"] .cat-pill')].map((c) => ({ glyph: (c.querySelector(".cat-em")?.textContent || "").trim(), label: c.textContent.replace(c.querySelector(".cat-em")?.textContent || "", "").trim() }));
    return { sheet: r(sh), x: xr, h2: r(h2), title: h2?.textContent.trim(), bodyIsSheet: body === sh, top: Math.round(body.scrollTop), max: body.scrollHeight - body.clientHeight, body: r(body),
      xOnTop: !!hit && (hit === x || x.contains(hit)), chips };
  }, SHEET);
  const whole = (s) => !!s && !!s.x && !!s.h2 && s.x.top >= s.sheet.top && s.x.bottom <= s.sheet.bottom && s.h2.top >= s.sheet.top + 8 && s.h2.bottom <= s.sheet.bottom;
  try {
    const me = await p.evaluate(() => window.Clerk?.user?.id);
    const uid = (await rest("GET", `users?select=id&clerk_id=eq.${me}`))[0]?.id;
    for (const [name, cat] of ITEMS) {
      const id = await rpc("insert_custom_catalog_item", { p_name: name, p_category: cat, p_household_id: HH, p_created_by: uid });
      if (id) made.push(name);
    }
    await p.reload({ waitUntil: "networkidle2" }); await sleep(1500);
    await nav.openFeeder(p, BASE);
    await p.click('.item-picker .pick-tool[aria-label="View and filter"]'); await sleep(800);
    const a = await st();
    check("on open: the ✕ and the title are wholly inside the sheet, below its top edge", whole(a), JSON.stringify(a && { sheet: a.sheet, x: a.x, h2: a.h2 }));
    check("on open: the body is at its top", !!a && a.top === 0, `scrollTop ${a && a.top}`);
    check("on open: the ✕ keeps its 44 px tap area", !!a && !!a.x && a.x.w >= 44 && a.x.h >= 44, JSON.stringify(a && a.x));
    const chip = (label) => a && a.chips.find((c) => c.label === label);
    check("AISLES: Other shows 🛒", chip("Other")?.glyph === "🛒", JSON.stringify(chip("Other")));
    check(`AISLES: the household's own aisle (${OWN_AISLE}) shows 📦`, chip(OWN_AISLE)?.glyph === "📦", JSON.stringify(chip(OWN_AISLE)));
    check("the body overflows (something to scroll)", !!a && a.max > 40, JSON.stringify(a && { max: a.max, body: a.body }));
    // swipe the body up to its end (from a point in the body, below the head)
    let s = a;
    for (let i = 0; i < 8 && s.top < s.max - 1; i++) {
      const y0 = s.body.bottom - 30, y1 = Math.max(s.h2.bottom + 40, s.body.top + 60);
      await swipe(cdp, s.body.x, y0, s.body.x, y1);
      const nx = await st();
      if (nx.top === s.top) { s = nx; break; }
      s = nx;
    }
    check("finger swipes scroll the body to its end", s.top >= s.max - 1 && s.top > 0, `scrollTop ${a.top} → ${s.top} (max ${s.max})`);
    check("scrolled to the end: the ✕ and the title are still wholly inside the sheet", whole(s), JSON.stringify({ sheet: s.sheet, x: s.x, h2: s.h2 }));
    check("… and haven't moved (the head is pinned)", s.x.top === a.x.top && s.h2.top === a.h2.top, `✕ ${a.x.top} → ${s.x.top} · title ${a.h2.top} → ${s.h2.top}`);
    check("… the ✕ is on top at its centre", s.xOnTop);
    // ── the Category sheet (2026-12-20): no field in View & filter; + New category opens its own sheet ──
    const fields = await p.evaluate((SHEET) => [...document.querySelector(SHEET).querySelectorAll("input, textarea")].filter((e) => !["checkbox", "radio", "button", "submit", "range"].includes((e.getAttribute("type") || "text").toLowerCase())).length, SHEET);
    check("View & filter has no text field (New category and Rename are their own sheet)", fields === 0, `${fields} text field(s)`);
    const nc = await p.evaluate((SHEET) => { const b = document.querySelector(`${SHEET} .cat-pill-new`); if (!b) return null; b.scrollIntoView({ block: "center" }); const q = b.getBoundingClientRect(); return { x: Math.round(q.left + q.width / 2), y: Math.round(q.top + q.height / 2) }; }, SHEET);
    if (nc) await p.touchscreen.tap(nc.x, nc.y);
    await sleep(700);
    const cs = await p.evaluate(() => {
      const d = document.querySelector("[role=dialog].op-cat-sheet");
      if (!d) return null;
      const r = (e) => { if (!e) return null; const q = e.getBoundingClientRect(); return { top: Math.round(q.top), bottom: Math.round(q.bottom), h: Math.round(q.height) }; };
      const f = d.querySelector('input[aria-label="Category"]');
      const sc = d.closest(".op-cat-scrim");
      const inset = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--op-inset-top")) || 0;
      return { sheet: r(d), scrim: r(sc), inset, price: r(d.querySelector("#op-cat-price")), x: r(d.querySelector(".sheet-close")), h2: r(d.querySelector("h2")), title: d.querySelector("h2")?.textContent.trim(), field: r(f), go: r(d.querySelector(".op-cat-sheet-go")), goText: d.querySelector(".op-cat-sheet-go")?.textContent.trim(), cancelText: d.querySelector(".op-cat-sheet-cancel")?.textContent.trim(), focused: document.activeElement === f, vh: window.innerHeight };
    });
    // (2026-12-20, prompt af624e2) a compact card at the top over the dimmed backdrop, not a full-height page
    check('"+ New category" opens the Category card at the top (under the safe area) over View & filter, its height its content',
      !!cs && cs.title === "New category" && Math.abs(cs.sheet.top - (cs.inset + 12)) <= 1 && cs.sheet.h < cs.vh * 0.5 && cs.scrim.top <= 0 && cs.scrim.bottom >= cs.vh && !!(await p.$(SHEET)),
      JSON.stringify(cs && { sheet: cs.sheet, scrim: cs.scrim, inset: cs.inset, vh: cs.vh, title: cs.title }));
    check("… its ✕ and title whole at the top; the field focused right under them; the price under it (estimates G6, G10); Cancel and Create right below",
      !!cs && cs.x.top >= 0 && cs.h2.top >= 0 && cs.focused && cs.field.top >= cs.h2.bottom && cs.field.top - cs.h2.bottom <= 40 && cs.goText === "Create" && cs.cancelText === "Cancel" && !!cs.price && cs.price.top >= cs.field.bottom && cs.price.top - cs.field.bottom <= 90 && Math.abs(cs.price.h - cs.field.h) <= 1 && cs.go.top >= cs.price.bottom && cs.go.top - cs.price.bottom <= 90,
      JSON.stringify(cs && { x: cs.x, h2: cs.h2, field: cs.field, price: cs.price, go: cs.go, focused: cs.focused }));
    check("… field and Create in the top part of the screen (above any keyboard: under 45% of the height)", !!cs && cs.go.bottom <= cs.vh * 0.45, JSON.stringify(cs && { goBottom: cs.go.bottom, vh: cs.vh }));
    await p.evaluate(() => document.querySelector("[role=dialog].op-cat-sheet .sheet-close")?.click()); await sleep(500);
    check("its ✕ closes it back onto View & filter", !(await p.$("[role=dialog].op-cat-sheet")) && !!(await p.$(SHEET)));
    s = await st();
    await p.touchscreen.tap(s.x.x, s.x.y); await sleep(700);
    check("a tap on the ✕ closes the sheet", !(await p.$(SHEET)));
  } catch (e) {
    check("the walk ran to the end", false, e.message);
  } finally {
    await p.evaluate((SHEET) => document.querySelector(SHEET)?.querySelector(".sheet-close")?.click(), SHEET).catch(() => {});
    await nav.closeFeeder(p).catch(() => {});
    for (const n of made) { const id = await cid(n).catch(() => null); if (id) await rpc("delete_custom_catalog_item", { p_household_id: HH, p_catalog_item_id: id }).catch((e) => log(`tidy: ${n}: ${e.message}`)); }
    const left = [];
    for (const [n] of ITEMS) if (await cid(n).catch(() => null)) left.push(n);
    check("tidied: the walk's two items deleted", left.length === 0, left.join(", "));
    await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await p.goto(BASE + "#/home", { waitUntil: "networkidle2" }).catch(() => {});
  }
  log(`${checks - fails}/${checks} ${fails ? "FAIL" : "ALL PASS"}`);
  b.disconnect();
})().catch((e) => { console.error(e); process.exit(1); });
