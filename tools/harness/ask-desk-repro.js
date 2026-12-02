// ask-desk-repro.js — the Ask run on DESKTOP with a real mouse (Dan, 2026-11-29: "after picking 2 of 2 the wagon slides
// partly in (That's it!) and stops; the run won't exit" — desktop Chrome only). Makes (once) "Pair" (Shopper, pick 2,
// 3 tiles) and "Twin" (Explorer, pick 2, 3 tiles) in Cody Test House, then per ask and per window height
// (OP_HEIGHTS, default 800,700,620): opens the run, picks 2 tiles with real mouse clicks, screenshots the wagon over
// time, sends it the way a mouse would (Shopper: a click on the tub's That's it!; Explorer: a mouse drag), and if
// the run is still open, holds Done with a real mouse press (1.3 s). Logs where the wagon is against the frame and
// whether the run reached Great picks / closed. Leaves the asks; the landed items are taken back off at the end.
//   OP_VIEW=desktop node -r ./local/use-local.js ask-desk-repro.js      (OP_LOCAL_PORT for another build)
const lib = require("./lib");
const { sleep, log, connect, firstPage } = lib;
const BASE = lib.DEV_URL;
const nav = require("./oneadd-nav");
const HEIGHTS = (process.env.OP_HEIGHTS || "800,700,620").split(",").map(Number);
let fails = 0;
const check = (name, ok, detail = "") => { log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`); if (!ok) fails++; };
const clickText = (p, re, scope = "button") => p.evaluate((src, scope) => {
  const r = new RegExp(src, "i");
  const b = [...document.querySelectorAll(scope)].find((b) => b.offsetParent !== null && r.test(b.innerText.replace(/\s+/g, " ").trim()));
  if (!b) return null; b.scrollIntoView({ block: "center" }); b.click(); return b.innerText.replace(/\s+/g, " ").trim();
}, re.source, scope);
const setInput = (p, sel, value) => p.evaluate((sel, value) => {
  const el = document.querySelector(sel); if (!el) return false;
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value").set.call(el, value);
  el.dispatchEvent(new Event("input", { bubbles: true })); return true;
}, sel, value);
let ONE_ADD = false;
async function ensureAsk(p, label, look, target, nItems) {
  if (ONE_ADD) {
    if ((await nav.feederAskLabels(p, BASE)).includes(`Ask ${label}`)) return "exists";
    await nav.feederOpenSheet(p, BASE);
    await clickText(p, /New ask$/, '[role="dialog"][aria-label="View and filter"] button'); await sleep(900);
  } else {
    await p.goto(BASE + "#/browse", { waitUntil: "networkidle2" }); await sleep(2500);
    if ((await p.evaluate(() => [...document.querySelectorAll(".cat-rail .people-pill")].map((b) => b.innerText.trim()))).includes(`Ask ${label}`)) return "exists";
    await p.click('button[aria-label="Filters"]'); await sleep(700);
    const listed = await p.evaluate(() => [...document.querySelectorAll('[aria-labelledby="manage-asks"] [role="listitem"]')].map((r) => r.innerText.split("\n")[0].trim()));
    if (listed.includes(`Ask ${label}`)) { await p.keyboard.press("Escape"); await p.evaluate(() => document.querySelector(".modal-overlay")?.click()); await sleep(400); return "exists (in more)"; }
    await clickText(p, /New ask$/, '[role="dialog"][aria-label="View and organize"] button'); await sleep(900);
  }
  await setInput(p, "#new-shelf-label", label);
  await setInput(p, "#new-shelf-noun", "snacks");
  await clickText(p, new RegExp(`^${look}`), '[role="radio"]');
  await clickText(p, new RegExp(`^${target}$`), '[role="radio"]');
  await p.evaluate((n) => [...document.querySelectorAll("[data-testid=new-shelf-catalog] button")].slice(0, n).forEach((b) => b.click()), nItems);
  await sleep(400);
  await clickText(p, /^Save ask$/); await sleep(3500);
  return "created";
}
async function openRun(p, label) {
  if (ONE_ADD) { await nav.feederOpenRun(p, BASE, label); return; }
  await p.goto(BASE + "#/browse", { waitUntil: "networkidle2" }); await sleep(2500);
  const hit = await p.evaluate((label) => {
    const b = [...document.querySelectorAll(".cat-rail .people-pill")].find((x) => x.innerText.trim() === `Ask ${label}`);
    if (b) { b.click(); return "pill"; }
    const more = document.querySelector(".cat-rail .cat-pill-more"); if (more) { more.click(); return "more"; }
    return null;
  }, label);
  if (hit === "more") { await sleep(600); await clickText(p, new RegExp(`Ask ${label}$`), ".more-asks-row"); }
  await p.waitForSelector(".ask-run", { visible: true, timeout: 15000 });
}
const state = (p) => p.evaluate(() => {
  const run = document.querySelector(".ask-run"); const w = document.querySelector(".ask-wagonwrap"); const f = document.querySelector(".phone-frame") || document.querySelector(".ask-run");
  const r = (e) => { if (!e) return null; const b = e.getBoundingClientRect(); return { l: Math.round(b.left), r: Math.round(b.right), t: Math.round(b.top), b: Math.round(b.bottom) }; };
  return { run: !!run, screen: run ? (document.querySelector(".ask-finale") ? "finale" : document.querySelector(".ask-shelf") ? "shelf" : document.querySelector(".ask-turn") ? "turn" : "?") : "closed",
    wagon: r(w), wagonCls: w?.className || null, transform: w?.style.transform || null, frame: r(f), runBox: r(run), vw: innerWidth, vh: innerHeight,
    failed: document.querySelector(".ask-failed")?.innerText || null, done: document.querySelector(".ask-top .ask-done")?.innerText || null };
});

(async () => {
  const b = await connect(); const p = await firstPage(b);
  await p.setViewport(lib.VIEWPORT); await lib.applyView(p);
  await p.goto(BASE + "#/home", { waitUntil: "networkidle2" });
  await p.waitForFunction(() => window.Clerk && window.Clerk.user, { timeout: 30000 });
  log("bundle " + (await p.evaluate(() => [...document.scripts].map((s) => s.src).find((s) => /main\.[a-z0-9]+\.js/.test(s)) || "")).replace(/.*\//, ""));
  ONE_ADD = await nav.isOneAdd(p);
  log("ask Pair: " + await ensureAsk(p, "Pair", "Shopper", 2, 3));
  log("ask Twin: " + await ensureAsk(p, "Twin", "Explorer", 2, 3));
  for (const h of HEIGHTS) {
    for (const label of ["Pair", "Twin"]) {
      await p.setViewport({ ...lib.VIEWPORT, height: h });
      await openRun(p, label); await sleep(3200);
      if (label === "Pair") await clickText(p, /^Let's pick$/); else await p.evaluate(() => document.querySelector(".ask-go")?.click());
      await sleep(900);
      // two picks, real mouse clicks
      for (let k = 0; k < 2; k++) {
        const t = await p.evaluate((k) => { const e = document.querySelectorAll(".ask-tile")[k]; if (!e) return null; e.scrollIntoView({ block: "center" }); const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, k);
        if (t) await p.mouse.click(t.x, t.y);
        await sleep(900);
      }
      const s0 = await state(p); await p.screenshot({ path: `${lib.OUT}/desk-${label}-${h}-full-a.png` });
      await sleep(2500);
      const s1 = await state(p); await p.screenshot({ path: `${lib.OUT}/desk-${label}-${h}-full-b.png` });
      log(`${label} @ ${h}: full → ${JSON.stringify(s0)}`);
      log(`${label} @ ${h}: +2.5 s → ${JSON.stringify({ wagon: s1.wagon, cls: s1.wagonCls, tr: s1.transform, frame: s1.frame, done: s1.done })}`);
      // send, the mouse's way
      if (label === "Pair") {
        const tap = await p.evaluate(() => { const e = document.querySelector(".ask-shelf .ask-tub-send"); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
        if (tap) await p.mouse.click(tap.x, tap.y); else log("no tub That's it! to click");
      } else {
        const box = await p.evaluate(() => { const r = document.querySelector(".ask-wagonwrap").getBoundingClientRect(); return { x: r.left + r.width * 0.4, y: r.top + r.height * 0.85 }; });
        await p.mouse.move(box.x, box.y); await p.mouse.down(); await p.mouse.move(box.x + 120, box.y, { steps: 8 }); await p.mouse.up();
      }
      await sleep(3500);
      let s2 = await state(p); await p.screenshot({ path: `${lib.OUT}/desk-${label}-${h}-after-send.png` });
      log(`${label} @ ${h}: after the send → ${JSON.stringify({ screen: s2.screen, wagon: s2.wagon, cls: s2.wagonCls, tr: s2.transform, failed: s2.failed })}`);
      if (s2.screen === "shelf") {
        // the run is stuck: hold Done with a real mouse press
        const d = await p.evaluate(() => { const e = document.querySelector(".ask-top .ask-done"); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
        if (d) { await p.mouse.move(d.x, d.y); await p.mouse.down(); await sleep(1300); await p.mouse.up(); }
        await sleep(3500);
        s2 = await state(p);
        log(`${label} @ ${h}: after holding Done → ${JSON.stringify({ screen: s2.screen, wagon: s2.wagon, tr: s2.transform })}`);
      }
      check(`${label} (${label === "Pair" ? "Shopper" : "Explorer"}, pick 2) @ ${lib.DESKTOP ? "desktop" : "phone"} ${h}: the wagon sends and Great picks shows`, s2.screen === "finale", JSON.stringify({ screen: s2.screen }));
      // leave: give it back if at the finale, else hold Close/Done
      if (s2.screen === "finale") {
        await sleep(1600);
        const g = await p.evaluate(() => { const e = document.querySelector(".ask-give-back"); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
        if (g) { await p.mouse.move(g.x, g.y); await p.mouse.down(); await sleep(1300); await p.mouse.up(); }
        await sleep(1500);
      }
      const left = await state(p);
      check(`${label} @ ${h}: the run exits`, left.screen === "closed", JSON.stringify({ screen: left.screen }));
      if (left.screen !== "closed") { await p.goto(BASE + "#/home", { waitUntil: "networkidle2" }); await sleep(1500); }
    }
  }
  // tidy: the landed items back off
  try { if (ONE_ADD) await nav.feederZero(p, BASE, null); } catch (e) { log(`tidy: ${e.message}`); }
  log(fails ? `${fails} FAIL` : "ALL PASS");
  b.disconnect();
})().catch((e) => { console.error(e); process.exit(1); });
