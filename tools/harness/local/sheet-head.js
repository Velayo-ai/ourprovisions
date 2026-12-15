// One add: New meal and New item keep their ✕ and title whole while the sheet's body scrolls (2026-12-15, as View &
// filter's pinned head — vf-head.js — Dan's IMG_7166: the ✕ cut by the sheet's top edge). Before the fix the sheet was
// its own scroller with the ✕ and the title inside it, so a scroll carried them up under the sheet's top edge.
// OP_SHEET_HEAD picks the sheet: "meal" (New meal, from the Meals feeder's "Create … as a new meal" row) or "item"
// (New item, from the List feeder's "+ New item" row, no category: the category grid shows).
// Phone view (390×560 for New meal, 390×440 for New item, so the body overflows), touch emulation, real CDP touch swipes:
//   - on open: the ✕ and the title wholly inside the sheet, below its top edge; the scroller at its top; ✕ ≥ 44 px
//   - finger swipes scroll the body to its end; the ✕ and the title haven't moved and are still wholly inside the
//     sheet, the ✕ on top at its centre; a tap on it closes the sheet
// Writes nothing: both sheets are closed with ✕, never saved. Flag-on (one add) build, signed in; local or `remote`.
const lib = require("../lib.js");
const nav = require("../oneadd-nav.js");
const REMOTE = process.argv[2] === "remote";
const BASE = REMOTE ? lib.DEV_URL : require("./use-local.js").LOCAL_URL;
const { sleep, log, connect, firstPage } = lib;
const WHICH = process.env.OP_SHEET_HEAD === "item" ? "item" : "meal";
const SHEET = WHICH === "item" ? '[role=dialog][aria-label="New item"]' : '[role=dialog][aria-label="New meal"]';
const NAME = WHICH === "item" ? "New item" : "New meal";

let checks = 0, fails = 0;
const check = (name, ok, detail = "") => { checks++; if (!ok) fails++; log(`${ok ? "PASS" : "FAIL"}  ${NAME}: ${name}${detail ? "  — " + detail : ""}`); };

async function swipe(cdp, x0, y0, x1, y1, steps = 12) {
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: x0, y: y0 }] });
  for (let i = 1; i <= steps; i++) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x0 + ((x1 - x0) * i) / steps, y: y0 + ((y1 - y0) * i) / steps }] });
    await sleep(16);
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await sleep(600);
}

async function open(p) {
  if (WHICH === "item") {
    await nav.openFeeder(p, BASE);
    const ok = await p.evaluate(() => { const b = document.querySelector(".item-picker .pick-create"); if (!b) return false; b.scrollIntoView({ block: "center" }); b.click(); return true; });
    if (!ok) return "no \"+ New item\" row in the feeder";
  } else {
    await p.goto(BASE + "#/plan", { waitUntil: "networkidle2" }); await sleep(1500);
    await p.evaluate(() => (document.querySelector('.plan-ctl .hdr-action[aria-label="Add a meal to this week"]') || document.querySelector(".plan-welcome-add"))?.click());
    await lib.waitSel(p, ".meals-feeder.open", { visible: true }); await sleep(600);
    const i = await p.$(".meals-feeder .item-search-field input"); if (!i) return "no Meals feeder search";
    await i.type(`Head walk ${Date.now().toString(36).slice(-4)}`, { delay: 10 }); await sleep(900);
    const ok = await p.evaluate(() => { const b = document.querySelector(".meals-feeder .meal-create"); if (!b) return false; b.click(); return true; });
    if (!ok) return "no \"Create … as a new meal\" row";
  }
  await sleep(1200);
  return (await p.$(SHEET)) ? "ok" : "the sheet did not open";
}

(async () => {
  const b = await connect(); const p = await firstPage(b);
  // New item is short (≈450 px with its category grid): at 560 it fits, so its walk runs at 440 (about what is left
  // over a phone keyboard), where the sheet's 0.88 × frame cap makes its body overflow.
  await p.setViewport({ width: 390, height: WHICH === "item" ? 440 : 560, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const cdp = await p.createCDPSession();
  await p.goto(BASE + "#/home", { waitUntil: "networkidle2" }); await sleep(1500);
  const st = () => p.evaluate((SHEET) => {
    const sh = document.querySelector(SHEET);
    if (!sh) return null;
    const r = (e) => { if (!e) return null; const q = e.getBoundingClientRect(); return { top: Math.round(q.top), bottom: Math.round(q.bottom), left: Math.round(q.left), right: Math.round(q.right), w: Math.round(q.width), h: Math.round(q.height), x: Math.round(q.left + q.width / 2), y: Math.round(q.top + q.height / 2) }; };
    const x = sh.querySelector(".sheet-close"), h2 = sh.querySelector("h2");
    // the scroller: .sheet-body when there is one (the fix), else the sheet itself (before it)
    const body = sh.querySelector(".sheet-body") || sh;
    const xr = r(x), hit = xr ? document.elementFromPoint(xr.x, xr.y) : null;
    return { sheet: r(sh), x: xr, h2: r(h2), top: Math.round(body.scrollTop), max: body.scrollHeight - body.clientHeight, body: r(body),
      xOnTop: !!hit && !!x && (hit === x || x.contains(hit)) };
  }, SHEET);
  const whole = (s) => !!s && !!s.x && !!s.h2 && s.x.top >= s.sheet.top && s.x.bottom <= s.sheet.bottom && s.h2.top >= s.sheet.top + 8 && s.h2.bottom <= s.sheet.bottom;
  try {
    const o = await open(p);
    check("the sheet opens", o === "ok", o);
    if (o !== "ok") throw new Error(o);
    // the keyboard may have come up on a focused field: put it away so the swipes drive the scroll, not a focus scroll
    await p.evaluate(() => document.activeElement && document.activeElement.blur && document.activeElement.blur()); await sleep(400);
    const a = await st();
    check("on open: the ✕ and the title are wholly inside the sheet, below its top edge", whole(a), JSON.stringify(a && { sheet: a.sheet, x: a.x, h2: a.h2 }));
    check("on open: the scroller is at its top", !!a && a.top === 0, `scrollTop ${a && a.top}`);
    check("on open: the ✕ keeps its 44 px tap area", !!a && !!a.x && a.x.w >= 44 && a.x.h >= 44, JSON.stringify(a && a.x));
    check("the body overflows (something to scroll)", !!a && a.max > 40, JSON.stringify(a && { max: a.max, body: a.body }));
    let s = a;
    for (let i = 0; i < 12 && s.top < s.max - 1; i++) {
      const y0 = s.body.bottom - 30, y1 = Math.max(s.h2.bottom + 40, s.body.top + 60);
      await swipe(cdp, s.body.x, y0, s.body.x, y1);
      const nx = await st();
      if (!nx || nx.top === s.top) { s = nx || s; break; }
      s = nx;
    }
    check("finger swipes scroll the body to its end", s.top >= s.max - 1 && s.top > 0, `scrollTop ${a.top} → ${s.top} (max ${s.max})`);
    check("scrolled to the end: the ✕ and the title are still wholly inside the sheet", whole(s), JSON.stringify({ sheet: s.sheet, x: s.x, h2: s.h2 }));
    check("… and haven't moved (the head is pinned)", s.x.top === a.x.top && s.h2.top === a.h2.top, `✕ ${a.x.top} → ${s.x.top} · title ${a.h2.top} → ${s.h2.top}`);
    check("… the ✕ is on top at its centre", s.xOnTop);
    await p.touchscreen.tap(s.x.x, s.x.y); await sleep(800);
    check("a tap on the ✕ closes the sheet", !(await p.$(SHEET)));
  } catch (e) {
    if (!/^(no |the sheet did not open)/.test(e.message)) check("the walk ran to the end", false, e.message);
  } finally {
    await p.evaluate((SHEET) => document.querySelector(SHEET)?.querySelector(".sheet-close")?.click(), SHEET).catch(() => {});
    await p.keyboard.press("Escape").catch(() => {});
    await nav.closeFeeder(p).catch(() => {});
    await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await p.goto(BASE + "#/home", { waitUntil: "networkidle2" }).catch(() => {});
  }
  log(`${checks - fails}/${checks} ${fails ? "FAIL" : "ALL PASS"}`);
  b.disconnect();
})().catch((e) => { console.error(e); process.exit(1); });
