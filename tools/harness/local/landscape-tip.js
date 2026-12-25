// One add: the landscape tip's gate (flag on). Read-only; this browser's own localStorage record is reset at the
// start and removed at the end. Needs an EMPTY list in the test house (8+ staples there: Cody Test House has 38).
//   - a phone (coarse pointer, short side ≤ 500): the empty List shows "Tip: turn your phone sideways to add your
//     staples." (rotating-phone icon); Home's empty list card shows "+ Add items · or turn your phone sideways
//     for your staples"
//   - one shared record: List, Home, List = 3 shows, then neither shows
//   - the first landscape use ends it at once (and after a reload)
//   - a desktop (fine pointer) never sees it; fewer than 8 staples never (this tab's staples read faked empty)
// The Ask-run term (no tip during a run) is Jest's (src/lib/oneAdd.test.js).
// CALM HOME (a calm build; SPEC_home_calm "Before calm Home reaches dev"): Home's tip sits under the buttons of the
// Shopping list section and the line "Everyone in the house can add to it." stays (Amendment 1 D2/D3); the empty list
// must read "Let's build our list.", so the house's trips closed in the last 7 days are aged 8 days first (Amendment 3
// D: else Home says "All set." and shows no tip).
// Two views (2026-11-30): OP_VIEW unset = the phone steps, in the usual harness Chrome; OP_VIEW=desktop = the desktop
// step only, in the desktop Chrome (README), and it checks the media FIRST: a Chrome that can't act as a desktop (no
// hover / fine pointer, which headless Chrome 158 won't emulate) fails it outright instead of passing it unverified.
const lib = require("../lib.js");
const REMOTE = process.argv[2] === "remote";
const BASE = REMOTE ? lib.DEV_URL : require("./use-local.js").LOCAL_URL;
const { sleep, log, connect, firstPage } = lib;
const KEY = "op_one_add_landscape_tip";

let checks = 0, fails = 0;
const check = (name, ok, detail = "") => { checks++; if (!ok) fails++; log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`); };

(async () => {
  const b = await connect(); const p = await firstPage(b);
  const cdp = await p.createCDPSession();
  const media = (features) => cdp.send("Emulation.setEmulatedMedia", { features });
  // isLandscape: screen.orientation follows (the landscape hook's guard reads it)
  const phone = async (w = 390, h = 844) => { await p.setViewport({ width: w, height: h, deviceScaleFactor: 2, isMobile: true, hasTouch: true, isLandscape: w > h }); await media([{ name: "hover", value: "none" }, { name: "pointer", value: "coarse" }]); };
  const record = () => p.evaluate((k) => { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch { return "unreadable"; } }, KEY);
  const reset = () => p.evaluate((k) => localStorage.removeItem(k), KEY);
  const load = async (hash) => { await p.goto(BASE + hash, { waitUntil: "networkidle2" }); await p.reload({ waitUntil: "networkidle2" }); await sleep(3000); };
  const go = async (hash) => { await p.evaluate((h) => { location.hash = h; }, hash); await sleep(1500); };
  const tips = () => p.evaluate(() => ({
    list: document.querySelector(".list-landscape-tip")?.textContent.trim() || null,
    listIcon: !!document.querySelector(".list-landscape-tip .tip-rotate"),
    calm: !!document.querySelector(".home.calm") || document.querySelector("[data-op-calm-home]")?.getAttribute("data-op-calm-home") === "op-calm-home:on",
    home: (document.querySelector(".home-list-card .home-list-tip") || document.querySelector(".home.calm .calm-list .calm-tip"))?.textContent.trim() || null,
    homeSub: (document.querySelector(".home-list-card .deck-body .deck-status") || document.querySelector(".home.calm .calm-list > .calm-sub"))?.textContent.trim() || null,
    // the card's action line: the button, then the tip beside it (two elements; the layout's gap spaces them)
    homeLine: (() => { const a = document.querySelector(".home-list-card .deck-actions"); return a ? [...a.children].map((e) => e.textContent.replace(/\s+/g, " ").trim()).join(" ") : null; })(),
    emptyList: !!document.querySelector(".list-guide"), emptyHome: (document.querySelector(".home-list-card .deck-title") || document.querySelector(".home.calm .calm-list .calm-title"))?.textContent.trim() === "Let's build our list.",
    screen: Math.min(screen.width, screen.height), coarse: matchMedia("(pointer: coarse)").matches,
  }));
  // Shopped in the last 7 days, an empty list says "All set." (Home, and the List since SPEC_trip_total), with no guide and no tip.
  const agePast = async () => {
    if (await p.evaluate(() => document.querySelector("[data-op-calm-home]")?.getAttribute("data-op-calm-home") === "op-calm-home:on")) {
      const { rest } = require("./rest.js").restFor(p);
      const HOUSE = process.env.OP_HOUSE || "Cody Test House";
      const hh = (await rest("GET", `households?select=id&name=eq.${encodeURIComponent(HOUSE)}&deleted_at=is.null`))[0];
      const week = new Date(Date.now() - 7 * 24 * 3600e3).toISOString(), aged = new Date(Date.now() - 8 * 24 * 3600e3).toISOString();
      if (hh) await rest("PATCH", `provision_cycles?household_id=eq.${hh.id}&closed_at=gt.${week}&deleted_at=is.null`, { closed_at: aged }).catch((e) => log(`NOTE  aging the house's recent trips: ${e.message}`));
    }
  };
  try {
   if (!lib.DESKTOP) {
    await phone();
    await load("#/shop");
    await agePast();
    await reset(); await load("#/shop");
    let t = await tips();
    check("the test house's list is empty (the guide shows)", t.emptyList, JSON.stringify(t));
    check("phone, empty List: \"Tip: turn your phone sideways to add your staples.\" with the rotating-phone icon", t.list === "Tip: turn your phone sideways to add your staples." && t.listIcon, JSON.stringify(t));
    check("… one show counted", (await record())?.shows === 1, JSON.stringify(await record()));
    await go("#/home"); t = await tips();
    if (t.calm) {
      check("calm Home's empty list: the tip \"or turn your phone sideways for your staples\" under the buttons", t.emptyHome && t.home === "or turn your phone sideways for your staples", JSON.stringify(t));
      check("… and the line stays (calm D2): \"Everyone in the house can add to it.\"", t.homeSub === "Everyone in the house can add to it.", JSON.stringify(t.homeSub));
    } else {
      check("Home's empty list card: \"+ Add items · or turn your phone sideways for your staples\"", t.emptyHome && t.homeLine === "+ Add items · or turn your phone sideways for your staples", JSON.stringify(t));
      check("… and the tip takes the subtitle's place (no \"Everyone in the house can add to it.\")", !t.homeSub, JSON.stringify(t.homeSub));
    }
    check("… the same record: two shows", (await record())?.shows === 2, JSON.stringify(await record()));
    await go("#/shop"); t = await tips();
    check("the List again: the third show", !!t.list && (await record())?.shows === 3, JSON.stringify(await record()));
    await go("#/home"); t = await tips();
    const homeAfter = t.home, subAfter = t.homeSub;
    await go("#/shop"); t = await tips();
    check("after 3 shows: neither Home nor the List shows it", !homeAfter && !t.list && (await record())?.shows === 3, JSON.stringify({ home: homeAfter, list: t.list, rec: await record() }));
    check("… and Home's card has its subtitle back: \"Everyone in the house can add to it.\"", subAfter === "Everyone in the house can add to it.", JSON.stringify(subAfter));

    // the first landscape use ends it
    await reset(); await load("#/shop");
    t = await tips();
    const before = !!t.list;
    await phone(844, 390); await sleep(1500);
    const lsShown = await p.evaluate(() => { const r = document.querySelector(".ls-root"); return !!r && getComputedStyle(r).display !== "none"; });
    await phone(); await sleep(1200);
    t = await tips();
    check("turned sideways (the landscape view shows): the record says used, the tip is gone at once", before && lsShown && (await record())?.used === true && !t.list, JSON.stringify({ before, lsShown, rec: await record(), list: t.list }));
    await load("#/home"); t = await tips();
    check("… and after a reload, on Home too", !t.home && !t.list, JSON.stringify(t));

    // fewer than 8 staples never (this tab's staples read faked empty; writes aborted)
    // Leave the page first: a hash-only goto keeps the running app (38 real staples), which shows and counts the tip
    // before the reload (2026-11-30, once the desktop step no longer sat between these two steps).
    await p.goto("about:blank"); await phone();
    await p.setRequestInterception(true);
    const onStaples = (r) => { if (!/\/rest\/v1\/household_staples\?/.test(r.url()) || r.method() === "OPTIONS") return r.continue(); if (r.method() !== "GET") return r.abort(); r.respond({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }); };
    p.on("request", onStaples);
    await load("#/shop"); await reset(); await load("#/shop"); t = await tips();
    check("a phone with no staples (read faked empty): no tip", t.emptyList && !t.list && !(await record()), JSON.stringify({ list: t.list, rec: await record() }));
    p.off("request", onStaples); await p.setRequestInterception(false);
    log("the desktop step is the desktop view (OP_VIEW=desktop, in the desktop Chrome)");
   } else {
    // a desktop never — the media first: this Chrome must really be a desktop (hover + a fine pointer)
    await lib.applyView(p);   // throws (→ FAIL) in a Chrome without hover / a fine pointer
    await load("#/shop"); await agePast();
    const m = await p.evaluate(() => ({ hover: matchMedia("(hover: hover)").matches, fine: matchMedia("(pointer: fine)").matches, coarse: matchMedia("(pointer: coarse)").matches, w: innerWidth }));
    check("desktop media: hover + a fine pointer, no coarse pointer, 1280 wide (else this step proves nothing)", m.hover && m.fine && !m.coarse && m.w === 1280, JSON.stringify(m));
    await reset(); await load("#/shop");
    let t = await tips();
    check("the test house's list is empty (the guide shows)", t.emptyList, JSON.stringify(t));
    const d1 = t.list; await go("#/home"); t = await tips();
    check("a desktop (fine pointer): no tip on the List or Home, nothing counted", !d1 && !t.home && !(await record()), JSON.stringify({ list: d1, home: t.home, rec: await record() }));
   }
  } catch (e) {
    check("the walk ran to the end", false, e.message);
  } finally {
    await reset().catch(() => {});
    if (!lib.DESKTOP) { await media([]); await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); }
    await p.reload({ waitUntil: "networkidle2" }).catch(() => {});
  }
  log(`${checks - fails}/${checks} ${fails ? "FAIL" : "ALL PASS"}`);
  b.disconnect();
})().catch((e) => { console.error(e); process.exit(1); });
