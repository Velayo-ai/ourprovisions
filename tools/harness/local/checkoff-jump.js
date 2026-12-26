// CHECK-OFF JUMP (prompt f4aa7ff, Dan's iPhone 2026-12-09, on dev c18d683 and prod da5c329): scroll the List partway
// down, check a row off, and the whole list jumps a long way; sometimes the checked row vanishes at once instead of
// holding struck through under the Undo toast. This walk measures it in WebKit (Playwright, an iPhone profile: a phone
// upright, so the window is the scroll root) — the Safari pass — and, for comparison, in Chrome with the same profile.
//
//   node -r ./local/use-local.js local/checkoff-jump.js [webkit|chrome]      (or `remote` for the dev URL / OP_BASE_URL)
//   env: OP_USER / OP_HOUSE (the walk house, a fresh reset), OP_CJ_TRIALS (per mode, default 10), OP_CJ_MODES
//        ("poll,nopoll"), OP_CJ_MEASURE=1 (measure only: print every trial, no pass/fail judgement beyond the walk ran)
// A trial: a fresh List, scrolled to the middle; the unchecked row nearest 45% down the screen is tapped on its circle
// (a real touch); every 50 ms for 5 s: window.scrollY, the page height, the row's top and class, the row count, and
// the tray; the poll's responses are timestamped. Modes: "poll" = the 2 s poll as it comes (it lands during the 3 s
// hold); "nopoll" = the list reads are held back until the window ends (no poll lands); "undo" = the toast's Undo
// tapped 1 s in (the row stays, unchecked, in place). The walk's first trial is the trip's first check-off, run with no
// scroll anchoring (the "Where are you shopping?" card comes in above the List).
// Views: phone = WebKit, iPhone 15 (393×659, touch); desktop (OP_VIEW=desktop) = Chrome 1280×800, a mouse, the column.
// THE CAUSE (measured 2026-12-09, da5c329 and c18d683, WebKit and Chrome alike): one add's "the toast never covers the
// In cart tray" nudge scrolled to a tray head that was off screen below — every check-off once the tray existed jumped
// the List ~1100–1360 px, carrying the checked row off the top mid-hold ("it vanished"). Without scroll anchoring, the
// trip's first check-off also pushed the List down by the store card (160 px). Polls, the lock and landTop: not involved.
// Checks (per trial), on screen — what the eye sees, not the page offset (a correct fix may scroll to keep things
// still): the checked row doesn't move through its hold; the row just above it doesn't move for the whole 5 s (only the
// rows below close the gap); the row holds, struck through, for its full hold (≥ 2.8 s) before it leaves the aisle.
// Writes (the walk house, normal use): ~40 items on its list, one check-off per trial (the reset clears them).
const { webkit, chromium, devices } = require("playwright");
const path = require("path");
const lib = require("../lib.js");
const { sleep, log, env } = lib;
const REMOTE = process.argv.includes("remote");
const ENGINE = process.argv.find((a) => a === "webkit" || a === "chrome") || process.env.OP_CJ_ENGINE || "webkit";
// OP_VIEW=desktop: Chrome at 1280×800, a mouse, the .phone-scroll column as the scroll root (WebKit is the phone view)
const DESK = process.env.OP_VIEW === "desktop";
const BASE = REMOTE ? (process.env.OP_BASE_URL || lib.DEV_URL) : require("./use-local.js").LOCAL_URL;
const TRIALS = Number(process.env.OP_CJ_TRIALS || 5);
// "undo": the poll as it comes, and the toast's Undo tapped 1 s into the hold (the row takes the check back in place)
const MODES = (process.env.OP_CJ_MODES || "poll,nopoll,undo").split(",");
const MEASURE = process.env.OP_CJ_MEASURE === "1";
const W = (process.env.OP_PROFILE || "profile-w1").replace(/^profile-(desk-)?/, "");   // w1…w4
const PROFILE = path.join(__dirname, "..", `profile-${ENGINE === "webkit" ? "wk" : DESK ? "pwd" : "pwc"}-${W}`);
const WHO = process.env.OP_USER ? `OP_USER_${process.env.OP_USER.toUpperCase()}` : "OP_TEST";
let checks = 0, fails = 0;
const check = (name, ok, detail = "") => { checks++; if (!ok) fails++; log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`); };
const STILL = 8;   // px: what the eye reads as "didn't move" (sub-row; the bug moved rows 160–1360 px)

async function signIn(p) {
  await p.goto(BASE, { waitUntil: "load", timeout: 60000 });
  await p.waitForFunction(() => window.Clerk && window.Clerk.loaded, null, { timeout: 30000 });
  if (await p.evaluate(() => !!window.Clerk.user)) return "already";
  await p.waitForSelector(".home-welcome-btn.ghost:not([disabled])", { timeout: 20000 });
  let opened = false;
  for (let t = 0; t < 8 && !opened; t++) {
    await sleep(t === 0 ? 3000 : 2000);
    await p.click(".home-welcome-btn.ghost").catch(() => {});
    opened = await p.waitForSelector("input[name=identifier]", { state: "visible", timeout: 5000 }).then(() => true, () => false);
  }
  if (!opened) throw new Error("the sign-in modal never opened");
  await p.fill("input[name=identifier]", env(`${WHO}_EMAIL`));
  if (await p.$("input[name=password]")) await p.fill("input[name=password]", env(`${WHO}_PASSWORD`));
  await p.keyboard.press("Enter");
  let pwDone = false, codeDone = false;
  for (let i = 0; i < 45; i++) {
    await sleep(1000);
    const st = await p.evaluate(() => ({
      pwEmpty: (() => { const x = document.querySelector("input[name=password]"); return x ? x.value.length === 0 : null; })(),
      code: !!document.querySelector("input[name=code], input[autocomplete='one-time-code']"),
      modal: !!document.querySelector(".cl-modalContent, .cl-signIn-root, .cl-modalBackdrop"),
      user: !!(window.Clerk && window.Clerk.user),
    })).catch(() => ({}));
    if (st.user && !st.modal) return "signed in";
    if (st.pwEmpty === true && !pwDone) { await p.fill("input[name=password]", env(`${WHO}_PASSWORD`)); await p.keyboard.press("Enter"); pwDone = true; continue; }
    if (st.code && !codeDone) { await p.focus("input[name=code], input[autocomplete='one-time-code']"); await p.keyboard.type("424242", { delay: 80 }); codeDone = true; continue; }
  }
  throw new Error("sign-in did not complete in 45 s");
}

(async () => {
  const dev = DESK ? { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, isMobile: false, hasTouch: false, userAgent: "desktop Chrome (the harness's own)" }
    : { ...devices["iPhone 15"] };
  delete dev.defaultBrowserType;
  if (DESK && ENGINE === "webkit") throw new Error("the desktop view is Chrome's (OP_CJ_ENGINE=chrome)");
  if (DESK) delete dev.userAgent;
  const launcher = ENGINE === "webkit" ? webkit : chromium;
  const ctx = await launcher.launchPersistentContext(PROFILE, { ...dev, headless: true, ...(ENGINE === "chrome" ? { channel: "chrome" } : {}) });
  const p = ctx.pages()[0] || await ctx.newPage();
  // the scroll root, page side: the column when it scrolls (desktop), else the window
  await p.addInitScript(() => {
    window.__cjRoot = () => { const c = document.querySelector(".phone-scroll"); return c && /(auto|scroll)/.test(getComputedStyle(c).overflowY) && c.scrollHeight > c.clientHeight + 1 ? c : null; };
    window.__cjView = () => { const c = window.__cjRoot(); if (!c) return { y: scrollY, h: document.scrollingElement.scrollHeight, top: 0, bottom: innerHeight }; const r = c.getBoundingClientRect(); return { y: c.scrollTop, h: c.scrollHeight, top: r.top, bottom: r.bottom }; };
  });
  // OP_CJ_NOANCHOR=1: no CSS scroll anchoring (an engine without it — Safari's support is the open question)
  if (process.env.OP_CJ_NOANCHOR === "1") await p.addInitScript(() => document.addEventListener("DOMContentLoaded", () => {
    const st = document.createElement("style"); st.textContent = "html, body, * { overflow-anchor: none !important; }"; document.head.appendChild(st); }));
  const polls = [];
  let holdReads = false; const held = [];
  p.on("response", (r) => { if (/rpc\/get_list_items_for_household/.test(r.url())) polls.push(Date.now()); });
  await p.route(/rpc\/get_list_items_for_household/, async (route) => {
    if (!holdReads) return route.continue();
    await new Promise((res) => held.push(res));
    return route.continue().catch(() => {});
  });
  const releaseReads = () => { holdReads = false; held.splice(0).forEach((f) => f()); };
  const results = [];
  try {
    log(`NOTE  ${ENGINE}${DESK ? " desktop" : ""} · ${(dev.userAgent || "desktop").slice(13, 60)}… · ${dev.viewport.width}×${dev.viewport.height} · ${BASE}`);
    log(`NOTE  sign-in: ${await signIn(p)}`);
    const goList = async () => {
      await p.goto(`${BASE}?cj=${Date.now()}#/shop`, { waitUntil: "load" });
      await p.waitForFunction(() => !document.querySelector("[class*=splash]"), null, { timeout: 30000 });
      await p.waitForFunction(() => document.querySelector(".list-header .hdr-action, .list-guide-row.teal, .list-set-add"), null, { timeout: 30000 }).catch(() => {});
      await sleep(1500);
    };
    await goList();
    // ~40 rows (the picker, as the app adds them)
    const rowsNow = () => p.evaluate(() => document.querySelectorAll(".shop-row-in").length);
    if ((await rowsNow()) < 30) {
      await p.evaluate(() => (document.querySelector(".list-header .hdr-action:not(:disabled)") || document.querySelector(".list-guide-row.teal, .list-set-add"))?.click());
      await p.waitForSelector(".item-picker.open", { state: "visible", timeout: 15000 });
      await sleep(600);
      await p.evaluate(async () => {
        const s = (ms) => new Promise((r) => setTimeout(r, ms));
        for (const r of [...document.querySelectorAll(".item-picker .pick-group .pick-row:not(.on)")].slice(0, 42)) { (r.querySelector(".pick-hit") || r).click(); await s(200); }
      });
      await sleep(1500);
      await p.evaluate(() => document.querySelector(".item-picker .item-search-done")?.click());
      await sleep(2500);
      await goList();
    }
    log(`NOTE  ${await rowsNow()} rows on the List`);
    for (const mode of MODES) {
      for (let t = 1; t <= TRIALS; t++) {
        await goList();
        // The trip's first check-off (the walk starts from a reset) brings the "Where are you shopping?" card in above
        // the List. Run it with no scroll anchoring — an engine without it, as Safari may be — so the walk sees what
        // such a phone sees; anchoring would hide it (it did on the da5c329 bundle).
        const first = mode === MODES[0] && t === 1 && process.env.OP_CJ_ANCHOR_FIRST !== "1";
        if (first) await p.evaluate(() => { const st = document.createElement("style"); st.id = "cj-noanchor"; st.textContent = "html, body, * { overflow-anchor: none !important; }"; document.head.appendChild(st); });
        const ih = await p.evaluate(() => { const v = window.__cjView(); return Math.round(v.bottom - v.top); });
        // The List's rows must be drawn before the scroll means anything (2026-12-16, gate on ebbebca: poll #2 found no
        // row in the band after goList's fixed 1.5 s on a loaded machine; nothing was tapped or measured).
        await p.waitForFunction(() => document.querySelectorAll(".shop-row-in").length >= 20, null, { timeout: 15000 }).catch(() => {});
        await p.evaluate(() => { const c = window.__cjRoot(), v = window.__cjView(), y = Math.round((v.h - (v.bottom - v.top)) / 2); if (c) c.scrollTop = y; else window.scrollTo(0, y); });
        await sleep(700);
        // the unchecked row nearest 45% down the screen
        const tgt = await p.evaluate(() => {
          const v = window.__cjView(); const want = v.top + (v.bottom - v.top) * 0.45;
          const rows = [...document.querySelectorAll(".shop-row-in:not(.checking)")].map((r) => ({ r, rect: r.getBoundingClientRect() })).filter((x) => x.rect.top > v.top + 80 && x.rect.bottom < v.bottom - 120);
          rows.sort((a, b) => Math.abs(a.rect.top - want) - Math.abs(b.rect.top - want));
          const x = rows[0]; if (!x) return null;
          const box = x.r.querySelector("button.shop-check, [role=checkbox]"); const b = box.getBoundingClientRect();
          const all = [...document.querySelectorAll(".shop-row-in")]; const above = all[all.indexOf(x.r) - 1];
          const nm = (r) => (r && r.querySelector(".li-name")?.firstChild?.textContent || "").trim();
          return { name: nm(x.r), above: nm(above) || null, cx: b.left + b.width / 2, cy: b.top + b.height / 2 };
        });
        if (!tgt) { check(`${ENGINE} ${mode} #${t}: a row to check in the middle of the screen`, false); continue; }
        // the sampler, then the tap
        await p.evaluate(({ name, above }) => {
          window.__cj = []; const t0 = performance.now();
          const find = (nm) => nm && [...document.querySelectorAll(".shop-row-in")].find((r) => (r.querySelector(".li-name")?.firstChild?.textContent || "").trim() === nm);
          const tick = () => {
            const r = find(name); const rect = r ? r.getBoundingClientRect() : null;
            const a = find(above); const ar = a ? a.getBoundingClientRect() : null;
            const v = window.__cjView();
            window.__cj.push({ t: Math.round(performance.now() - t0), y: Math.round(v.y), h: v.h, top: rect ? Math.round(rect.top) : null, atop: ar ? Math.round(ar.top) : null,
              cls: r ? r.className.replace(/list-item|shop-row-in|az/g, "").trim() : null, n: document.querySelectorAll(".shop-row-in").length,
              tray: !!document.querySelector(".in-cart-tray") && [...document.querySelectorAll(".in-cart-tray .li-name, .in-cart-tray .tray-row, .in-cart-tray")].some((e) => e.textContent.includes(name)) });
          };
          tick(); window.__cjI = setInterval(tick, 50); setTimeout(() => clearInterval(window.__cjI), 5000);
        }, { name: tgt.name, above: tgt.above });
        polls.length = 0;
        if (mode === "nopoll") holdReads = true;
        const tap0 = Date.now();
        if (DESK) await p.mouse.click(tgt.cx, tgt.cy); else await p.touchscreen.tap(tgt.cx, tgt.cy);
        let undone = null;
        if (mode === "undo") {
          await sleep(1000);
          const u = await p.evaluate(() => { const b = [...document.querySelectorAll(".check-undo-btn")].find((x) => x.textContent.trim() === "Undo"); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
          if (u) { if (DESK) await p.mouse.click(u.x, u.y); else await p.touchscreen.tap(u.x, u.y); undone = true; } else undone = false;
          await sleep(4200);
        } else await sleep(5200);
        releaseReads();
        const s = await p.evaluate(() => window.__cj);
        const y0 = s[0].y, top0 = s[0].top;
        const hold = s.filter((x) => x.t <= 2900);
        // the hold starts when the row is first seen struck through; it ends when the row leaves the aisle
        const seen = s.findIndex((x) => /checking/.test(x.cls || ""));
        const leftAt = seen < 0 ? 0 : (s.slice(seen).find((x) => x.top === null || !/checking|collapsing/.test(x.cls || "")) || {}).t;
        const holdDy = Math.max(...hold.map((x) => Math.abs(x.y - y0)));
        const allDy = Math.max(...s.map((x) => Math.abs(x.y - y0)));
        const rowDrift = Math.max(0, ...(mode === "undo" ? s : hold).filter((x) => x.top !== null).map((x) => Math.abs(x.top - top0)));
        // the row above it: on screen it must not move at all, through the hold, the move to In cart and a poll
        const atop0 = s[0].atop;
        const aboveDrift = atop0 === null ? null : Math.max(0, ...s.filter((x) => x.atop !== null).map((x) => Math.abs(x.atop - atop0)));
        const minH = Math.min(...s.map((x) => x.h));
        const minN = Math.min(...s.map((x) => x.n));
        const pollsAt = polls.map((x) => x - tap0).filter((x) => x >= 0 && x <= 5200);
        const r = { engine: ENGINE, mode, t, name: tgt.name, y0, holdDy, allDy, rowDrift, aboveDrift, leftAt: leftAt ?? ">5000", minH, h0: s[0].h, ih, n0: s[0].n, minN, pollsAt };
        results.push({ ...r, samples: s });
        const detail = `y0 ${y0} · page offset moved ${holdDy} px in the hold, ${allDy} px in 5 s · the row drifted ${rowDrift} px on screen, the row above ${aboveDrift ?? "—"} px · left the aisle at ${r.leftAt} ms · height ${s[0].h}→min ${minH} (screen ${ih}) · rows ${s[0].n}→min ${minN} · polls at ${pollsAt.join(",") || "none"} ms`;
        if (MEASURE) log(`MEASURE ${ENGINE} ${mode} #${t} "${tgt.name}": ${detail}`);
        else check(`${ENGINE} ${mode} #${t}${first ? " (the trip's first check-off: the store card, no scroll anchoring)" : ""}: on screen the row stays put through its hold (≤ ${STILL} px), the row above stays put for 5 s, the hold is full (≥ 2.8 s)`,
          rowDrift <= STILL && aboveDrift !== null && aboveDrift <= STILL && (mode === "undo" ? undone && s[s.length - 1].top !== null && !/checking/.test(s[s.length - 1].cls || "") : (typeof leftAt !== "number" || leftAt >= 2800)), detail + (mode === "undo" ? ` · Undo ${undone ? "tapped at 1 s; the row is back, unchecked, in place" : "NOT FOUND"}` : ""));
        // a large move: the first sample where it happened, and what changed with it
        if (rowDrift > STILL || (aboveDrift || 0) > STILL) {
          const i = Math.max(0, s.findIndex((x) => (x.top !== null && Math.abs(x.top - top0) > STILL) || (x.atop !== null && Math.abs(x.atop - atop0) > STILL)));
          log(`TRACE   ${s.slice(Math.max(0, i - 3), i + 3).map((x) => `${x.t}ms y${x.y} h${x.h} top${x.top} n${x.n} [${x.cls}]${x.tray ? " tray" : ""}`).join(" | ")}`);
        }
      }
    }
    const out = path.join(lib.OUT, `checkoff-jump-${ENGINE}-${Date.now()}.json`);
    require("fs").writeFileSync(out, JSON.stringify(results));
    log(`NOTE  samples: ${out}`);
  } catch (e) {
    check("the walk ran to its end", false, e.message.split("\n")[0]);
  } finally {
    releaseReads();
    await ctx.close().catch(() => {});
    log(`${checks - fails}/${checks} ${fails ? "FAIL" : "ALL PASS"}`);
  }
})();
