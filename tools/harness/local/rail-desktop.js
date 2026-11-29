// One add: both feeder rails on DESKTOP (mouse / trackpad), flag on. A desktop viewport (no touch), real mouse
// input through puppeteer (pointer events, pointerType mouse). Per feeder:
//   track     the rail overflows and shows the List rail's scroll track (offsetHeight − clientHeight = 4 px)
//   drag      click-and-drag across the rail → scrollLeft moves; no text selected after; the release toggles no chip
//   wheel     a vertical wheel over the rail → scrollLeft moves (the wheel is the rail's); at its end the wheel is left
//             to the page (not prevented) and the rail stays put
//   click     a plain click on a chip still selects it (and a second clears it)
// The Meals half fakes the meals + placements READS in this tab (16 meals, all eight types, so the type rail shows
// and overflows); any write to those tables is aborted. Read-only. Flag-on build, signed in; local or `remote`.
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
  id: `00000000-0000-4000-8000-0000000003${String(k + 10)}`, name: `Desk Meal ${k + 1}`, kind: "meal", from_meal_ids: null,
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

async function walk(p, name, sel, chipName) {
  const railSel = `${sel} .feeder-rail .cat-rail`;
  await p.waitForFunction((railSel) => { const r = document.querySelector(railSel); return !!r && r.scrollWidth - r.clientWidth > 20; }, { timeout: 8000 }, railSel).catch(() => {});
  await sleep(300);
  const st = () => p.evaluate((railSel) => {
    const r = document.querySelector(railSel); if (!r) return null; const b = r.getBoundingClientRect();
    return { left: Math.round(r.scrollLeft), max: r.scrollWidth - r.clientWidth, track: r.offsetHeight - r.clientHeight, x: b.left, y: b.top + b.height / 2, w: b.width,
      on: [...r.querySelectorAll(".cat-pill.on")].map((c) => c.textContent.trim()), sel: String(window.getSelection() || "") };
  }, railSel);
  const a = await st();
  check(`${name}: the rail overflows with the List rail's scroll track (4 px)`, !!a && a.max > 20 && a.track === 4, JSON.stringify(a && { max: a.max, track: a.track }));
  if (!a) return;
  // drag
  await p.mouse.move(a.x + a.w * 0.75, a.y); await p.mouse.down();
  for (let i = 1; i <= 10; i++) { await p.mouse.move(a.x + a.w * (0.75 - 0.05 * i), a.y); await sleep(16); }
  await p.mouse.up(); await sleep(400);
  const b = await st();
  check(`${name}: click-and-drag scrolls the rail (scrollLeft grows)`, b.left > a.left + 20, `scrollLeft ${a.left} → ${b.left}`);
  check(`${name}: no text selected after the drag; the release toggled no chip`, b.sel === "" && JSON.stringify(b.on) === JSON.stringify(a.on), JSON.stringify({ sel: b.sel, on: [a.on, b.on] }));
  // wheel
  await p.evaluate((railSel) => { document.querySelector(railSel).scrollLeft = 0; }, railSel); await sleep(300);
  await p.evaluate(() => { window.__lastWheel = null; if (!window.__wheelSpy) { window.__wheelSpy = true; window.addEventListener("wheel", (e) => { window.__lastWheel = e.defaultPrevented; }); } });
  await p.mouse.move(a.x + a.w * 0.5, a.y);
  await p.mouse.wheel({ deltaY: 240 }); await sleep(400);
  const c = await st(); const prevented = await p.evaluate(() => window.__lastWheel);
  check(`${name}: a vertical wheel over the rail moves it sideways (the rail takes it)`, c.left > 20 && prevented === true, JSON.stringify({ left: c.left, prevented }));
  await p.evaluate((railSel) => { const r = document.querySelector(railSel); r.scrollLeft = r.scrollWidth; }, railSel); await sleep(300);
  const atEnd = (await st()).left;
  await p.mouse.wheel({ deltaY: 240 }); await sleep(400);
  const d = await st(); const prevented2 = await p.evaluate(() => window.__lastWheel);
  check(`${name}: at its end the wheel is left to the page (not prevented), the rail stays put`, prevented2 === false && d.left === atEnd, JSON.stringify({ atEnd, left: d.left, prevented2 }));
  // a plain click still selects a chip
  await p.evaluate((railSel) => { document.querySelector(railSel).scrollLeft = 0; }, railSel); await sleep(300);
  const box = await p.evaluate((railSel, chipName) => { const c = [...document.querySelectorAll(`${railSel} .cat-pill`)].find((x) => x.textContent.replace(/[^A-Za-z ]/g, "").trim() === chipName); if (!c) return null; const r = c.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, railSel, chipName);
  if (box) { await p.mouse.click(box.x, box.y); await sleep(500); }
  const e = await st();
  const picked = e.on.some((t) => t.replace(/[^A-Za-z ]/g, "").trim() === chipName);
  if (box) { await p.mouse.click(box.x, box.y); await sleep(500); }
  const f = await st();
  check(`${name}: a plain click still selects a chip ("${chipName}"), a second clears it`, !!box && picked && !f.on.some((t) => t.replace(/[^A-Za-z ]/g, "").trim() === chipName), JSON.stringify({ box: !!box, on: e.on, after: f.on }));
}

(async () => {
  const b = await connect(); const p = await firstPage(b);
  await p.setViewport({ width: 1280, height: 900, deviceScaleFactor: 1, isMobile: false, hasTouch: false });
  // a desktop pointer (puppeteer's emulateMediaFeatures allows neither): fine + hover, as picker-frame does
  const cdp = await p.createCDPSession();
  await cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "hover", value: "hover" }, { name: "pointer", value: "fine" }] });
  try {
    await nav.openFeeder(p, BASE);
    await walk(p, "List feeder", ".item-picker", "Staples");
    await nav.closeFeeder(p);
    await fakeMeals(p, true);
    await p.goto(BASE + "#/plan", { waitUntil: "networkidle2" }); await sleep(2500);
    await p.evaluate(() => (document.querySelector('.plan-ctl .hdr-action[aria-label="Add a meal to this week"]') || document.querySelector(".plan-welcome-add"))?.click());
    await p.waitForSelector(".meals-feeder.open", { visible: true, timeout: 10000 }); await sleep(800);
    await walk(p, "Meals feeder", ".meals-feeder", "Lunch");
    await p.evaluate(() => document.querySelector(".meals-feeder .item-search-done")?.click()); await sleep(700);
  } catch (e) {
    check("the walk ran to the end", false, e.message);
  } finally {
    await fakeMeals(p, false).catch(() => {});
    await p.goto(BASE + "#/home", { waitUntil: "networkidle2" }).catch(() => {});
    await cdp.send("Emulation.setEmulatedMedia", { features: [] }).catch(() => {});
    await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  }
  log(`${checks - fails}/${checks} ${fails ? "FAIL" : "ALL PASS"}`);
  b.disconnect();
})().catch((e) => { console.error(e); process.exit(1); });
