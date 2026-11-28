// One add: a finger swipes the feeder rail sideways, in BOTH feeders (Dan's iPhone, 2026-11-28: the rail didn't
// move — the layer's touch guard cancelled every drag outside the list). Touch emulation (mobile viewport, hasTouch)
// and real touch events through CDP Input.dispatchTouchEvent (touchStart → touchMove steps → touchEnd), never a
// mouse wheel. Per feeder:
//   - the rail overflows (there is something to scroll), scrollLeft starts at 0
//   - a leftward finger swipe on the rail → its scrollLeft grows; a rightward one → it comes back
//   - the guard still holds: a vertical swipe on the rail and one on the title bar leave the page where it was
//     (window.scrollY 0, the layer's top unchanged); a vertical finger swipe in the list still scrolls the list
// At 320 wide so both rails overflow. The Meals half fakes the meals + placements READS in this tab (16 meals, all
// eight types, so the type rail shows and overflows); any write to those tables is aborted, never sent. Read-only.
// Flag-on build, signed in; local or `remote`.
const lib = require("../lib.js");
const nav = require("../oneadd-nav.js");
const REMOTE = process.argv[2] === "remote";
const BASE = REMOTE ? lib.DEV_URL : require("./use-local.js").LOCAL_URL;
const { sleep, log, connect, firstPage } = lib;

let checks = 0, fails = 0;
const check = (name, ok, detail = "") => { checks++; if (!ok) fails++; log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`); };

const now = new Date().toISOString();
const OCC = ["dinner", "lunch", "breakfast", "dessert", "drink", "snack", "side", "appetizer"];
const MEALS = Array.from({ length: 16 }, (_, k) => ({
  id: `00000000-0000-4000-8000-0000000001${String(k + 10)}`, name: `Swipe Meal ${k + 1}`, kind: "meal", from_meal_ids: null,
  occasion: [OCC[k % OCC.length]], attribution: null, base_servings: 1, instructions: null, created_by: null, created_at: now, meal_ingredients: [],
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

// A one-finger swipe from (x0, y0) to (x1, y1) in `steps` moves, as touch events.
async function swipe(cdp, x0, y0, x1, y1, steps = 12) {
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: x0, y: y0 }] });
  for (let i = 1; i <= steps; i++) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x0 + ((x1 - x0) * i) / steps, y: y0 + ((y1 - y0) * i) / steps }] });
    await sleep(16);
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await sleep(700);
}

async function walk(p, cdp, name, sel) {
  const railSel = `${sel} .feeder-rail .cat-rail`;
  const st = () => p.evaluate((sel, railSel) => {
    const r = document.querySelector(railSel), v = document.querySelector(sel);
    if (!r) return null;
    const b = r.getBoundingClientRect(), t = v.querySelector(".item-search-titlebar").getBoundingClientRect();
    return { left: Math.round(r.scrollLeft), max: r.scrollWidth - r.clientWidth, x: b.left, y: b.top + b.height / 2, w: b.width,
      titleX: t.left + t.width / 3, titleY: t.top + t.height / 2, scrollY: window.scrollY, viewTop: Math.round(v.getBoundingClientRect().top) };
  }, sel, railSel);
  // the rail laid out at this width (it overflows) before measuring
  await p.waitForFunction((railSel) => { const r = document.querySelector(railSel); return !!r && r.scrollWidth - r.clientWidth > 20; }, { timeout: 8000 }, railSel).catch(() => {});
  await sleep(300);
  const a = await st();
  check(`${name}: the rail overflows, at its start`, !!a && a.max > 20 && a.left === 0, JSON.stringify(a && { left: a.left, max: a.max }));
  if (!a) return;
  await swipe(cdp, a.x + a.w * 0.8, a.y, a.x + a.w * 0.15, a.y);
  const b = await st();
  check(`${name}: a leftward finger swipe on the rail scrolls it (scrollLeft grows)`, b.left > a.left + 20, `scrollLeft ${a.left} → ${b.left} (max ${b.max})`);
  await swipe(cdp, b.x + b.w * 0.15, b.y, b.x + b.w * 0.8, b.y);
  const c = await st();
  check(`${name}: a rightward swipe brings it back`, c.left < b.left - 20, `scrollLeft ${b.left} → ${c.left}`);
  await swipe(cdp, c.x + c.w * 0.5, c.y, c.x + c.w * 0.5, c.y + 160);
  await swipe(cdp, c.titleX, c.titleY, c.titleX, c.titleY + 200);
  const d = await st();
  check(`${name}: the guard holds — vertical swipes on the rail and the title bar don't move the page`, d.scrollY === 0 && d.viewTop === a.viewTop, JSON.stringify({ scrollY: d.scrollY, viewTop: [a.viewTop, d.viewTop] }));
  // the list's own vertical scroll by touch, unchanged
  const L = await p.evaluate((sel) => { const l = document.querySelector(`${sel} .ask-search-list`); const r = l.getBoundingClientRect(); return { top: l.scrollTop, x: r.left + r.width / 2, y: r.top + r.height * 0.75, h: r.height }; }, sel);
  await swipe(cdp, L.x, L.y, L.x, L.y - L.h * 0.5);
  const L2 = await p.evaluate((sel) => document.querySelector(`${sel} .ask-search-list`).scrollTop, sel);
  check(`${name}: a finger swipe up in the list still scrolls the list`, L2 > L.top + 20, `scrollTop ${Math.round(L.top)} → ${Math.round(L2)}`);
}

(async () => {
  const b = await connect(); const p = await firstPage(b);
  await p.setViewport({ width: 320, height: 700, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const cdp = await p.createCDPSession();
  try {
    // ── the List feeder ──
    await nav.openFeeder(p, BASE);
    await walk(p, cdp, "List feeder", ".item-picker");
    await nav.closeFeeder(p);
    // ── the Meals feeder (faked reads) ──
    await fakeMeals(p, true);
    await p.goto(BASE + "#/plan", { waitUntil: "networkidle2" }); await sleep(2500);
    await p.evaluate(() => (document.querySelector('.plan-ctl .hdr-action[aria-label="Add a meal to this week"]') || document.querySelector(".plan-welcome-add"))?.click());
    await p.waitForSelector(".meals-feeder.open", { visible: true, timeout: 10000 }); await sleep(800);
    await walk(p, cdp, "Meals feeder", ".meals-feeder");
    await p.evaluate(() => document.querySelector(".meals-feeder .item-search-done")?.click()); await sleep(700);
  } catch (e) {
    check("the walk ran to the end", false, e.message);
  } finally {
    await fakeMeals(p, false).catch(() => {});
    await p.goto(BASE + "#/home", { waitUntil: "networkidle2" }).catch(() => {});
    await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  }
  log(`${checks - fails}/${checks} ${fails ? "FAIL" : "ALL PASS"}`);
  b.disconnect();
})().catch((e) => { console.error(e); process.exit(1); });
