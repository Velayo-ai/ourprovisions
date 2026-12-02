// MEAL CONFIRMATION — the proving walk for the confirmation fix (Dan, 2026-12-02). Runs UNLOADED (walkmap
// "unloaded": tier.js runs it after the pool, alone): it asserts timings, and 4 workers on one desktop stall a
// browser for seconds (meal-auto-add, 2026-12-02 — the server answered in < 100 ms throughout).
//
// 1. THE CEILINGS, on a slow network (+400 ms per round trip, Network.emulateNetworkConditions), timed IN THE PAGE from
//    the tap to the first DOM change that shows the result (tapAndTime), every request the page sends logged:
//      a meal made in the Meals feeder → Save → its feeder card's ✓ ("This week")            ≤ 1.0 s
//      This Week's "Add to list" on it (Lemons on hand) → the toast "Added 1 · 1 we already have"  ≤ 0.6 s
//      two more meals → the bulk card "Add ingredients to our list" → "Added 2 · 1 we already have" ≤ 0.6 s
//    The same three are measured (not asserted) with no throttling, a slow phone (CPU ÷4) and both.
// 2. A1's RULE — an optimistic ✓ / meal is never overwritten by an OLDER snapshot. CDP Fetch holds the meal's
//    ingredients insert and its placement upsert for 3 s; every meals / placements read the page sends meanwhile
//    reaches the server at once (so it reads the state BEFORE the writes) but its answer is held back until 300 ms
//    after both writes have answered — a stale snapshot landing after the write settled. Sampled every 50 ms: once
//    shown, the feeder card and its ✓ never go away, and This Week's card never reads "No ingredients yet". The
//    walk proves the race happened: at least one stale meals answer and one stale placements answer delivered late.
// 3. A FAILED PLAN: the placement upsert fails (Fetch.failRequest) → the ✓ goes within 1 s of the failure, the
//    error says so, and it doesn't come back (4 s).
//   OP_RESET=remote OP_BASE_URL=<preview> OP_HOUSE="Harness A" OP_USER=A OP_PORT=9341 OP_PROFILE=profile-w1 \
//     bash runwalk.sh meal-confirm node local/meal-confirm-timing.js remote
const lib = require("../lib.js");
const REMOTE = process.argv[2] === "remote";
const BASE = REMOTE ? lib.DEV_URL : require("./use-local.js").LOCAL_URL;
const { sleep, log, connect, firstPage } = lib;
const tag = Date.now().toString(36).slice(-4);
let checks = 0, fails = 0;
const check = (name, ok, detail = "") => { checks++; if (!ok) fails++; log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`); };
const CEIL = { tick: 1000, toast: 600, bulk: 600 };

(async () => {
  const b = await connect(); const p = await firstPage(b);
  await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const cdp = await p.target().createCDPSession();
  await cdp.send("Network.enable");
  // every Supabase request: sent (monotonic s) → answered
  const reqs = new Map();
  cdp.on("Network.requestWillBeSent", (e) => { if (/supabase\.co\/(rest|functions)/.test(e.request.url) && e.request.method !== "OPTIONS") reqs.set(e.requestId, { t: e.timestamp, m: e.request.method, u: e.request.url.replace(/^.*supabase\.co/, "").replace(/\?.*$/, "") }); });
  cdp.on("Network.loadingFinished", (e) => { const r = reqs.get(e.requestId); if (r) r.done = e.timestamp; });
  cdp.on("Network.loadingFailed", (e) => { const r = reqs.get(e.requestId); if (r) { r.done = e.timestamp; r.failed = true; } });

  await p.goto(BASE + "#/plan", { waitUntil: "networkidle2" }); await sleep(3000);
  const clearField = (sel) => p.evaluate((sel) => { const i = document.querySelector(sel); if (!i) return; i.focus(); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set; set.call(i, ""); i.dispatchEvent(new Event("input", { bubbles: true })); }, sel);
  const openMeals = async () => {
    if (await p.$(".meals-feeder.open")) return;
    if (!/#\/plan/.test(p.url())) { await p.evaluate(() => { location.hash = "#/plan"; }); await sleep(1500); }
    await p.waitForSelector('.plan-ctl .hdr-action[aria-label="Add a meal to this week"], .plan-welcome-add', { visible: true, timeout: 30000 });
    await p.evaluate(() => (document.querySelector('.plan-ctl .hdr-action[aria-label="Add a meal to this week"]') || document.querySelector(".plan-welcome-add"))?.click());
    await p.waitForSelector(".meals-feeder.open", { visible: true, timeout: 30000 }); await sleep(600);
  };
  const closeMeals = async () => { if (await p.$(".meals-feeder.open")) { await p.evaluate(() => document.querySelector(".meals-feeder .item-search-done").click()); await sleep(800); } };
  const state = (name) => p.evaluate((name) => {
    const c = [...document.querySelectorAll(".meals-feeder .lib-gcard, .meals-feeder .lib-row")].find((e) => (e.querySelector(".lib-gname, .lib-rname")?.textContent || "") === name);
    const bc = [...document.querySelectorAll(".board-card")].find((e) => e.querySelector(".board-card-title")?.textContent.trim() === name);
    const t = document.querySelector(".op-toast");
    return {
      sheet: !!document.querySelector('.modal input.modal-input[placeholder="Taco Night"]'),
      card: !!c,
      tick: !!c?.querySelector(".lib-plan.on"),
      sub: document.querySelector(".meals-feeder .item-search-sub")?.textContent.trim() || "",
      board: bc ? { noIngr: /No ingredients yet/.test(bc.textContent), add: [...bc.querySelectorAll("button")].some((x) => x.textContent.trim() === "Add to list") } : null,
      toast: t ? t.firstElementChild.textContent.replace(/^✓ /, "").trim() : null,
      problem: document.querySelector(".op-problem")?.textContent.trim() || null,
    };
  }, name);
  const until = async (name, pred, t0, ms = 30000) => { while (Date.now() - t0 < ms) { if (pred(await state(name))) return Date.now() - t0; await sleep(50); } return null; };
  const seq = (list, upTo) => {
    if (!list.length) return "(none)";
    const z = list[0].t;
    return list.filter((r) => upTo == null || (r.t - z) * 1000 <= upTo + 50)
      .map((r) => `${r.m} ${r.u.replace("/rest/v1/", "").replace("rpc/", "rpc:")} @${Math.round((r.t - z) * 1000)}+${r.done ? Math.round((r.done - r.t) * 1000) : "?"}`).join(" · ");
  };
  const net = (lat) => cdp.send("Network.emulateNetworkConditions", lat ? { offline: false, latency: lat, downloadThroughput: 1600 * 128, uploadThroughput: 750 * 128 } : { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });

  // make a meal in the feeder up to Save (untimed); returns the Save tap
  const draft = async (name, ings, onHand) => {
    await openMeals();
    await clearField(".meals-feeder .item-search-field input");
    await p.type(".meals-feeder .item-search-field input", name, { delay: 10 });
    await p.waitForFunction(() => !!document.querySelector(".meals-feeder .meal-create"), { timeout: 30000 });
    await p.evaluate(() => document.querySelector(".meals-feeder .meal-create")?.click());
    await p.waitForSelector('.modal input.modal-input[placeholder="Search your catalog…"]', { visible: true, timeout: 30000 }); await sleep(500);
    for (const ing of ings) {
      await clearField('.modal input.modal-input[placeholder="Search your catalog…"]');
      await p.type('.modal input.modal-input[placeholder="Search your catalog…"]', ing, { delay: 12 });
      await p.waitForFunction((ing) => [...document.querySelectorAll(".modal .add-btn")].some((btn) => btn.parentElement?.querySelector("[id^=ing-result-]")?.textContent.trim() === ing && btn.textContent.trim() === "+ Add"), { timeout: 30000 }, ing);
      await p.evaluate((ing) => [...document.querySelectorAll(".modal .add-btn")].find((btn) => btn.parentElement?.querySelector("[id^=ing-result-]")?.textContent.trim() === ing && btn.textContent.trim() === "+ Add")?.click(), ing);
      await p.waitForFunction((ing) => [...document.querySelectorAll(".modal [id^=ing-name-]")].some((e) => e.textContent.trim() === ing), { timeout: 30000 }, ing);
    }
    for (const ing of onHand) {
      await p.evaluate((ing) => {
        const nm = [...document.querySelectorAll(".modal [id^=ing-name-]")].find((e) => e.textContent.trim() === ing);
        [...document.querySelectorAll(".modal button")].find((bt) => (bt.getAttribute("aria-labelledby") || "").split(" ").includes(nm.id) && bt.textContent.trim() === "I have this")?.click();
      }, ing);
    }
    await sleep(600);
    return () => p.evaluate(() => [...document.querySelectorAll(".modal .modal-confirm")].find((e) => /Save Meal/.test(e.textContent))?.click());
  };
  // IN-PAGE TIMING (the ceilings): the tap and the first DOM change that shows the result, both on the page's own
  // clock (performance.now, a MutationObserver) — the walk's 50 ms polling and its round trips to Chrome aren't in
  // the number. kind = "<tap>><test>": taps save | add | bulk; tests tick | toast1 | toast2. → ms, or null.
  const tapAndTime = async (kind, name, ms = 30000) => {
    await p.evaluate((kind, name) => {
      const card = () => [...document.querySelectorAll(".meals-feeder .lib-gcard, .meals-feeder .lib-row")].find((e) => (e.querySelector(".lib-gname, .lib-rname")?.textContent || "") === name);
      const toast = () => (document.querySelector(".op-toast")?.firstElementChild?.textContent || "").replace(/^✓ /, "").trim();
      const tests = {
        tick: () => !!card()?.querySelector(".lib-plan.on"),
        toast1: () => /^Added 1 · 1 we already have$/.test(toast()),
        toast2: () => /^Added 2 · 1 we already have$/.test(toast()),   // Butter, skipped by both meals: one item
      };
      const taps = {
        save: () => { const b = [...document.querySelectorAll(".modal .modal-confirm")].find((e) => /Save Meal/.test(e.textContent)); b?.click(); return !!b; },
        add: () => {
          const c = [...document.querySelectorAll(".board-card")].find((e) => e.querySelector(".board-card-title")?.textContent.trim() === name);
          const btn = c && [...c.querySelectorAll(".board-lock")].find((x) => x.textContent.trim() === "Add to list");
          btn?.click(); return !!btn;
        },
        bulk: () => { const b = document.querySelector(".plan-bulk"); b?.click(); return !!b; },
      };
      const [tapK, testK] = kind.split(">");
      if (window.__mo) window.__mo.disconnect();
      window.__hit = null;
      const test = tests[testK];
      const t0 = performance.now();
      const look = () => { if (window.__hit == null && test()) { window.__hit = Math.round(performance.now() - t0); window.__mo.disconnect(); } };
      window.__mo = new MutationObserver(look);
      window.__mo.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true });
      window.__tapped = taps[tapK]();
      look();
    }, kind, name);
    try { await p.waitForFunction(() => window.__hit != null || !window.__tapped, { timeout: ms, polling: 100 }); } catch (e) { /* not seen */ }
    return p.evaluate(() => (window.__tapped ? window.__hit : null));
  };
  const make = async (name, ings, onHand) => { const save = await draft(name, ings, onHand); await save(); await until(name, (s) => s.tick, Date.now()); await sleep(1500); };

  // ── 1. the ceilings ──
  const CONDS = [["slow network (+400 ms RTT)", 400, 1, true], ["none", null, 1, false], ["slow phone (CPU ÷4)", null, 4, false], ["both", 400, 4, false]];
  for (const [ci, [label, lat, cpu, assert]] of CONDS.entries()) {
    const w = ["One", "Two", "Three", "Four"][ci];   // words: a name ending in a lone digit / letter isn't shown as typed
    const A = `Confirm ${tag} ${w} Alpha`, G = `Confirm ${tag} ${w} Golf`, H = `Confirm ${tag} ${w} Hotel`;
    await net(lat); await cdp.send("Emulation.setCPUThrottlingRate", { rate: cpu });
    // Save → ✓
    await draft(A, ["Garlic", "Lemons"], ["Lemons"]);
    reqs.clear();
    const t0 = Date.now();
    const tTick = await tapAndTime("save>tick", A);
    const tSub = await until(A, (s) => /meals? added/.test(s.sub), t0, 5000);   // after the ✓ (walk clock)
    const saveSeq = seq([...reqs.values()].sort((a, b) => a.t - b.t), tTick);
    await sleep(1500); await closeMeals(); await sleep(2500);
    // Add to list → toast
    reqs.clear();
    const tToast = await tapAndTime("add>toast1", A);
    const addSeq = seq([...reqs.values()].sort((a, b) => a.t - b.t), tToast);
    await sleep(3500);
    // bulk: two more meals → the bulk card
    await make(G, ["Eggs", "Butter"], ["Butter"]);
    await make(H, ["Milk", "Butter"], ["Butter"]);
    await closeMeals(); await sleep(2500);
    const bulkOn = await p.$(".plan-bulk");
    reqs.clear();
    const tBulk = bulkOn ? await tapAndTime("bulk>toast2", G) : null;
    const bulkSeq = seq([...reqs.values()].sort((a, b) => a.t - b.t), tBulk);
    await sleep(3500);
    log(`${label}: Save → ✓ ${tTick} ms (in-page), → "meal added" ≤ ${tSub} ms · Add to list → toast ${tToast} ms · Add all (2) → toast ${tBulk} ms`);
    log(`  save until the ✓: ${saveSeq}`);
    log(`  add until the toast: ${addSeq}`);
    log(`  add all until the toast: ${bulkSeq}`);
    if (assert) {
      check(`${label}: Save → the ✓ ("This week") ≤ ${CEIL.tick} ms`, tTick != null && tTick <= CEIL.tick, `${tTick} ms`);
      check(`${label}: "Add to list" → the toast ≤ ${CEIL.toast} ms`, tToast != null && tToast <= CEIL.toast, `${tToast} ms`);
      check(`${label}: the bulk card's add (2 meals) → the toast ≤ ${CEIL.bulk} ms`, tBulk != null && tBulk <= CEIL.bulk, `${tBulk} ms${bulkOn ? "" : " (no bulk card)"}`);
    } else check(`${label}: measured (all three arrived)`, tTick != null && tToast != null && tBulk != null, JSON.stringify({ tTick, tToast, tBulk }));
  }
  await net(null); await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });

  // ── 2. A1: a stale snapshot landing after the write settled can't take the ✓ / the meal back ──
  const HOLD_MS = 3000;
  let mode = null;            // "race" | "fail"
  let writes = 0, writesDone = null, failAt = null;
  const staleIds = new Set(); const queued = []; const stale = { meals: 0, placements: 0 };
  const isWrite = (r) => r.method === "POST" && /\/rest\/v1\/(meal_ingredients|meal_placements)/.test(r.url);
  const isRead = (r) => r.method === "GET" && /\/rest\/v1\/(meals\?|meal_placements\?)/.test(r.url);
  const flush = () => { while (queued.length) { const q = queued.shift(); stale[q.kind] += 1; cdp.send("Fetch.continueResponse", { requestId: q.id }).catch(() => {}); } };
  cdp.on("Fetch.requestPaused", (e) => {
    const r = e.request; const resp = e.responseStatusCode !== undefined || e.responseErrorReason !== undefined;
    const go = () => cdp.send(resp ? "Fetch.continueResponse" : "Fetch.continueRequest", { requestId: e.requestId }).catch(() => {});
    if (!mode) return go();
    if (!resp) {
      if (isWrite(r)) {
        // held 1 s first, so the ✓ is on screen before the write fails
        if (mode === "fail" && /meal_placements/.test(r.url)) return setTimeout(() => { failAt = Date.now(); cdp.send("Fetch.failRequest", { requestId: e.requestId, errorReason: "Failed" }).catch(() => {}); }, 1000);
        if (mode === "race") { writes += 1; return setTimeout(go, HOLD_MS); }
      }
      if (mode === "race" && isRead(r) && writes > 0) staleIds.add(e.networkId);   // sent while a write is held
      return go();
    }
    if (mode === "race" && isWrite(r)) {
      go(); writes -= 1;
      if (writes === 0) { writesDone = Date.now(); setTimeout(flush, 300); }
      return undefined;
    }
    if (mode === "race" && staleIds.has(e.networkId)) {
      queued.push({ id: e.requestId, kind: /meal_placements/.test(r.url) ? "placements" : "meals" });
      if (writesDone && writes === 0) setTimeout(flush, 300);
      return undefined;
    }
    return go();
  });
  await cdp.send("Fetch.enable", { patterns: [
    { urlPattern: "*supabase.co/rest/v1/meal_ingredients*", requestStage: "Request" },
    { urlPattern: "*supabase.co/rest/v1/meal_ingredients*", requestStage: "Response" },
    { urlPattern: "*supabase.co/rest/v1/meal_placements*", requestStage: "Request" },
    { urlPattern: "*supabase.co/rest/v1/meal_placements*", requestStage: "Response" },
    { urlPattern: "*supabase.co/rest/v1/meals?*", requestStage: "Request" },
    { urlPattern: "*supabase.co/rest/v1/meals?*", requestStage: "Response" },
  ] });

  const R = `Confirm ${tag} race`;
  const saveR = await draft(R, ["Garlic", "Lemons"], ["Lemons"]);
  mode = "race";
  const t3 = Date.now(); await saveR();
  const tTickR = await until(R, (s) => s.tick, t3, 10000);
  const samples = [];
  while (Date.now() - t3 < 1000 + HOLD_MS + 300 + 2500 || (writesDone == null && Date.now() - t3 < 20000)) { samples.push({ at: Date.now() - t3, ...(await state(R)) }); await sleep(50); }
  mode = null; flush();
  const after = samples.filter((s) => s.at >= (tTickR ?? 1e9));
  const lostTick = after.find((s) => !s.tick || !s.card);
  const halfMade = samples.find((s) => s.board && s.board.noIngr);
  log(`race: ✓ at ${tTickR} ms; the writes answered at ${writesDone ? writesDone - t3 : "?"} ms; stale answers delivered after them: meals ${stale.meals}, placements ${stale.placements}; ${samples.length} samples`);
  check("race: the ✓ shows before its held writes land (optimistic, ≤ 1.0 s)", tTickR != null && tTickR <= 1000, `${tTickR} ms`);
  check("race: it happened — a stale meals answer and a stale placements answer each landed after the writes settled", stale.meals >= 1 && stale.placements >= 1, JSON.stringify(stale));
  check("race: once shown, the feeder card and its ✓ never went away (no older snapshot overwrote them)", !lostTick, lostTick ? JSON.stringify(lostTick) : `${after.length} samples`);
  check("race: This Week's card never read \"No ingredients yet\" (a half-made snapshot never showed)", !halfMade, halfMade ? JSON.stringify(halfMade) : "");
  await sleep(1500);
  const settled = await state(R);
  check("race: after the next fresh read, the server agrees — still ✓", settled.tick && settled.card, JSON.stringify(settled));
  await closeMeals(); await sleep(1500);

  // ── 3. a failed plan takes its ✓ back and says so ──
  const F = `Confirm ${tag} fail`;
  const saveF = await draft(F, ["Garlic"], []);
  mode = "fail"; failAt = null;
  const t4 = Date.now(); await saveF();
  const tTickF = await until(F, (s) => s.tick, t4, 10000);
  const tGone = tTickF == null ? null : await until(F, (s) => !s.tick && s.card, t4, 10000);
  const msg = (await state(F)).problem;
  mode = null;
  await sleep(4000);
  const later = await state(F);
  log(`fail: ✓ at ${tTickF} ms, the upsert failed at ${failAt ? failAt - t4 : "?"} ms, the ✓ gone at ${tGone} ms; the error: ${msg}`);
  check("fail: the ✓ shows at once, the placement write fails → the ✓ goes within 1 s, and the error says so", tTickF != null && tTickF <= 1000 && tGone != null && failAt != null && tGone - (failAt - t4) <= 1000 && /Could not plan meal/.test(msg || ""), JSON.stringify({ tTickF, failAt: failAt && failAt - t4, tGone, msg }));
  check("fail: … and it doesn't come back (4 s, the poll ran)", !later.tick, JSON.stringify(later));
  await cdp.send("Fetch.disable").catch(() => {});

  log(`${checks - fails}/${checks} ${fails ? "FAIL" : "ALL PASS"}`);
  b.disconnect();
  process.exit(fails ? 1 : 0);
})().catch((e) => { log(`FAIL  walk crashed: ${e.message}`); log(`0/1 FAIL`); process.exit(1); });
