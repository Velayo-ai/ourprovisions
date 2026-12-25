// THE LIST STILL SCROLLS (ed35698, Dan's iPhone 2026-12-07, the home-screen app on dev: after adding with + Add, and
// after switching places / events, the List stopped scrolling until the app was reopened). The cause: page locks that
// closed out of order — the + Add picker's, then the new member welcome's over it (the first adds make a new place's
// list non-empty), the picker closed first, the welcome closed on the switch and put back the picker's "hidden".
// The welcome is retired since (2026-12-07): every step also checks it never shows.
// Phone view (390×844, touch). After each step: a real touch drag on the List (CDP synthesizeScrollGesture; where that
// Chrome can't synthesize touch scroll, the Windows nightly, the mouse wheel, and the detail says which) moves it
// (window.scrollY or the column's scrollTop), the page lock count (<html data-op-scroll-locks>, absent = 0) is 0, body
// and the column carry no inline overflow, no sheet carries data-op-kb-lift, --op-vv-h is gone, no welcome card. A
// short list (no scroll room) checks the locks alone, and says so.
// Steps: the picker (no keyboard; search focused + the emulated keyboard; keyboard down first; type + return), the
// sheets from the List (Places, + Create new place with its field focused, Edit place focused, Account with the name
// field focused, View & filter — Browse's Filters on a flag-off build), and on an events build (data-op-events) the home ↔ event switches: to an event,
// + Add there (its first items: where the welcome used to come up), back home; + Add then Places then Done; + Add during an event's load.
// Every check logs the timed body / column style changes since the last step (a diagnosis trail) on a FAIL.
// Writes (the walk house, normal app use): ~35 items on its list (the reset clears them), one household event
// "List scroll walk" (deleted at the end). A local build (node -r ./local/use-local.js …) or the dev URL with `remote`.
const lib = require("../lib.js");
const { sleep, log, connect, firstPage } = lib;
const REMOTE = process.argv[2] === "remote";
const GESTURE = process.env.OP_LS_GESTURE || "touch";   // "wheel": skip the touch drag (a check of the fallback)
const BASE = REMOTE ? (process.env.OP_BASE_URL || lib.DEV_URL) : require("./use-local.js").LOCAL_URL;
let checks = 0, fails = 0;
const check = (name, ok, detail = "") => { checks++; if (!ok) fails++; log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`); };

(async () => {
  const b = await connect(); const p = await firstPage(b);
  await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const cdp = await p.createCDPSession();
  await cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "hover", value: "none" }, { name: "pointer", value: "coarse" }] });
  await p.evaluateOnNewDocument(() => {
    const real = window.visualViewport; if (!real) return;
    const et = new EventTarget(); let kb = 0;
    const fake = {
      get height() { return real.height - kb; }, get width() { return real.width; }, get offsetTop() { return real.offsetTop; },
      get offsetLeft() { return real.offsetLeft; }, get pageTop() { return real.pageTop; }, get pageLeft() { return real.pageLeft; }, get scale() { return real.scale; },
      addEventListener: (...a) => { et.addEventListener(...a); real.addEventListener(...a); },
      removeEventListener: (...a) => { et.removeEventListener(...a); real.removeEventListener(...a); },
      dispatchEvent: (e) => et.dispatchEvent(e),
    };
    Object.defineProperty(window, "visualViewport", { configurable: true, get: () => fake });
    window.__opKb = (px) => { kb = px; et.dispatchEvent(new Event("resize")); };
  });
  // every change to body's / the column's style attribute, timed, with what's open (a diagnosis log)
  const cdpLog = await p.createCDPSession(); await cdpLog.send("Page.enable");
  await cdpLog.send("Page.addScriptToEvaluateOnNewDocument", { source: `
    window.__ovLog = []; const t0 = performance.now();
    const open = () => [document.querySelector("[class*=splash]") && "splash", document.querySelector(".item-picker.open") && "picker", document.querySelector(".list-welcome") && "welcome",
      document.querySelector("[role=dialog]:not(.ask-search)") && ("dialog:" + (document.querySelector("[role=dialog]:not(.ask-search)").getAttribute("aria-label") || "?"))].filter(Boolean).join(",");
    const go = () => {
      const watch = (el, nm) => new MutationObserver(() => window.__ovLog.push(Math.round(performance.now() - t0) + "ms " + nm + "=" + JSON.stringify(el.style.overflow) + " [" + open() + "]")).observe(el, { attributes: true, attributeFilter: ["style"] });
      watch(document.body, "body");
      const t = setInterval(() => { const r = document.querySelector(".phone-scroll"); if (r) { clearInterval(t); watch(r, "root"); } }, 50);
    };
    if (document.body) go(); else document.addEventListener("DOMContentLoaded", go);` });
  const ovLog = async (tag) => { const l = await p.evaluate(() => window.__ovLog.splice(0)); for (const x of l) log(`OV ${tag}: ${x}`); };
  const { restFor } = require("./rest.js"); const { rpc } = restFor(p);
  const state = () => p.evaluate(() => {
    const root = document.querySelector(".phone-scroll");
    return { body: document.body.style.overflow || "", root: root ? root.style.overflow || "" : "-", vvh: document.documentElement.style.getPropertyValue("--op-vv-h") || "",
      lift: document.querySelectorAll("[data-op-kb-lift]").length, locks: Number(document.documentElement.getAttribute("data-op-scroll-locks") || 0),
      y: Math.round(window.scrollY), rootTop: root ? Math.round(root.scrollTop) : 0, docH: document.scrollingElement.scrollHeight };
  });
  const drag = async () => {
    const before = await state();
    await p.evaluate(() => window.scrollTo(0, 0)); await sleep(200);
    const s0 = await state();
    const delta = (a, b2) => b2.y - a.y + (b2.rootTop - a.rootTop);
    let moved = 0, via = "touch";
    if (GESTURE !== "wheel") {
      await cdp.send("Input.synthesizeScrollGesture", { x: 195, y: 600, yDistance: -300, speed: 800, gestureSourceType: "touch" });
      await sleep(600);
      moved = delta(s0, await state());
    }
    // A touch drag that moved nothing: try the mouse wheel before judging. The 12-07 nightly (Windows desktop, headless
    // Chrome) failed every step on the drag alone, while sheet-frame's lock checks passed there: that Chrome's synthetic
    // touch scroll doesn't move the page. A wheel is stopped by the same inline overflow lock, and the lock checks stand.
    if (moved <= 20) {
      const w0 = await state();
      await p.mouse.move(195, 600); await p.mouse.wheel({ deltaY: 300 }); await sleep(600);
      const m = delta(w0, await state());
      if (m > 20 || GESTURE === "wheel") { moved = m; via = "wheel"; }
    }
    return { before, moved, via };
  };
  const step = async (name) => {
    const r = await drag();
    const s = r.before;
    const welcome = await p.evaluate(() => !!document.querySelector(".list-welcome"));
    const short = s.docH <= 844 + 20;
    // the new member welcome is retired (Dan's iPhone 2026-12-07): it never comes up, after first adds or anywhere
    const clean = !s.body && (s.root === "" || s.root === "-") && !s.vvh && !s.lift && s.locks === 0 && !welcome;
    if (!(clean && (short || r.moved > 20))) await ovLog(name.slice(0, 40)); else await p.evaluate(() => window.__ovLog && window.__ovLog.splice(0));
    check(`${name}: ${short ? "(a short list) nothing locked" : "the List scrolls, nothing locked"}, no welcome card`, clean && (short || r.moved > 20), `moved ${r.moved}px (${r.via}) · welcome ${welcome} · ${JSON.stringify(s)}`);
  };
  const go = async (hash = "#/shop") => {
    await p.goto(`${BASE}?sp=${Date.now()}${hash}`, { waitUntil: "networkidle2" });
    await p.waitForFunction(() => !document.querySelector("[class*=splash]"), { timeout: 30000 });
    // the List itself, not just the splash gone: on a slower machine (the Windows nightly, 4 workers) the header or the
    // empty guide can land well after the splash, and a click before it opened nothing (12-07 nightly: 0/10)
    await p.waitForFunction(() => document.querySelector(".list-header .hdr-action, .list-guide-row.teal, .list-set-add"), { timeout: 30000 }).catch(() => {});
    await sleep(800);
    // the new member welcome is retired (2026-12-07): if it ever shows, the walk fails here
    if (await p.$(".list-welcome")) throw new Error("the retired list welcome card showed (2026-12-07: it never should)");
  };
  // + Add: wait for its opener (the header's + Add, or the empty list's Add items), click, and click again if the
  // picker hasn't opened (a click that landed before the handler was live); on a miss, say what was on screen
  const openPicker = async () => {
    const t0 = Date.now();
    for (let i = 0; Date.now() - t0 < 30000; i++) {
      const clicked = await p.evaluate(() => {
        const o = document.querySelector(".list-header .hdr-action:not(:disabled)") || document.querySelector(".list-guide-row.teal, .list-set-add");
        if (o) o.click(); return !!o;
      });
      if (clicked && await p.waitForSelector(".item-picker.open", { visible: true, timeout: 5000 }).then(() => true, () => false)) { await sleep(500); return; }
      if (!clicked) await sleep(500);
    }
    const seen = await p.evaluate(() => ({ hash: location.hash, splash: !!document.querySelector("[class*=splash]"), header: !!document.querySelector(".list-header"),
      add: !!document.querySelector(".list-header .hdr-action"), guide: !!document.querySelector(".list-guide-row.teal, .list-set-add"), picker: !!document.querySelector(".item-picker"),
      dialogs: [...document.querySelectorAll("[role=dialog]")].map((d) => d.getAttribute("aria-label") || d.className).slice(0, 4), text: document.body.innerText.replace(/\s+/g, " ").slice(0, 200) }));
    throw new Error(`+ Add: the picker never opened in 30 s — on screen: ${JSON.stringify(seen)}`);
  };
  const addN = (n) => p.evaluate(async (n) => {
    const s = (ms) => new Promise((r) => setTimeout(r, ms));
    for (const r of [...document.querySelectorAll(".item-picker .pick-group .pick-row:not(.on)")].slice(0, n)) { (r.querySelector(".pick-hit") || r).click(); await s(300); }
  }, n);
  const done = async () => { await p.evaluate(() => document.querySelector(".item-picker .item-search-done")?.click()); await sleep(900); };
  const focusSearch = () => p.evaluate(() => { const i = document.querySelector(".item-picker input"); i?.focus(); return !!i; });
  const kb = (px) => p.evaluate((px) => window.__opKb(px), px);
  const clickButton = (re, within = "body") => p.evaluate((src, within) => {
    const root = document.querySelector(within) || document.body;
    const x = [...root.querySelectorAll("button, [role=radio]")].find((e) => e.offsetParent && new RegExp(src, "i").test(e.innerText.replace(/\s+/g, " ").trim()));
    if (x) x.click(); return !!x;
  }, re.source, within);
  const openPlaces = async () => { await p.evaluate(() => document.querySelector('button[aria-label="Manage place"]')?.click()); await sleep(1200); };
  const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const closeAll = async () => {
    for (let i = 0; i < 4; i++) {
      const open = () => p.evaluate(() => [...document.querySelectorAll('[role=dialog]:not(.ask-search), .modal-overlay')].filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== "hidden").length
        || /YOUR PLACES|^Edit (place|event)$/im.test(document.body.innerText));
      if (!(await open())) return;
      await p.keyboard.press("Escape").catch(() => {}); await sleep(450);
      if (!(await open())) return;
      await p.evaluate(() => {
        const vis = (e) => e.getClientRects().length && getComputedStyle(e).visibility !== "hidden";
        // the topmost layer's own Close first (the last in the document), then a Cancel; never a form's action button
        const last = (sel) => [...document.querySelectorAll(sel)].filter(vis).pop();
        const b = last(".sheet-close") || last('button[aria-label="Close"], button[aria-label^="Close"], .rv-close') || last(".modal-cancel")
          || [...document.querySelectorAll("button")].filter(vis).find((x) => /^(Cancel|Done|Close)$/.test(x.textContent.trim()));
        b?.click();
      }).catch(() => {});
      await sleep(600);
    }
  };
  // focus a field (a selector, or "after:<label text>"), raise the emulated keyboard
  const focusField = (sel) => p.evaluate((sel) => {
    const after = sel.startsWith("after:") ? [...document.querySelectorAll("div, label, span")].find((e) => e.offsetParent && e.textContent.trim() === sel.slice(6)) : null;
    const f = after ? after.nextElementSibling : document.querySelector(sel);
    if (!f) return false;
    f.focus(); window.__opKb(380); return document.activeElement === f;
  }, sel);
  const sheet = async (name, openIt, field) => {
    const opened = await openIt();
    if (!opened) { check(`${name}: opens`, false, "its opener wasn't found"); return; }
    await sleep(900);
    let focused = null;
    if (field) { focused = await focusField(field); await sleep(400); }
    await closeAll(); await kb(0); await sleep(500);
    await step(`${name} opened and closed${field ? (focused ? " with its field focused and the keyboard up" : " (its field wasn't found: closed unfocused)") : ""}`);
  };
  const clickSel = (sel) => p.evaluate((sel) => { const x = [...document.querySelectorAll(sel)].find((e) => e.offsetParent || e.getClientRects().length); if (x) x.click(); return !!x; }, sel);
  let eventId = null;
  try {
    await go();
    await openPicker(); await addN(30); await sleep(1500); await done();
    await go();
    await step("a fresh load with ~30 items, nothing opened");
    // ── the + Add picker ──
    await openPicker(); await addN(3); await sleep(800); await done();
    await step("+ Add: add 3 (no keyboard), Done");
    await openPicker(); await focusSearch(); await kb(380); await sleep(400); await addN(3); await done(); await kb(0); await sleep(600);
    await step("+ Add: search focused, keyboard up, add 3, Done with the keyboard up");
    await openPicker(); await focusSearch(); await kb(380); await sleep(400); await addN(2); await p.evaluate(() => document.activeElement?.blur()); await kb(0); await sleep(400); await done();
    await step("+ Add: keyboard up, add 2, keyboard down, Done");
    await openPicker(); await focusSearch(); await kb(380); await p.type(".item-picker input", "milk", { delay: 20 }); await sleep(500); await p.keyboard.press("Enter"); await sleep(600); await done(); await kb(0); await sleep(400);
    await step("+ Add: type + return, Done");
    // ── the sheets from the List, with and without a focused field ──
    await sheet("Places", () => clickSel('button[aria-label="Manage place"]'));
    await sheet("Places → + Create new place", async () => (await clickSel('button[aria-label="Manage place"]')) && (await sleep(900), await clickButton(/^\+ Create new place$/)), 'input[placeholder="e.g. Lake house"]');
    await sheet("Edit place", async () => (await clickSel('button[aria-label="Manage place"]')) && (await sleep(900), await clickSel('button[aria-labelledby^="hh-verb-edit"]')), "after:Place");
    await sheet("Account", async () => (await clickSel('button[aria-label="Open profile"]')) && (await sleep(900), await p.evaluate(() => {
      const d = document.querySelector('[role=dialog][aria-label="Account and preferences"]');
      const n = d && [...d.querySelectorAll("div")].find((e) => e.style.cursor === "pointer" && e.style.fontWeight === "600"); n?.click(); return !!d; })), '[role=dialog][aria-label="Account and preferences"] input');
    // View & filter: on the List with one add; a flag-off List has none, so there it's Browse's Filters sheet (as
    // sheet-frame opens it), reached by a hash change (no reload: whatever it leaves locked stays), then back to the List
    if (await p.$('button[aria-label="View and filter"], button[aria-label="View and organize"]')) {
      await sheet("View & filter", () => clickSel('button[aria-label="View and filter"], button[aria-label="View and organize"]'));
    } else {
      await p.evaluate(() => { window.location.hash = "#/browse"; }); await sleep(1500);
      const opened = await clickSel('button[aria-label="Filters"]');
      if (!opened) check("Browse's Filters (flag off): opens", false, "no Filters button on Browse");
      else {
        await sleep(900); await closeAll(); await sleep(500);
        await p.evaluate(() => { window.location.hash = "#/shop"; }); await sleep(1500);
        await step("Browse's Filters (flag off: the List has no View & filter) opened and closed, back to the List");
      }
    }
    // ── home ↔ event switches (an events build) ──
    const events = (await p.evaluate(() => document.querySelector(".app-root")?.getAttribute("data-op-events"))) === "op-events:on";
    if (!events) log("NOTE  not an events build (data-op-events off): the home ↔ event switches run on the events build");
    else {
      const hh = await rpc("get_my_households", {});
      const home = hh.find((x) => !x.kind || x.kind === "home") || hh[0];
      const plus = (d) => new Date(Date.now() + d * 86400000).toISOString().slice(0, 10);
      eventId = await rpc("create_event", { p_name: "List scroll walk", p_starts_on: plus(2), p_ends_on: plus(3), p_host_household_id: home.household_id });
      log(`NOTE  home ${home.name} · event ${String(eventId).slice(0, 8)}`);
      const toEvent = async () => { await openPlaces(); return clickButton(/^List scroll walk/, ".op-events-places"); };
      const toHome = async () => { await openPlaces(); return clickButton(new RegExp(`^${esc(home.name)}`)); };
      await go();
      await step("reload with the event in Places");
      check("switch: the event row in Places", await toEvent()); await sleep(2500);
      await step("switched to the event");
      await openPicker(); await focusSearch(); await kb(380); await sleep(300); await addN(2); await done(); await kb(0); await sleep(500);
      await step("the event: + Add, add 2 (its first items), Done — the welcome used to come up here");
      check("switch: the home row in Places", await toHome()); await sleep(2500);
      await step("switched back home");
      await openPicker(); await focusSearch(); await kb(380); await sleep(300);
      await openPlaces().catch(() => {}); await sleep(300); await p.keyboard.press("Escape"); await sleep(500); await done(); await kb(0); await sleep(500);
      await step("+ Add with the keyboard up, then Places, then Done");
      await toEvent(); await sleep(400); await openPicker().catch(() => {}); await sleep(2000); await done();
      await toHome(); await sleep(2500);
      await step("to the event, + Add during its load, Done, back home");
    }
  } catch (e) {
    check("the walk ran to its end", false, e.message.split("\n")[0]);
  } finally {
    if (eventId) await rpc("delete_household", { p_household_id: eventId }).catch((e) => log(`NOTE  delete: ${e.message}`));
    await p.goto("about:blank").catch(() => {});
    b.disconnect();
    log(`${checks - fails}/${checks} ${fails ? "FAIL" : "ALL PASS"}`);
  }
})();
