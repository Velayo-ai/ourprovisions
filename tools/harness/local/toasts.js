// SHOW THE RESULT, NOT A MESSAGE (one add, 2026-11-28). On the dev DB as the test account, through the app.
//   glow       the List feeder: 3 items added, Done → those 3 rows glow (.op-arrive) on the list; no toast; gone ~1.4 s
//   no toast   a plain add (the feeder's +, its Return-add) shows no toast
//   check-off  3 quick checks → ONE toast "✓ 3 checked · Undo all" → Undo all → all 3 unchecked; a single check → one
//              toast "✓ {item} checked · Undo"; once it's in the cart, a tap on its circle (the tray) unchecks it
//   copied     Share the app with no share sheet (the clipboard path) → its card reads "Copied ✓" for ~2 s, no toast
//   problem    a forced failure (the add's write answered 400) → the Problem tone: the ⚠ pill with Dismiss
// Tidy: the walk's items off the list (the app's own RPC), read back. Flag-on build, signed in; local or `remote`.
const lib = require("../lib.js");
const { restFor } = require("./rest.js");
const nav = require("../oneadd-nav.js");
const REMOTE = process.argv[2] === "remote";
const BASE = REMOTE ? lib.DEV_URL : require("./use-local.js").LOCAL_URL;
const HOUSE = process.env.OP_HOUSE || "Cody Test House";
const { sleep, log, connect, firstPage } = lib;

let checks = 0, fails = 0;
const check = (name, ok, detail = "") => { checks++; if (!ok) fails++; log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`); };
const toast = (p) => p.evaluate(() => { const d = document.querySelector(".op-toast"); return d ? { text: d.firstElementChild?.textContent.trim(), tone: [...d.classList].find((c) => c.startsWith("tone-")) || null } : null; });
const undos = (p) => p.evaluate(() => [...document.querySelectorAll(".check-undo")].map((d) => ({ text: d.querySelector(".check-undo-text")?.textContent.trim(), btn: d.querySelector(".check-undo-btn")?.textContent.trim() })));
const rowsChecked = (p, names) => p.evaluate((names) => names.map((n) => {
  const row = [...document.querySelectorAll(".list-item")].find((r) => r.querySelector(".li-name")?.firstChild?.textContent.trim() === n);
  return row ? row.querySelector(".shop-check")?.getAttribute("aria-checked") === "true" : null;
}), names);
const clickCheck = (p, n) => p.evaluate((n) => { const row = [...document.querySelectorAll(".list-item")].find((r) => r.querySelector(".li-name")?.firstChild?.textContent.trim() === n); row?.querySelector(".shop-check")?.click(); return !!row; }, n);

const glowRec = (p) => p.evaluate(() => {   // every row that glows from now (a late row glows when it lands, 2026-12-01)
  window.__glow = new Set(); clearInterval(window.__glowT);
  window.__glowT = setInterval(() => document.querySelectorAll(".list-item.op-arrive").forEach((r) => window.__glow.add(r.querySelector(".li-name")?.firstChild?.textContent.trim())), 40);
});
const glowSeen = (p) => p.evaluate(() => { clearInterval(window.__glowT); return [...(window.__glow || [])]; });
(async () => {
  const b = await connect(); const p = await firstPage(b);
  await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const { rest, rpc } = restFor(p);
  await p.goto(BASE + "#/shop", { waitUntil: "networkidle2" }); await sleep(2500);
  const HH = (await rest("GET", `households?select=id&name=eq.${encodeURIComponent(HOUSE)}&deleted_at=is.null`))[0]?.id;
  let names = [];
  try {
    // ── glow after Done, no toast ──
    await nav.openFeeder(p, BASE);
    // the feeder's rows can still be loading when it opens (2026-12-02 under load: none yet → names [] → every check after
    // it failed): wait for three it can add, up to lib.FUNC_MS
    await lib.waitSel(p, ".item-picker .pick-group .pick-row:not(.on):nth-of-type(3)", { visible: true }, "feeder rows").catch(() => {});
    names = await p.evaluate(async () => {
      const s = (ms) => new Promise((r) => setTimeout(r, ms)); const out = [];
      for (const r of [...document.querySelectorAll(".item-picker .pick-group .pick-row:not(.on)")].slice(0, 3)) { out.push((r.querySelector(".pick-name")?.innerText || "").replace(/^★\s*/, "").replace(/, on the list$/, "").trim()); (r.querySelector(".pick-hit") || r).click(); await s(500); }
      return out;
    });
    await sleep(1200);
    await glowRec(p);
    await p.evaluate(() => document.querySelector(".item-picker .item-search-done").click());
    await sleep(1250);
    check("… and no toast (no \"N added\")", !(await toast(p)), JSON.stringify(await toast(p)));
    // each row glows once it is on the List (a row the List hadn't read yet glows when it arrives), then the glow goes
    let gone = false; const tg = Date.now();
    while (Date.now() - tg < 9000) { await sleep(200); const n = await p.evaluate(() => document.querySelectorAll(".list-item.op-arrive").length); const seen = await p.evaluate(() => (window.__glow || new Set()).size); if (n === 0 && seen >= 3) { gone = true; break; } }
    const glow = await glowSeen(p);
    check("Done → the 3 rows added this visit glow on the list", names.length === 3 && names.every((n) => glow.includes(n)), JSON.stringify({ names, glow }));
    check("… the glow is gone after ~1.4 s (each row's own)", gone);
    // a plain Return-add: no toast either
    await nav.openFeeder(p, BASE);
    await p.type(".item-picker .item-search-field input", "Garlic", { delay: 12 }); await sleep(500);
    await p.keyboard.press("Enter"); await sleep(1500);
    check("a plain add (Return) shows no toast", !(await toast(p)), JSON.stringify(await toast(p)));
    await nav.closeFeeder(p); await sleep(600);
    names.push("Garlic");

    // ── one check-off toast, never a stack ──
    const three = names.slice(0, 3);
    for (const n of three) { await clickCheck(p, n); await sleep(150); }
    await sleep(300);
    let u = await undos(p);
    check("3 quick checks → ONE toast \"✓ 3 checked · Undo all\"", u.length === 1 && u[0].text === "✓ 3 checked" && u[0].btn === "Undo all", JSON.stringify(u));
    await p.evaluate(() => document.querySelector(".check-undo .check-undo-btn")?.click()); await sleep(2000);
    check("Undo all → all 3 unchecked", JSON.stringify(await rowsChecked(p, three)) === "[false,false,false]", JSON.stringify(await rowsChecked(p, three)));
    await sleep(500);
    await clickCheck(p, three[0]); await sleep(300);
    u = await undos(p);
    check("a single check → one toast \"✓ {item} checked · Undo\"", u.length === 1 && u[0].text === `✓ ${three[0]} checked` && u[0].btn === "Undo", JSON.stringify(u));
    const tone = await p.evaluate(() => { const d = document.querySelector(".check-undo"); return d && { bg: getComputedStyle(d).backgroundColor, tick: getComputedStyle(d.querySelector(".check-undo-tick")).color, btn: getComputedStyle(d.querySelector(".check-undo-btn")).color }; });
    check("… in the Heads-up tone: sand #F1E7D8, a teal ✓, the brown action — not the dark pill", tone?.bg === "rgb(241, 231, 216)" && tone.tick === "rgb(10, 119, 109)" && tone.btn === "rgb(138, 95, 58)", JSON.stringify(tone));
    await sleep(3500);   // past the 3 s hold: the row is in the cart now; the toast (5 s) still up
    const ov = await p.evaluate(() => {
      const t = document.querySelector(".check-undo"), tr = document.querySelector(".in-cart-tray");
      if (!t || !tr) return { toast: !!t, tray: !!tr };
      const a = t.getBoundingClientRect(), b = tr.getBoundingClientRect();
      const hits = !(a.bottom <= b.top || a.top >= b.bottom || a.right <= b.left || a.left >= b.right);
      return { toast: true, tray: true, hits, toastTop: Math.round(a.top), trayBottom: Math.round(b.bottom), spacer: !!document.querySelector(".check-undo-spacer") };
    });
    check("… its box doesn't overlap the In cart tray; the List reserves room for it", ov.toast && ov.tray && !ov.hits && ov.spacer, JSON.stringify(ov));
    await sleep(3000);   // the rest of the toast's time
    await p.evaluate(() => { const h = document.querySelector(".in-cart-tray .tray-head"); if (h && h.getAttribute("aria-expanded") !== "true") h.click(); }); await sleep(500);
    const inTray = await p.evaluate((n) => [...document.querySelectorAll(".in-cart-tray .tray-body .list-item")].some((r) => r.querySelector(".li-name")?.textContent.trim() === n), three[0]);
    await p.evaluate((n) => { const r = [...document.querySelectorAll(".in-cart-tray .tray-body .list-item")].find((x) => x.querySelector(".li-name")?.textContent.trim() === n); r?.querySelector(".shop-check")?.click(); }, three[0]);
    await sleep(2000);
    const back = await rowsChecked(p, [three[0]]);
    check("a tap on a checked row's circle (In cart) unchecks it — the per-item undo in place", inTray && back[0] === false, JSON.stringify({ inTray, back }));
    await sleep(5500);

    // ── Copied ✓ (Share the app, the clipboard path) ──
    const origin = new URL(BASE).origin;
    await b.defaultBrowserContext().overridePermissions(origin, ["clipboard-read", "clipboard-write", "clipboard-sanitized-write"]).catch(() => {});
    await p.evaluate(() => { Object.defineProperty(Navigator.prototype, "share", { value: undefined, configurable: true }); });
    await p.evaluate(() => document.querySelector('button[aria-label="Manage place"]')?.click()); await sleep(1200);
    const appBtn = () => p.evaluate(() => { const b = [...document.querySelectorAll("button")].find((x) => /Share the app|Copied ✓/.test(x.textContent) && /Recommend the app/.test(x.textContent)); return b ? b.querySelector("div > div")?.textContent.trim() || b.textContent : null; });
    await p.evaluate(() => [...document.querySelectorAll("button")].find((x) => /Recommend the app/.test(x.textContent))?.click()); await sleep(400);
    const t0 = Date.now();
    const c1 = await appBtn(); const t1 = await toast(p);
    let c2 = c1, backAt = null;
    while (Date.now() - t0 < 4000) { await sleep(200); c2 = await appBtn(); if (/Share the app/.test(c2 || "")) { backAt = Date.now() - t0; break; } }
    check("Share the app (clipboard) → its card reads \"Copied ✓\", no toast; back after ~2 s", /Copied ✓/.test(c1 || "") && !t1 && backAt !== null && backAt >= 1600 && backAt <= 3200, JSON.stringify({ c1, t1, c2, backAt }));
    await p.keyboard.press("Escape"); await sleep(300);
    await p.evaluate(() => document.querySelector(".modal-overlay")?.click()); await sleep(600);

    // ── a forced failure → the Problem tone ──
    await p.setRequestInterception(true);
    p.on("request", (r) => {
      if (r.method() === "POST" && /\/rest\/v1\/rpc\/adjust_list_item_quantity/.test(r.url())) return r.respond({ status: 400, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify({ code: "P0001", message: "forced by the harness" }) });
      r.continue();
    });
    await nav.openFeeder(p, BASE);
    await p.evaluate(() => { const r = [...document.querySelectorAll(".item-picker .pick-group .pick-row:not(.on)")][0]; (r?.querySelector(".pick-hit") || r)?.click(); });
    await sleep(2000);
    await nav.closeFeeder(p); await sleep(500);
    const prob = await p.evaluate(() => { const d = document.querySelector(".op-problem"); return d ? { text: d.textContent.trim(), dismiss: [...d.querySelectorAll("button")].some((x) => x.textContent.trim() === "Dismiss"), bg: getComputedStyle(d).backgroundColor } : null; });
    check("a forced failure → the Problem tone: the dark ⚠ pill with Dismiss", !!prob && /^⚠/.test(prob.text) && prob.dismiss && prob.bg === "rgb(44, 26, 14)", JSON.stringify(prob));
    await p.evaluate(() => [...document.querySelectorAll(".op-problem button")].find((x) => x.textContent.trim() === "Dismiss")?.click()); await sleep(400);
    check("… Dismiss clears it", !(await p.$(".op-problem")));
  } catch (e) {
    check("the walk ran to the end", false, e.message);
  } finally {
    p.removeAllListeners("request"); await p.setRequestInterception(false).catch(() => {});
    for (const r of await rest("GET", `list_items?select=catalog_item_id&household_id=eq.${HH}&quantity=gt.0&deleted_at=is.null`)) {
      await rpc("remove_list_item", { p_household_id: HH, p_catalog_item_id: r.catalog_item_id }).catch((e) => log(`unlist: ${e.message}`));
    }
    const lr = await rest("GET", `list_items?select=id&household_id=eq.${HH}&quantity=gt.0&status=neq.bought&deleted_at=is.null`);
    check("tidied: nothing on the list", lr.length === 0, `list ${lr.length}`);
    await p.goto(BASE + "#/home", { waitUntil: "networkidle2" }).catch(() => {});
  }
  log(`${checks - fails}/${checks} ${fails ? "FAIL" : "ALL PASS"}`);
  b.disconnect();
})().catch((e) => { console.error(e); process.exit(1); });
