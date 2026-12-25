// THE HEADER STAYS IN VIEW (prompt 6c07180, design chat 2026-12-07; Dan's iPhone: after a tab or a place switch the
// page kept the old scroll, so the header — the place's name — was off the top). Two views: OP_VIEW unset / phone =
// 390×844 touch (the page scrolls); OP_VIEW=desktop = 1280×800 in the desktop Chrome (the .phone-scroll column scrolls).
// "In view": the .header's top inside the scroll root's visible area (the viewport on a phone, the column on desktop).
// Steps, each scrolled down first (where the page has room, else it says "a short page"):
//   - a reload lands at the top (app open; history.scrollRestoration manual);
//   - each tab switch, List → Home → Plan → List, lands with the header in view (a reset house's Home and Plan fit the
//     screen, so those pass on any build: labelled "proves little"); with one add off, List ↔ Browse, both long — the
//     tab switches that fail on the old build (checked on da5c329's bundle, 2026-12-08);
//   - an events build (data-op-events on): home → event → home → event → home through Places, ~30 rows on both Lists
//     (long → long), the header in view and naming the place;
//   - NOT reset: the List scrolled down stays scrolled after a check-off (and a 3 s poll), after + Add opened and Done,
//     after Places opened and closed, and after a short trip to the background (a visibilitychange 10 s away);
//   - resume after a long time away (5 min, simulated by Date.now) lands at the top;
//   - the "where am I" bar (data-op-where-bar on): absent at the top; scrolled down it shows with the header's name
//     ("· at <host>" on a household event), no shadow, 32 px, inside the column on desktop; an anchor on each side, the
//     name centred between them, and a long name cut short with both anchors kept (Dan 2026-12-23); a tap brings the
//     header back and the bar goes. Toggle off: the bar never shows.
// Writes (the walk house, normal app use): ~30 items on its list (the reset clears them), one check-off, and on an
// events build one household event "Header walk" (deleted at the end). A local build (node -r ./local/use-local.js …)
// or the dev URL with `remote`.
const lib = require("../lib.js");
const { sleep, log, connect, firstPage } = lib;
const REMOTE = process.argv[2] === "remote";
const BASE = REMOTE ? (process.env.OP_BASE_URL || lib.DEV_URL) : require("./use-local.js").LOCAL_URL;
const DESK = process.env.OP_VIEW === "desktop";
let checks = 0, fails = 0;
const check = (name, ok, detail = "") => { checks++; if (!ok) fails++; log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`); };

(async () => {
  const b = await connect(); const p = await firstPage(b);
  const cdp = await p.createCDPSession();
  if (DESK) {
    await p.setViewport({ width: 1280, height: 800, deviceScaleFactor: 1, isMobile: false, hasTouch: false });
    await cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "hover", value: "hover" }, { name: "pointer", value: "fine" }] });
    // A blank tab (the reset leaves one) takes the desktop Chrome's pointer / hover only once it navigates (lib.applyView).
    if (/^about:blank/.test(p.url())) await p.goto("data:text/html,<title>desktop</title>").catch(() => {});
  } else {
    await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "hover", value: "none" }, { name: "pointer", value: "coarse" }] });
  }
  const { restFor } = require("./rest.js"); const { rpc } = restFor(p);
  // where the header is, against the scroll root actually scrolling (the column on desktop, else the viewport)
  const where = () => p.evaluate(() => {
    const h = document.querySelector(".header"); const root = document.querySelector(".phone-scroll");
    const colScrolls = !!root && /(auto|scroll)/.test(getComputedStyle(root).overflowY) && root.scrollHeight > root.clientHeight + 2;
    const rr = root ? root.getBoundingClientRect() : null;
    const top0 = colScrolls ? rr.top : 0, bottom0 = colScrolls ? rr.bottom : window.innerHeight;
    const r = h ? h.getBoundingClientRect() : null;
    const name = h ? (h.querySelector('button[aria-label="Manage place"]')?.innerText || h.innerText || "").replace(/\s+/g, " ").trim().slice(0, 60) : "";
    const room = colScrolls ? root.scrollHeight - root.clientHeight : document.scrollingElement.scrollHeight - window.innerHeight;
    return { room: Math.round(room), has: !!h, top: r ? Math.round(r.top) : null, bottom: r ? Math.round(r.bottom) : null, top0: Math.round(top0), bottom0: Math.round(bottom0),
      y: Math.round(window.scrollY), st: root ? Math.round(root.scrollTop) : 0, col: colScrolls, name, hash: location.hash };
  });
  const inView = (w) => w.has && w.top >= w.top0 - 2 && w.top < w.bottom0 && w.bottom > w.top0;
  const away = (w) => w.has && w.bottom <= w.top0;
  const pos = (w) => w.y + w.st;
  const scrollTo = async (y) => { await p.evaluate((y) => { window.scrollTo(0, y); const r = document.querySelector(".phone-scroll"); if (r) r.scrollTop = y; }, y); await sleep(450); return where(); };
  const scrollDown = () => scrollTo(100000);
  const fmt = (w) => `top ${w.top} (root ${w.top0}…${w.bottom0}) · scroll ${pos(w)} of ${w.room}${w.col ? " (column)" : ""} · ${w.hash} · "${w.name}"`;
  const go = async (hash = "#/shop") => {
    await p.goto(`${BASE}?sp=${Date.now()}${hash}`, { waitUntil: "networkidle2" });
    await p.waitForFunction(() => !document.querySelector("[class*=splash]"), { timeout: 30000 });
    await p.waitForFunction(() => document.querySelector(".list-header .hdr-action, .list-guide-row.teal, .list-set-add, .helm-door"), { timeout: 30000 }).catch(() => {});
    await sleep(900);
  };
  const openPicker = async () => {
    const t0 = Date.now();
    while (Date.now() - t0 < 30000) {
      const clicked = await p.evaluate(() => { const o = document.querySelector(".list-header .hdr-action:not(:disabled)") || document.querySelector(".list-guide-row.teal, .list-set-add"); if (o) o.click(); return !!o; });
      if (clicked && await p.waitForSelector(".item-picker.open", { visible: true, timeout: 5000 }).then(() => true, () => false)) { await sleep(500); return; }
      if (!clicked) await sleep(500);
    }
    throw new Error("+ Add: the picker never opened in 30 s");
  };
  const addN = (n) => p.evaluate(async (n) => {
    const s = (ms) => new Promise((r) => setTimeout(r, ms));
    for (const r of [...document.querySelectorAll(".item-picker .pick-group .pick-row:not(.on)")].slice(0, n)) { (r.querySelector(".pick-hit") || r).click(); await s(250); }
  }, n);
  const done = async () => { await p.evaluate(() => document.querySelector(".item-picker .item-search-done")?.click()); await sleep(900); };
  const tab = async (label) => {
    const ok = await p.evaluate((label) => { const x = [...document.querySelectorAll(".helm-door")].find((e) => e.querySelector(".helm-label")?.textContent.trim() === label); x?.click(); return !!x; }, label);
    await sleep(900); return ok;
  };
  const clickButton = (re, within = "body") => p.evaluate((src, within) => {
    const root = document.querySelector(within) || document.body;
    const x = [...root.querySelectorAll("button, [role=radio]")].find((e) => e.offsetParent && new RegExp(src, "i").test(e.innerText.replace(/\s+/g, " ").trim()));
    if (x) x.click(); return !!x;
  }, re.source, within);
  const openPlaces = async () => { await p.evaluate(() => document.querySelector('button[aria-label="Manage place"]')?.click()); await sleep(1200); };
  const closeAll = async () => {
    for (let i = 0; i < 4; i++) {
      const open = () => p.evaluate(() => [...document.querySelectorAll('[role=dialog]:not(.ask-search), .modal-overlay')].filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== "hidden").length
        || /YOUR PLACES|^Edit (place|event)$/im.test(document.body.innerText));
      if (!(await open())) return;
      await p.evaluate(() => {
        const vis = (e) => e.getClientRects().length && getComputedStyle(e).visibility !== "hidden";
        const last = (sel) => [...document.querySelectorAll(sel)].filter(vis).pop();
        (last(".sheet-close") || last('button[aria-label="Close"]') || last(".modal-cancel"))?.click();
      }).catch(() => {});
      await sleep(600);
    }
  };
  const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  // a switch step: scroll down where there's room, do it, the header must be in view
  // A switch to a page that fits the screen passes on any build (the browser clamps its scroll to 0): needRoom makes
  // both pages' room a precondition (the steps that catch the old behaviour); without it the label says what it proved.
  const lands = async (name, act, needRoom = false) => {
    const before = await scrollDown();
    const ok = await act();
    if (ok === false) { check(`${name}: its control was found`, false); return null; }
    await sleep(600);
    const w = await where();
    const real = away(before) && w.room > 300;
    if (needRoom && !real) { check(`${name}: both pages scroll (precondition: else the step proves nothing)`, false, `before ${fmt(before)} → after ${fmt(w)}`); return w; }
    check(`${name}: the header in view${real ? " (both pages scroll)" : " (a page fits the screen: proves little)"}`, inView(w), `before ${fmt(before)} → after ${fmt(w)}`);
    return w;
  };
  // a no-reset step: scroll the List to the middle, do it, the List must stay scrolled (within a row or two)
  const stays = async (name, act) => {
    const before = await scrollTo(900);
    if (!away(before)) { check(`${name}: the List has room to scroll (precondition)`, false, fmt(before)); return; }
    await act();
    const w = await where();
    check(`${name}: the List stays scrolled (the header still away, not moved back toward the top)`, away(w) && pos(w) >= pos(before) - 150, `before ${fmt(before)} → after ${fmt(w)} (Δ ${pos(w) - pos(before)} px)`);
  };
  const visibility = (awayMs) => p.evaluate((awayMs) => {
    let vs = "visible";
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => vs });
    vs = "hidden"; document.dispatchEvent(new Event("visibilitychange"));
    const real = Date.now; Date.now = () => real() + awayMs;
    vs = "visible"; document.dispatchEvent(new Event("visibilitychange"));
    Date.now = real; delete document.visibilityState;
  }, awayMs);
  const bar = () => p.evaluate(() => {
    const x = document.querySelector(".op-where-bar"); if (!x) return null;
    const r = x.getBoundingClientRect(); const root = document.querySelector(".phone-scroll"); const rr = root ? root.getBoundingClientRect() : null;
    return { name: x.getAttribute("data-name"), text: x.innerText.replace(/\s+/g, " ").trim(), h: Math.round(r.height), top: Math.round(r.top), left: Math.round(r.left), right: Math.round(r.right),
      colL: rr ? Math.round(rr.left) : 0, colR: rr ? Math.round(rr.right) : window.innerWidth, shadow: getComputedStyle(x).boxShadow,
      // the anchors (Dan 2026-12-23: one on each side, as the header): both inside the bar, one each side of the name and
      // its "· at <host>", the right one mirrored; the name + host centred between them; cut = the name ends in "…"
      ...(() => {
        const el = [...x.querySelectorAll(".op-where-anchor")], a = el.map((e) => e.getBoundingClientRect());
        const n = x.querySelector(".op-where-name"), hs = x.querySelector(".op-where-host"), nr = n.getBoundingClientRect(), hr = hs ? hs.getBoundingClientRect() : nr;
        const tf = el.map((e) => getComputedStyle(e).transform), mid = (nr.left + hr.right) / 2;
        return { anchors: a.length, anchorsInside: a.length > 0 && a.every((q) => q.width > 0 && q.left >= r.left - 0.5 && q.right <= r.right + 0.5),
          sides: a.length === 2 && a[0].right <= nr.left + 0.5 && a[1].left >= hr.right - 0.5,
          mirrored: tf.length === 2 && tf[0] === "none" && /^matrix\(-1/.test(tf[1]),
          offCentre: Math.round(Math.abs(mid - (a.length === 2 ? (a[0].left + a[1].right) / 2 : (r.left + r.right) / 2)) * 10) / 10,
          barOffCentre: Math.round(Math.abs(mid - (r.left + r.right) / 2) * 10) / 10, cut: n.scrollWidth > n.clientWidth + 1 };
      })() };
  });
  let eventId = null;
  try {
    if (DESK) {
      const m = await p.evaluate(() => ({ hover: matchMedia("(hover: hover)").matches, fine: matchMedia("(pointer: fine)").matches, w: innerWidth }));
      check("desktop media: hover + a fine pointer, 1280 wide (else the desktop view proves nothing)", m.hover && m.fine && m.w === 1280, JSON.stringify(m));
    }
    await go();
    await openPicker(); await addN(30); await sleep(1500); await done();
    await go();
    const whereOn = (await p.evaluate(() => document.querySelector(".app-root")?.getAttribute("data-op-where-bar"))) === "op-where-bar:on";
    const events = (await p.evaluate(() => document.querySelector(".app-root")?.getAttribute("data-op-events"))) === "op-events:on";
    log(`NOTE  ${DESK ? "desktop" : "phone"} view · where-am-I bar ${whereOn ? "on" : "off"} · events ${events ? "on" : "off"}`);
    // ── app open ──
    const pre = await scrollDown();
    check("the List with ~30 items has room to scroll (precondition)", away(pre), fmt(pre));
    await p.reload({ waitUntil: "networkidle2" }); await p.waitForFunction(() => !document.querySelector("[class*=splash]"), { timeout: 30000 }); await sleep(1200);
    { const w = await where(); check("a reload (app open) lands with the header in view", inView(w), fmt(w)); }
    // ── tab switches ──
    await lands("List → Home", () => tab("Home"));
    await lands("Home → Plan", () => tab("Plan"));
    // Browse is a door with one add off; with one add on it isn't on the helm (the List's feeder is the way in)
    await lands("Plan → List", () => tab("List"));
    // List ↔ Browse: two long pages (the catalogue; the List's ~30 rows) — the tab switches that catch the old
    // behaviour in a reset house (its Home and Plan fit the screen). Browse is a door with one add off; with one add on
    // it has none and #/browse lands on the List (routeView), so these run on the flag-off build.
    const browseDoor = await p.evaluate(() => [...document.querySelectorAll(".helm-door .helm-label")].some((e) => e.textContent.trim() === "Browse"));
    if (browseDoor) {
      await lands("List → Browse (both pages scroll)", () => tab("Browse"), true);
      await lands("Browse → List (both pages scroll)", () => tab("List"), true);
    } else log("NOTE  one add: no Browse door (#/browse lands on the List) — List ↔ Browse runs on the flag-off build; here the long → long switches are the events build's place switches");
    // ── not reset: check-off, the picker, a sheet, a short trip away ──
    await stays("a check-off (and a 3 s poll)", async () => {
      const t = await p.evaluate(() => {
        const vis = [...document.querySelectorAll('button.shop-check[role="checkbox"][aria-checked="false"]')].find((x) => { const r = x.getBoundingClientRect(); return r.top > 150 && r.bottom < innerHeight - 150; });
        if (vis) vis.click(); return !!vis;
      });
      if (!t) log("NOTE  no unchecked row in view to check");
      await sleep(3000);
    });
    await stays("+ Add opened and Done (nothing added)", async () => { await openPicker(); await done(); });
    await stays("Places opened and closed", async () => { await openPlaces(); await closeAll(); await sleep(500); });
    await stays("back from 10 s in the background", async () => { await visibility(10000); await sleep(500); });
    await lands("back from 6 minutes in the background", async () => { await scrollTo(900); await visibility(6 * 60 * 1000); await sleep(500); });
    // ── the where-am-I bar ──
    const barSteps = async (label, expectHost) => {
      await scrollTo(0);
      const atTop = await bar();
      const down = await scrollDown(); await sleep(300);
      const bb = await bar(); const hn = (await where()).name;
      if (!whereOn) { check(`${label}: the where-am-I bar never shows (toggle off)`, !atTop && !bb, JSON.stringify(bb)); return; }
      check(`${label}: at the top, no where-am-I bar`, !atTop, JSON.stringify(atTop));
      if (!away(down)) { check(`${label}: room to scroll the header away (precondition)`, false, fmt(down)); return; }
      // case-blind: CSS upper-cases the header and the bar's name (innerText follows text-transform)
      const lc = (s) => String(s || "").toLowerCase();
      const nameOk = !!bb && !!bb.name && lc(hn).includes(lc(bb.name)) && lc(bb.text).includes(lc(bb.name)) && (!expectHost || lc(bb.text).includes(lc(`at ${expectHost}`)));
      const fit = !!bb && bb.h >= 32 && bb.h <= 34 + (DESK ? 0 : 60) && bb.shadow === "none" && bb.left >= bb.colL - 1 && bb.right <= bb.colR + 1;
      check(`${label}: scrolled down, the bar shows the place${expectHost ? ` and "at ${expectHost}"` : ""}, 32 px, no shadow, inside the ${DESK ? "column" : "screen"}`, nameOk && fit, `${JSON.stringify(bb)} · header "${hn}"`);
      if (!bb) return;
      check(`${label}: an anchor on each side of the name, the right one mirrored, both inside the bar, the name centred between them (Dan 2026-12-23)`,
        bb.anchors === 2 && bb.anchorsInside && bb.sides && bb.mirrored && bb.offCentre <= 1 && bb.barOffCentre <= 1 && !bb.cut, JSON.stringify(bb));
      // a long name (put in the page for this check, then put back): the name ends in "…", both anchors (and the host) stay
      const longName = await p.evaluate(() => { const n = document.querySelector(".op-where-bar .op-where-name"); const was = n.textContent; n.textContent = "The Extremely Long Holiday Gathering At The Lake House Up North"; return was; });
      await sleep(150);
      const lb = await bar();
      await p.evaluate((was) => { const n = document.querySelector(".op-where-bar .op-where-name"); if (n) n.textContent = was; }, longName);
      check(`${label}: a long name is cut short ("…") and both anchors${expectHost ? ` and "at ${expectHost}"` : ""} stay, inside the bar, still centred`,
        !!lb && lb.cut && lb.anchors === 2 && lb.anchorsInside && lb.sides && lb.offCentre <= 1 && lb.left >= lb.colL - 1 && lb.right <= lb.colR + 1
        && (!expectHost || lc(lb.text).includes(lc(`at ${expectHost}`))), JSON.stringify(lb));
      await p.evaluate(() => document.querySelector(".op-where-bar")?.click()); await sleep(1400);
      const w = await where();
      check(`${label}: a tap on the bar brings the header back, the bar goes`, inView(w) && !(await bar()), fmt(w));
    };
    await barSteps("home's List", null);
    // ── place switches: home → event → home (an events build) ──
    if (!events) log("NOTE  not an events build (data-op-events off): the home → event → home switches run on the events build");
    else {
      const hh = await rpc("get_my_households", {});
      const home = hh.find((x) => !x.kind || x.kind === "home") || hh[0];
      const plus = (d) => new Date(Date.now() + d * 86400000).toISOString().slice(0, 10);
      eventId = await rpc("create_event", { p_name: "Header walk", p_starts_on: plus(2), p_ends_on: plus(3), p_host_household_id: home.household_id });
      log(`NOTE  home ${home.name} · event ${String(eventId).slice(0, 8)}`);
      await go();
      const toEvent = async () => { await openPlaces(); const ok = await clickButton(/^Header walk/, ".op-events-places"); await sleep(2500); return ok; };
      const toHome = async () => { await openPlaces(); const ok = await clickButton(new RegExp(`^${esc(home.name)}`)); await sleep(2500); return ok; };
      const e1 = await lands("home → the event (Places; its List still empty)", toEvent);
      if (e1) check("the header names the event", /Header walk/i.test(e1.name), `"${e1.name}"`);
      // ~30 rows on the event's List too (normal use), so both Lists scroll: the switches below are long → long
      await openPicker(); await addN(30); await sleep(1200); await done();
      if (whereOn) await barSteps("the event's List", home.name);
      const h1 = await lands("the event → home (Places; both Lists scroll)", toHome, true);
      if (h1) check("the header names home again", h1.name.toLowerCase().includes(home.name.toLowerCase()), `"${h1.name}" vs ${home.name}`);
      const e2 = await lands("home → the event again (Places; both Lists scroll)", toEvent, true);
      if (e2) check("the header names the event again", /Header walk/i.test(e2.name), `"${e2.name}"`);
      await lands("and back home (Places; both Lists scroll)", toHome, true);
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
