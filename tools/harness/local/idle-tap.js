// IDLE → FIRST TAP (Dan, 2026-11-28: Pizza, planned as the first tap after ~20 idle minutes, got nothing).
// Three tabs of the app, each its own app instance, frozen together for OP_IDLE_MIN minutes (default 20) the way a
// locked phone / a backgrounded tab is (CDP Page.setWebLifecycleState frozen), then resumed together:
//   A  phone    — for the first 2 s after resume every request fails (aborted, as iOS's radio coming back up: the
//                 browser still says online), then the FIRST tap at +3 s: a List feeder + (Bananas)
//   B  phone    — the same, then the FIRST tap at +3 s: a This Week card's "Add to list" (a meal with Carrots)
//   C  desktop  — the network stays up; the FIRST tap at +1 s: a List feeder + (Eggs)
// Logged per tab, in ms from resume: the header's off-grid sign (.harbor-light.is-offline) going on / off, the tap,
// what the app answered (the picker's "needs signal" line, a toast or error), and whether the write reached the DB
// (read back as the test account). Each tab then taps again once the sign has cleared (A, C) to show the add works.
// OP_EXPECT=fixed turns the observations into checks (the fix: no tap is refused while the browser has signal).
// Tidy: the items off the list, the meal off This Week and deleted (the app's own paths). `remote` for the dev URL.
// A build WITHOUT one add (dev, prod's One List): B's first tap is the List's + Add picker too (Carrots) — the card's
// "Add to list" there never looked at the off-grid sign, so the picker's gates are the refusal this walk covers.
const lib = require("../lib.js");
const { restFor } = require("./rest.js");
const nav = require("../oneadd-nav.js");
const REMOTE = process.argv[2] === "remote";
const BASE = REMOTE ? lib.DEV_URL : require("./use-local.js").LOCAL_URL;
const HOUSE = process.env.OP_HOUSE || "Cody Test House";
const IDLE_MIN = Number(process.env.OP_IDLE_MIN || 20);
const EXPECT_FIXED = process.env.OP_EXPECT === "fixed";
const { sleep, log, connect } = lib;

let checks = 0, fails = 0;
const check = (name, ok, detail = "") => { checks++; if (!ok) fails++; log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`); };
const note = (s) => log(`NOTE  ${s}`);
const MEAL = `Idle Meal ${Date.now().toString(36).slice(-4)}`;

const startTimeline = (p) => p.evaluate(() => {
  window.__tl = []; let last = null;
  const tick = () => { const off = !!document.querySelector(".harbor-light.is-offline"); if (off !== last) { window.__tl.push({ t: Date.now(), off }); last = off; } };
  tick(); window.__tlTimer = setInterval(tick, 100);
});
const timeline = (p, t0) => p.evaluate(() => window.__tl || []).then((tl) => tl.map((e) => `${e.off ? "OFF GRID on" : "off grid off"} @ ${e.t - t0 >= 0 ? "+" : ""}${e.t - t0} ms`));
const offNow = (p) => p.evaluate(() => !!document.querySelector(".harbor-light.is-offline"));
// what the app said: the picker's status line, the toast / error pill
const said = (p) => p.evaluate(() => {
  const txt = document.body.innerText;
  const out = [];
  if (/needs signal/i.test(txt)) out.push((txt.match(/[^\n]*needs signal[^\n]*/i) || [""])[0].trim());
  for (const d of document.querySelectorAll(".app-root div")) if (d.style.borderRadius === "999px" && d.firstElementChild?.tagName === "SPAN") out.push(`toast: ${d.firstElementChild.textContent.trim()}`);
  return out;
});

(async () => {
  const b = await connect();
  // one WINDOW per tab: a background tab is hidden (and throttled); each window's page stays visible, as a phone's
  const tabs = [];
  const bc = await b.target().createCDPSession();
  for (let i = 0; i < 3; i++) {
    const { targetId } = await bc.send("Target.createTarget", { url: "about:blank", newWindow: true });
    const t = await b.waitForTarget((x) => x._targetId === targetId, { timeout: lib.FUNC_MS });
    const p = await t.page();
    await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    tabs.push(p);
  }
  const [A, B, C] = tabs;
  await B.goto(BASE + "#/plan", { waitUntil: "networkidle2" }); await sleep(2500);
  const ONE = await nav.isOneAdd(B);
  log(`build: ${ONE ? "one add (flag on)" : "flag off — B taps the List picker"}`);
  const { rest, rpc } = restFor(B);
  const HH = (await rest("GET", `households?select=id&name=eq.${encodeURIComponent(HOUSE)}&deleted_at=is.null`))[0]?.id;
  const onList = async (name) => (await rest("GET", `list_items?select=quantity,catalog_items!inner(name)&household_id=eq.${HH}&quantity=gt.0&status=neq.bought&deleted_at=is.null&catalog_items.name=eq.${encodeURIComponent(name)}`))[0]?.quantity || 0;
  let mealMade = false;
  try {
    if (process.env.OP_TIDY_ONLY) throw Object.assign(new Error("tidy only"), { tidyOnly: true });
    // ── set-up (before the idle): B makes a meal with Carrots (planned only — plan, then add) ──
    if (ONE) {
    await B.evaluate(() => (document.querySelector('.plan-ctl .hdr-action[aria-label="Add a meal to this week"]') || document.querySelector(".plan-welcome-add"))?.click());
    await B.waitForSelector(".meals-feeder.open", { visible: true, timeout: 15000 }); await sleep(600);
    await B.type(".meals-feeder .item-search-field input", MEAL, { delay: 10 }); await sleep(500);
    await B.evaluate(() => document.querySelector(".meals-feeder .meal-create")?.click()); await sleep(900);
    await B.type('.modal input.modal-input[placeholder="Search your catalog…"]', "Carrots", { delay: 12 }); await sleep(700);
    await B.evaluate(() => { const r = [...document.querySelectorAll(".modal .add-btn")].find((btn) => btn.parentElement?.querySelector("[id^=ing-result-]")?.textContent.trim() === "Carrots" && btn.textContent.trim() === "+ Add"); r?.click(); }); await sleep(400);
    await B.evaluate(() => [...document.querySelectorAll(".modal .modal-confirm")].find((e) => /Save Meal/.test(e.textContent))?.click());
    await B.waitForFunction(() => !document.querySelector('.modal input.modal-input[placeholder="Taco Night"]'), { timeout: 15000 }); await sleep(2500);
    mealMade = true;
    await B.evaluate(() => document.querySelector(".meals-feeder .item-search-done")?.click()); await sleep(2500);
    }
    // A and C on List; their List feeders open, the search typed (a search is not a write), ready for the + tap
    // OP_OPEN_AFTER=1: A stays on the List with its feeder CLOSED through the idle (so its list keeps polling and
    // meets the dead radio), and opens the feeder only after the radio is back — the case the held sign refused.
    const OPEN_AFTER = !!process.env.OP_OPEN_AFTER;
    if (OPEN_AFTER) { await A.goto(BASE + "#/shop", { waitUntil: "networkidle2" }); await sleep(2000); }
    for (const [p, item] of [...(OPEN_AFTER ? [[C, "Eggs"]] : [[A, "Bananas"], [C, "Eggs"]]), ...(ONE ? [] : [[B, "Carrots"]])]) {
      await nav.openFeeder(p, BASE);
      await p.type(".item-picker .item-search-field input", item, { delay: 12 }); await sleep(700);
    }
    check("set-up: nothing of the walk's on the list; all three tabs online", (await onList("Bananas")) + (await onList("Eggs")) + (await onList("Carrots")) === 0 && !(await offNow(A)) && !(await offNow(B)) && !(await offNow(C)));
    for (const p of tabs) await startTimeline(p);

    // ── the idle ──
    const cdps = [];
    for (const p of tabs) { const c = await p.createCDPSession(); cdps.push(c); await c.send("Page.setWebLifecycleState", { state: "frozen" }); }
    log(`frozen (A, B, C) for ${IDLE_MIN} min`);
    for (let m = 0; m < IDLE_MIN; m++) { await sleep(60000); if ((m + 1) % 5 === 0) log(`… ${m + 1} min`); }

    // ── resume: A and B lose every request for 2 s (the radio coming back), C keeps its network ──
    let radioDown = true;
    for (const p of [A, B]) {
      await p.setRequestInterception(true);
      p.on("request", (r) => { if (radioDown && /supabase\.co|clerk/.test(r.url())) return r.abort("internetdisconnected"); r.continue(); });
    }
    const t0 = Date.now();
    for (const c of cdps) await c.send("Page.setWebLifecycleState", { state: "active" });
    log("resumed");
    setTimeout(() => { radioDown = false; log("radio back (A, B) @ +2000 ms"); }, 2000);

    // C — desktop: the first tap at +1 s
    await sleep(1000);
    const cOffAtTap = await offNow(C);
    const tC = Date.now() - t0;
    await C.evaluate(() => { const row = [...document.querySelectorAll(".item-picker .pick-row")].find((r) => (r.querySelector(".pick-name")?.innerText || "").replace(/^★\s*/, "").replace(/, on the list$/, "").trim() === "Eggs"); (row?.querySelector(".pick-hit") || row)?.click(); });
    // A and B — phone: the first tap at +3 s (OP_OPEN_AFTER: A opens its feeder at +2.5 s, the radio back)
    if (OPEN_AFTER) {
      await sleep(1500);
      await nav.openFeeder(A, BASE);
      await A.type(".item-picker .item-search-field input", "Bananas", { delay: 12 }); await sleep(300);
    } else await sleep(2000);
    const aOffAtTap = await offNow(A), bOffAtTap = await offNow(B);
    const tA = Date.now() - t0;
    await A.evaluate(() => { const row = [...document.querySelectorAll(".item-picker .pick-row")].find((r) => (r.querySelector(".pick-name")?.innerText || "").replace(/^★\s*/, "").replace(/, on the list$/, "").trim() === "Bananas"); (row?.querySelector(".pick-hit") || row)?.click(); });
    const tB = Date.now() - t0;
    await B.screenshot({ path: require("path").join(lib.OUT, "idle-B-at-tap.png") }).catch(() => {});
    const bClicked = !ONE ? await B.evaluate(() => { const row = [...document.querySelectorAll(".item-picker .pick-row")].find((r) => (r.querySelector(".pick-name")?.innerText || "").replace(/^★\s*/, "").replace(/, on the list$/, "").trim() === "Carrots"); (row?.querySelector(".pick-hit") || row)?.click(); return !!row; }) : await B.evaluate((name) => { const c = [...document.querySelectorAll(".board-card")].find((e) => e.querySelector(".board-card-title")?.textContent.trim() === name); const btn = c && [...c.querySelectorAll(".board-lock")].find((x) => x.textContent.trim() === "Add to list"); btn?.click(); return !!btn; }, MEAL);
    await sleep(3000);
    const r1 = { A: { said: await said(A), db: await onList("Bananas") }, B: { said: await said(B), db: await onList("Carrots") }, C: { said: await said(C), db: await onList("Eggs") } };
    note(`C desktop first tap (feeder +, Eggs) @ +${tC} ms: off-grid sign ${cOffAtTap ? "ON" : "off"}; app said ${JSON.stringify(r1.C.said)}; on the list: ${r1.C.db}`);
    note(`A phone first tap (feeder +, Bananas) @ +${tA} ms: off-grid sign ${aOffAtTap ? "ON" : "off"}; app said ${JSON.stringify(r1.A.said)}; on the list: ${r1.A.db}`);
    note(`B phone first tap (${ONE ? 'card "Add to list"' : "List picker +"}, Carrots) @ +${tB} ms (button found: ${bClicked}): off-grid sign ${bOffAtTap ? "ON" : "off"}; app said ${JSON.stringify(r1.B.said)}; on the list: ${r1.B.db}`);
    if (EXPECT_FIXED) {
      check("A: the first tap with signal back is not refused — Bananas on the list", r1.A.db === 1 && !r1.A.said.some((s) => /needs signal/i.test(s)), JSON.stringify(r1.A));
      check(`B: the first ${ONE ? '"Add to list"' : "picker +"} lands — Carrots on the list`, r1.B.db === 1 && !r1.B.said.some((s) => /needs signal/i.test(s)), JSON.stringify(r1.B));
      check("C: desktop's first tap lands — Eggs on the list", r1.C.db === 1, JSON.stringify(r1.C));
    }
    // the sign's timeline, then a second tap once it has cleared
    await sleep(Math.max(0, 16000 - (Date.now() - t0)));
    for (const [n, p] of [["A", A], ["B", B], ["C", C]]) note(`${n} off-grid sign: ${(await timeline(p, t0)).join(" · ") || "never changed"}`);
    const second = {};
    for (const [n, p, item] of [["A", A, "Bananas"], ["C", C, "Eggs"]]) {
      if ((await onList(item)) > 0) continue;
      await p.evaluate((item) => { const row = [...document.querySelectorAll(".item-picker .pick-row")].find((r) => (r.querySelector(".pick-name")?.innerText || "").replace(/^★\s*/, "").replace(/, on the list$/, "").trim() === item); (row?.querySelector(".pick-hit") || row)?.click(); }, item);
      await sleep(3000);
      second[n] = { offAtTap: await offNow(p), db: await onList(item) };
      note(`${n} second tap @ ~+${Date.now() - t0 - 3000} ms: on the list ${second[n].db}`);
    }
  } catch (e) {
    if (!e.tidyOnly) check("the walk ran to the end", false, e.message);
  } finally {
    for (const p of tabs) { p.removeAllListeners("request"); await p.setRequestInterception(false).catch(() => {}); }
    for (const name of ["Bananas", "Eggs", "Carrots"]) {
      const rows = await rest("GET", `catalog_items?select=id&name=eq.${encodeURIComponent(name)}&is_global=eq.true&deleted_at=is.null`).catch(() => []);
      for (const r of rows) await rpc("remove_list_item", { p_household_id: HH, p_catalog_item_id: r.id }).catch(() => {});
    }
    const idleMeals = (await rest("GET", `meals?select=name&household_id=eq.${HH}&deleted_at=is.null&name=like.Idle%20Meal*`).catch(() => [])).map((m) => m.name);
    for (const MEAL of ONE ? idleMeals : []) {
      try {
        await B.goto(BASE + "#/plan", { waitUntil: "networkidle2" }); await sleep(2500);
        const on = await B.evaluate((name) => { const c = [...document.querySelectorAll(".board-card")].find((e) => e.querySelector(".board-card-title")?.textContent.trim() === name); c?.querySelector(".board-more")?.click(); return !!c; }, MEAL);
        if (on) { await sleep(400); await B.evaluate(() => [...document.querySelectorAll(".board-menu button")].find((e) => /^Remove/.test(e.textContent.trim()))?.click()); await sleep(2500); }
        if (!(await B.$(".meals-feeder.open"))) await B.evaluate(() => (document.querySelector('.plan-ctl .hdr-action[aria-label="Add a meal to this week"]') || document.querySelector(".plan-welcome-add"))?.click());
        await lib.waitSel(B, ".meals-feeder.open", { visible: true }); await sleep(600);
        await B.evaluate(() => { const i = document.querySelector(".meals-feeder .item-search-field input"); i.focus(); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(i, ""); i.dispatchEvent(new Event("input", { bubbles: true })); });
        await B.type(".meals-feeder .item-search-field input", MEAL, { delay: 10 }); await sleep(500);
        await B.evaluate((name) => [...document.querySelectorAll(".meals-feeder .lib-gcard, .meals-feeder .lib-row")].find((e) => (e.querySelector(".lib-gname, .lib-rname")?.textContent || "") === name)?.querySelector(".lib-gbody, .lib-rbody")?.click(), MEAL);
        await lib.waitSel(B, ".rv-edit", { visible: true }); await B.evaluate(() => document.querySelector(".rv-edit").click()); await sleep(900);
        await B.evaluate(() => [...document.querySelectorAll(".modal button")].find((e) => /^Delete meal$/.test(e.textContent.trim()))?.click()); await sleep(400);
        await B.evaluate(() => [...document.querySelectorAll(".modal button")].find((e) => /Yes, delete meal/.test(e.textContent))?.click()); await sleep(2500);
      } catch (e) { log(`tidy meal: ${e.message}`); await B.screenshot({ path: require("path").join(lib.OUT, "idle-tidy.png") }).catch(() => {}); }
    }
    const live = await rest("GET", `meals?select=id&household_id=eq.${HH}&deleted_at=is.null`);
    const lr = await rest("GET", `list_items?select=id&household_id=eq.${HH}&quantity=gt.0&status=neq.bought&deleted_at=is.null`);
    check("tidied: no live meal, nothing on the list", live.length === 0 && lr.length === 0, `meals ${live.length} · list ${lr.length}`);
    for (const p of tabs) await p.close().catch(() => {});
  }
  log(`${checks - fails}/${checks} ${fails ? "FAIL" : "ALL PASS"}`);
  b.disconnect();
})().catch((e) => { console.error(e); process.exit(1); });
