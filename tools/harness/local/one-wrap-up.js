// one-wrap-up.js — ONE WRAP-UP (SPEC_one_wrap_up + Amendment 1, 2026-12-24): the trip ends at the tap, and one tap
// closes one trip, whatever the network does. The List is read on EVERY FRAME (requestAnimationFrame), so an item that
// comes back for one frame fails. Faults are put in at the browser (CDP Fetch): a request held, failed, refused, or
// done by the server with its answer dropped. A partner is played over REST (the same dev account; a real second
// person is others.js). Phone view, signed in; a build with one add and Events on; local or `remote`.
//   OP_CASE=a,b runs those cases, a name twice runs it twice.
//   OP_SET=taps     normal · slow (1.5 s a request) · the last check held 9 s · two taps · one carried · history hangs
//   OP_SET=retries  close_cycle's answer dropped (all bought / one carried / carried then bought) · archive's answer
//                   dropped · the server refuses
//   OP_SET=places   switch at once and stay (with a held check) · leave the app and reopen · offline, a partner wraps
//                   first · not carried, a partner adds one more · sign out at once (the tap is the app's own; Clerk's
//                   signOut is a stand-in, so the walk stays signed in)
//   OP_SET=adds     add a finished item back at once · add something new and check it off · a held add that fails ·
//                   a meal with a finished ingredient · From All with an event (its close fails once) · calm "All set."
//   OP_SET=pill     from an event's own pill (Dan 2026-12-25): it closes that event's trip and leaves the home's list
//                   exactly as it was, what's still to get and what's in the cart · with things left on the event's list ·
//                   offline, then the home's own Wrap up before the signal is back · from Home's pill, the event stays
//   OP_SET=partner  someone else wraps up while I'm on a trip (Dan 2026-12-25): my trip ends with that list and what I add
//                   next isn't "added here" · I was offline: checks from before go on the old trip, ones after start a new
//                   one · their Wrap up was tapped before my trip began and arrives later: my trip goes on
// Each case: one record and one close for the trip, wrapped_at = the tap, the count and total as the List had them.
// Run it after a reset, under the lock: OP_SET=taps OP_HOUSE="Harness A" node local/one-wrap-up.js [remote]
const lib = require("../lib.js");
const { restFor } = require("./rest.js");
const REMOTE = process.argv[2] === "remote";
const BASE = REMOTE ? (process.env.OP_BASE_URL || lib.DEV_URL) : require("./use-local.js").LOCAL_URL;
const HOUSE = process.env.OP_HOUSE || "Harness B";
const SET = process.env.OP_SET || "taps";
const ONLY = process.env.OP_CASE ? process.env.OP_CASE.split(",") : null;
const { sleep, log, connect, firstPage } = lib;
const nav = require("../oneadd-nav.js");

let checks = 0, fails = 0;
const check = (name, ok, detail = "") => { checks++; if (!ok) fails++; log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`); };
const waitFor = async (fn, ms = 8000, step = 150) => { const t0 = Date.now(); let v; while (Date.now() - t0 < ms) { v = await fn(); if (v) return v; await sleep(step); } return v; };
const cents = (n) => Math.round(Number(n) * 100);
const plus = (d) => { const t = new Date(); t.setDate(t.getDate() + d); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`; };

(async () => {
  const b = await connect(); const p = await firstPage(b);
  await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const go = async (hash = "shop") => { await p.goto(`${BASE}?ow=${Date.now()}#/${hash}`, { waitUntil: "domcontentloaded" }); await p.waitForSelector(hash === "shop" ? ".list-item, .list-guide, .list-set, .empty-state, .all-done" : ".app-root", { timeout: 30000 }).catch(() => {}); await sleep(900); };
  await go();
  const { rest, rpc } = restFor(p);
  const HH = (await rest("GET", `households?select=id&name=eq.${encodeURIComponent(HOUSE)}&deleted_at=is.null`))[0]?.id;
  if (!HH) { log(`FAIL  no household "${HOUSE}"`); process.exit(1); }
  const me = await rpc("get_current_user_id", {});
  const PRICE = { Carrots: 2.49, Apples: 4.99, Eggs: 3.29, Bread: 2.5, Milk: 3.19, Rice: 1.99 };
  const names = Object.keys(PRICE); const cid = {};
  (await rest("GET", `catalog_items?select=id,name&is_global=eq.true&deleted_at=is.null&name=in.(${names.map((n) => `"${n}"`).join(",")})`)).forEach((r) => { cid[r.name] = cid[r.name] || r.id; });
  const nameOf = Object.fromEntries(Object.entries(cid).map(([n, c]) => [c, n]));
  const prices0 = await p.evaluate(() => localStorage.getItem("op_showPrices"));
  await p.evaluate(() => localStorage.setItem("op_showPrices", "true"));

  // ── the network's faults ──
  const cdp = await p.createCDPSession(); await cdp.send("Network.enable");
  let rules = []; const seen = [];
  await cdp.send("Fetch.enable", { patterns: [{ urlPattern: "*/rest/v1/*", requestStage: "Request" }, { urlPattern: "*/rest/v1/*", requestStage: "Response" }] });
  cdp.on("Fetch.requestPaused", async (e) => {
    const m = e.request.method, u = e.request.url.split("/rest/v1/")[1] || "", resp = e.responseStatusCode !== undefined || e.responseErrorReason !== undefined;
    const go1 = () => cdp.send("Fetch.continueRequest", { requestId: e.requestId }).catch(() => {});
    if (m === "OPTIONS") return go1();
    if (!resp && /^rpc\/(close_cycle|archive_trip_items|record_trip|adjust_list_item_quantity|add_meal_to_list)/.test(u)) seen.push({ at: Date.now(), u: u.split("?")[0], body: e.request.postData });
    const r = rules.find((x) => x.n > 0 && x.m === m && x.u.test(u) && !!x.drop === resp && (!x.body || x.body.test(e.request.postData || "")));
    if (!r) return go1();
    r.n--; r.hits = (r.hits || 0) + 1; r.at = Date.now();
    if (r.then) await r.then();
    if (r.drop || r.fail) return cdp.send("Fetch.failRequest", { requestId: e.requestId, errorReason: "ConnectionReset" }).catch(() => {});
    if (r.refuse) return cdp.send("Fetch.fulfillRequest", { requestId: e.requestId, responseCode: 400, responseHeaders: [{ name: "Access-Control-Allow-Origin", value: "*" }, { name: "Content-Type", value: "application/json" }], body: Buffer.from(JSON.stringify({ code: "22023", message: "refused by the walk" })).toString("base64") }).catch(() => {});
    await sleep(r.hold || 0); return go1();
  });
  const net = (latency, offline = false) => cdp.send("Network.emulateNetworkConditions", { offline, latency, downloadThroughput: -1, uploadThroughput: -1 });

  // ── the list, by REST and on screen ──
  const wipe = async () => { rules = []; await net(0); await rest("PATCH", `list_items?household_id=eq.${HH}&deleted_at=is.null`, { deleted_at: new Date().toISOString() }); await rest("PATCH", `shopping_sessions?household_id=eq.${HH}&user_id=eq.${me}&ended_at=is.null`, { ended_at: new Date().toISOString() });
    for (const c of await rest("GET", `provision_cycles?select=id&household_id=eq.${HH}&closed_at=is.null&deleted_at=is.null`)) await rpc("close_cycle", { p_cycle_id: c.id, p_roll_item_ids: [] }); };
  const put = async (name, qty = 1, place = HH) => { await rpc("adjust_list_item_quantity", { p_household_id: place, p_catalog_item_id: cid[name], p_delta: qty, p_price_per_unit: null }); await rest("PATCH", `list_items?household_id=eq.${place}&catalog_item_id=eq.${cid[name]}`, { price_per_unit: PRICE[name] }); };
  const live = async (place = HH) => Object.fromEntries((await rest("GET", `list_items?select=catalog_item_id,quantity,status&household_id=eq.${place}&deleted_at=is.null`)).map((r) => [nameOf[r.catalog_item_id] || r.catalog_item_id, `${r.quantity}${r.status === "bought" ? "x" : ""}`]));
  const cyclesClosed = (since, place = HH) => rest("GET", `provision_cycles?select=id,closed_at&household_id=eq.${place}&closed_at=gte.${encodeURIComponent(new Date(since).toISOString())}`);
  const recs = (since, place = HH) => rest("GET", `trip_records?select=cycle_id,session_id,wrapped_at,cart_items,cart_total&household_id=eq.${place}&created_at=gte.${encodeURIComponent(new Date(since).toISOString())}`);
  const dismiss = async () => { for (let i = 0; i < 2; i++) { const t = await lib.clickText(p, /^(Skip|Not now)\b/).catch(() => null); if (!t) break; await sleep(300); } };
  const tick = (name) => p.evaluate((n) => { const r = [...document.querySelectorAll(".list-item")].find((x) => (x.querySelector(".li-name")?.textContent || "").trim().startsWith(n)); const c = r && r.querySelector('.shop-check[aria-checked="false"]'); if (c) c.click(); return !!c; }, name);
  const onScreen = () => p.evaluate(() => [...document.querySelectorAll(".list-item")].map((r) => (r.querySelector(".li-name")?.firstChild?.textContent || "?").trim()));
  // Every frame: which rows are drawn, and the first moment "Trip wrapped" / "All set." / an error showed.
  const film = () => p.evaluate(() => {
    window.__film = { frames: [], toast: null, calm: [], err: null, n: 0 }; const F = window.__film; let last = null;
    const look = () => { if (window.__film !== F) return; F.n++;
      const rows = [...document.querySelectorAll(".list-item")].map((r) => (r.querySelector(".li-name")?.firstChild?.textContent || "?").trim()).sort().join("|");
      if (rows !== last) { last = rows; F.frames.push([Date.now(), rows]); }
      const t = document.body.textContent;
      if (!F.toast && t.includes("Trip wrapped")) F.toast = Date.now();
      const c = document.querySelector(".calm-list"), cs = c ? `${c.getAttribute("data-state")}: ${c.querySelector(".calm-title")?.textContent || ""}` : null;
      if (cs !== (F.calm.length ? F.calm[F.calm.length - 1][1] : null)) F.calm.push([Date.now(), cs]);
      if (!F.err && /Could not wrap up|Could not add/.test(t)) F.err = (t.match(/Could not (?:wrap up|add)[^.]{0,60}/) || [""])[0];
      requestAnimationFrame(look); }; requestAnimationFrame(look);
  });
  const cut = () => p.evaluate(() => window.__film);
  // Frames after the tap in which a finished item is drawn, once it had gone.
  const back = (F, tap, finished) => { const out = []; for (const n of finished) { let gone = false; for (const [t, rows] of F.frames) { if (t < tap) continue; const has = rows.split("|").includes(n); if (!has) gone = true; else if (gone) out.push(`${n} +${((t - tap) / 1000).toFixed(2)}s`); } if (!gone && F.frames[F.frames.length - 1][1].split("|").includes(n)) out.push(`${n} never left`); } return out; };
  const start = async (items, { check: first = [], filter = "home" } = {}) => { await wipe(); for (const [n, q] of items) await put(n, q); await go(); await p.evaluate((f) => document.querySelector(`.op-list-filter button[data-filter="${f}"]`)?.click(), filter); await waitFor(async () => (await onScreen()).length >= items.length, 12000);
    for (const n of first) { await tick(n); await waitFor(async () => (await live())[n]?.endsWith("x"), 8000); await dismiss(); } await sleep(first.length ? 1200 : 300); await dismiss(); };
  const tapDone = async () => { const ok = await waitFor(() => p.evaluate(() => { const e = document.querySelector(".all-done-btn"); return !!e && !e.disabled; }), 12000, 40); if (!ok) throw new Error("no All done button"); return p.evaluate(() => { const t = Date.now(); document.querySelector(".all-done-btn").click(); return t; }); };
  const tapBar = async (carry) => { await waitFor(() => p.$(".wrapbar"), 8000); await p.evaluate(() => document.querySelector(".wrapbar").click()); await waitFor(() => p.$('[aria-label="Wrap up this trip"]'), 5000); if (!carry) { await lib.clickText(p, /^Clear all/i).catch(() => null); await sleep(200); }
    return p.evaluate(() => { const t = Date.now(); const bs = [...document.querySelectorAll('[aria-label="Wrap up this trip"] button')]; bs[bs.length - 1].click(); return t; }); };
  const landed = async (since, n = 1, ms = 30000, place = HH) => { await waitFor(async () => (await cyclesClosed(since, place)).length >= n && !(await waiting(place)), ms, 400); await sleep(2600); };
  const waiting = (place = HH) => p.evaluate((h) => Object.keys(localStorage).some((k) => k.startsWith("op_wrap_queue:") && k.endsWith(h)), place).catch(() => false);
  const verdict = async (label, tap, { items, total, closes = 1, place = HH }) => { const c = await cyclesClosed(tap - 1500, place), r = await recs(tap - 1500, place);
    const ok = c.length === closes && r.length === 1 && r[0].cart_items === items && cents(r[0].cart_total) === cents(total) && Math.abs(Date.parse(r[0].wrapped_at) - tap) < 1500;
    check(`${label}: one record (${items} items, ${total}, at the tap) and one close`, ok, JSON.stringify({ closes: c.length, records: r.map((x) => [x.cart_items, x.cart_total, Date.parse(x.wrapped_at) - tap]) })); return r[0]; };
  const run = async (name, fn) => { const t = Date.now(); try { await fn(); } catch (e) { check(`${name}: ran to the end`, false, e.message); await p.screenshot({ path: require("path").join(lib.OUT, `one-wrap-up-${name}.png`) }).catch(() => {}); } finally { rules = []; await net(0); log(`      ${name} ${((Date.now() - t) / 1000).toFixed(0)} s`); } };

  const CASES = {
    taps: {
      normal: async () => { await start([["Carrots", 1], ["Apples", 2]], { check: ["Carrots"] }); await film(); await tick("Apples"); const tap = await tapDone(); await landed(tap - 1500); const F = await cut();
        check("normal: no finished item reappears in any frame", !back(F, tap, ["Carrots", "Apples"]).length, back(F, tap, ["Carrots", "Apples"]).join(", ") || `${F.n} frames`);
        check("normal: \"Trip wrapped\" within 0.3 s", !!F.toast && F.toast - tap <= 300, `${F.toast ? F.toast - tap : "never"} ms`); await verdict("normal", tap, { items: 2, total: 12.47 }); },
      slow: async () => { await start([["Carrots", 1], ["Apples", 2]], { check: ["Carrots"] }); await tick("Apples"); await waitFor(async () => (await live()).Apples === "2x"); await net(1500); await film(); const tap = await tapDone(); await sleep(1200); await p.evaluate(() => document.querySelector(".all-done-btn")?.click()); await landed(tap - 1500); const F = await cut();
        check("slow, tapped twice: no finished item reappears in any frame", !back(F, tap, ["Carrots", "Apples"]).length, back(F, tap, ["Carrots", "Apples"]).join(", ") || `${F.n} frames`);
        check("slow: \"Trip wrapped\" within 0.3 s", !!F.toast && F.toast - tap <= 300, `${F.toast ? F.toast - tap : "never"} ms`); await verdict("slow, tapped twice", tap, { items: 2, total: 12.47 }); },
      held: async () => { await start([["Carrots", 1], ["Apples", 2]], { check: ["Carrots"] }); rules = [{ m: "PATCH", u: /^list_items/, n: 1, hold: 9000 }]; await film(); await tick("Apples"); const tap = await tapDone(); await landed(tap - 1500, 1, 40000); const F = await cut();
        check("last check held 9 s: no finished item reappears in any frame", !back(F, tap, ["Carrots", "Apples"]).length, back(F, tap, ["Carrots", "Apples"]).join(", ") || `${F.n} frames`); await verdict("last check held 9 s, counted", tap, { items: 2, total: 12.47 }); },
      heldfails: async () => { await start([["Carrots", 1], ["Apples", 2]], { check: ["Carrots"] }); rules = [{ m: "PATCH", u: /^list_items/, n: 1, hold: 0, then: () => sleep(3000), fail: true }]; await film(); await tick("Apples"); const tap = await tapDone(); await landed(tap - 1500, 1, 40000); const F = await cut();
        check("last check fails after 3 s: no finished item reappears in any frame", !back(F, tap, ["Carrots", "Apples"]).length, back(F, tap, ["Carrots", "Apples"]).join(", ") || `${F.n} frames`); await verdict("last check fails once, still counted", tap, { items: 2, total: 12.47 }); },
      carried: async () => { await start([["Carrots", 1], ["Apples", 2], ["Eggs", 1]], { check: ["Carrots", "Apples"] }); await film(); const tap = await tapBar(true); await landed(tap - 1500); const F = await cut();
        const gap = F.frames.filter(([t, r]) => t >= tap && !r.split("|").includes("Eggs")); check("carried: Eggs stays on screen in every frame, the rest never come back", !gap.length && !back(F, tap, ["Carrots", "Apples"]).length, JSON.stringify(F.frames.map(([t, r]) => [t - tap, r])));
        await verdict("carried", tap, { items: 2, total: 12.47 }); check("carried: Eggs on the next trip", JSON.stringify(await live()) === '{"Eggs":"1"}', JSON.stringify(await live())); },
      history: async () => { await start([["Carrots", 1], ["Apples", 2]], { check: ["Carrots"] }); rules = [{ m: "POST", u: /^list_item_events/, n: 1, hold: 60000 }]; await tick("Apples"); const tap = await tapDone(); await landed(tap - 1500, 1, 20000); await verdict("the history entry hangs: the trip still closes", tap, { items: 2, total: 12.47 }); },
    },
    retries: {
      closebought: async () => { await start([["Carrots", 1], ["Apples", 2]], { check: ["Carrots", "Apples"] }); rules = [{ m: "POST", u: /^rpc\/close_cycle/, n: 1, drop: true }]; await film(); const tap = await tapDone(); await landed(tap - 1500); await sleep(3000); const F = await cut(); check("close answer lost, all bought: the fault happened, nothing said \"Could not\"", rules[0].hits === 1 && !F.err, F.err || ""); await verdict("close answer lost, all bought", tap, { items: 2, total: 12.47 }); },
      // The last check's first send fails, so the Wrap up is finished in the background: the path that closed two trips (Step 0).
      closecarried: async () => { let lost = 0; await start([["Carrots", 1], ["Eggs", 1]]); rules = [{ m: "PATCH", u: /^list_items/, n: 1, fail: true }]; await tick("Carrots"); await sleep(400); rules = [{ m: "POST", u: /^rpc\/close_cycle/, n: 1, drop: true, then: () => { lost = 1; } }]; const tap = await tapBar(true); await landed(tap - 1500); await sleep(6000); await verdict("close answer lost, one carried", tap, { items: 1, total: 2.49 }); check("close answer lost, one carried: the fault happened", rules[0].hits === 1 || lost === 1); check("close answer lost, one carried: Eggs still on the list", (await live()).Eggs === "1", JSON.stringify(await live())); },
      closebuy: async () => { await start([["Carrots", 1], ["Eggs", 1]]); rules = [{ m: "PATCH", u: /^list_items/, n: 1, fail: true }]; await tick("Carrots"); await sleep(400); rules = [{ m: "POST", u: /^rpc\/close_cycle/, n: 1, drop: true, then: () => rest("PATCH", `list_items?household_id=eq.${HH}&status=eq.pending&deleted_at=is.null`, { status: "bought", status_changed_at: new Date().toISOString() }) }]; const tap = await tapBar(true); await landed(tap - 1500); await sleep(6000); await verdict("close answer lost, carried then bought before the retry", tap, { items: 1, total: 2.49 }); check("…the next trip untouched: Eggs still in its cart", (await live()).Eggs === "1x", JSON.stringify(await live())); },
      archive: async () => { await start([["Carrots", 1], ["Apples", 2]], { check: ["Carrots", "Apples"] }); rules = [{ m: "POST", u: /^rpc\/archive_trip_items/, n: 1, drop: true }]; const tap = await tapDone(); await landed(tap - 1500); await verdict("archive answer lost: the full count", tap, { items: 2, total: 12.47 }); },
      refused: async () => { await start([["Carrots", 1], ["Apples", 2]], { check: ["Carrots", "Apples"] }); rules = [{ m: "POST", u: /^rpc\/archive_trip_items/, n: 9, refuse: true }]; await film(); const tap = await tapDone(); const F = await waitFor(async () => { const f = await cut(); return f.err ? f : null; }, 15000); await sleep(3000); check("refused: \"Could not wrap up trip\" and the list back as the server has it", !!F && /Could not wrap up/.test(F.err) && !!(await p.$(".all-done-btn")) && JSON.stringify(Object.entries(await live()).sort()) === '[["Apples","2x"],["Carrots","1x"]]' && (await cyclesClosed(tap - 1500)).length === 0, JSON.stringify({ err: F?.err, allDone: !!(await p.$(".all-done-btn")), live: await live() })); },
    },
    places: {
      switch: async () => { const other = await rpc("create_event", { p_name: "Other place", p_starts_on: plus(20), p_ends_on: plus(20), p_host_household_id: null });
        try { await put("Rice", 1, other); await start([["Carrots", 1], ["Apples", 2]], { check: ["Carrots"] }); rules = [{ m: "PATCH", u: /^list_items/, n: 1, hold: 5000 }]; await tick("Apples"); const tap = await tapDone();
          await p.evaluate((id) => { const el = document.querySelector(".app-root"); let f = el[Object.keys(el).find((k) => k.startsWith("__reactFiber"))]; while (f) { const v = f.memoizedProps && f.memoizedProps.value; if (v && v.switchHousehold) { v.switchHousehold(id); return; } f = f.return; } throw new Error("no switchHousehold"); }, other);
          await waitFor(async () => (await onScreen()).join() === "Rice", 15000); await film(); await landed(tap - 1500, 1, 40000); const F = await cut();
          await verdict("switch at once: the first place closes, the held check counted", tap, { items: 2, total: 12.47 }); check("switch at once: the open place's list doesn't move", F.frames.every(([, r]) => r === "Rice") && (await live(other)).Rice === "1" && !F.err, JSON.stringify({ frames: F.frames.length, err: F.err }));
          check("switch at once: the open place's trip is still open", (await cyclesClosed(tap - 1500, other)).length === 0);
        } finally { await rpc("delete_household", { p_household_id: other }).catch((e) => log(`NOTE  other place: ${e.message}`)); await sleep(2500); } },
      reopen: async () => { await start([["Carrots", 1], ["Apples", 2]], { check: ["Carrots"] }); rules = [{ m: "PATCH", u: /^list_items/, n: 1, hold: 20000 }]; await tick("Apples"); const tap = await tapDone(); await sleep(500); await p.goto("about:blank"); rules = []; await sleep(1500); await go(); await landed(tap - 1500, 1, 30000); await verdict("reopened: it finishes, both checks counted", tap, { items: 2, total: 12.47 }); },
      partnerfirst: async () => { await start([["Carrots", 1], ["Apples", 2], ["Eggs", 1]], { check: [] }); await net(0, true); await sleep(500); await tick("Carrots"); await sleep(900); await tick("Apples"); await sleep(1200); const tap = await tapBar(true); await sleep(1500);
        const c = (await rest("GET", `provision_cycles?select=id&household_id=eq.${HH}&closed_at=is.null`))[0], pend = (await rest("GET", `list_items?select=id&household_id=eq.${HH}&deleted_at=is.null`)).map((r) => r.id); await rpc("archive_trip_items", { p_household_id: HH, p_keep_item_ids: pend }); await rpc("close_cycle", { p_cycle_id: c.id, p_roll_item_ids: pend }); await put("Bread", 1);
        await net(0); await landed(tap - 1500, 2); const l = await live(); check("offline, a partner wraps first: my checked items leave, Eggs and the partner's Bread stay", !l.Carrots && !l.Apples && l.Eggs === "1" && l.Bread === "1", JSON.stringify(l)); },
      notcarried: async () => { await start([["Carrots", 1], ["Milk", 1], ["Rice", 1]], { check: ["Carrots"] }); rules = [{ m: "POST", u: /^rpc\/record_trip/, n: 1, hold: 0, then: () => {} }]; await net(0, true); await sleep(400); const tap = await tapBar(false); await sleep(600); await put("Milk", 1); await net(0); await landed(tap - 1500); const l = await live(); check("not carried, a partner adds one more: Milk stays at the partner's 2, Rice goes", l.Milk === "2" && !l.Rice && !l.Carrots, JSON.stringify(l)); await verdict("not carried", tap, { items: 1, total: 2.49 }); },
      signout: async () => {
        const out = async (label, { hold = 0, wrap = true }) => { await start([["Carrots", 1], ["Apples", 2]], { check: ["Carrots", "Apples"] }); if (hold) rules = [{ m: "PATCH", u: /^shopping_sessions/, n: 9, hold }, { m: "POST", u: /^rpc\//, n: 99, hold }]; else await net(200);
          await p.evaluate(() => { window.__out = null; window.Clerk.signOut = async (cb) => { window.__out = { at: Date.now(), left: Object.keys(localStorage).filter((k) => /^op_(check_queue|wrap_queue|held_adds|ask_queue|event_checks|list_cache)/.test(k)) }; if (typeof cb === "function") cb(); }; });
          const tap = wrap ? await tapDone() : Date.now(); await p.evaluate(() => document.querySelector('button[aria-label="Open profile"]').click()); await waitFor(() => lib.clickText ? p.evaluate(() => [...document.querySelectorAll('[aria-label="Account and preferences"] *')].some((e) => e.textContent.trim() === "Sign out")) : true, 4000, 50); await sleep(300);
          const at = await p.evaluate(() => { const b = [...document.querySelectorAll('[aria-label="Account and preferences"] *')].filter((e) => e.textContent.trim() === "Sign out").pop(); const t = Date.now(); b.click(); return t; });
          const o = await waitFor(() => p.evaluate(() => window.__out), 8000, 50); return { tap, ms: o ? o.at - at : null, left: o ? o.left : null, label }; };
        const a = await out("answering", {}); await sleep(1500); check("sign out at once: it waits for the Wrap up (under 3.3 s), then clears this phone", a.ms !== null && a.ms < 3300 && !a.left.length, JSON.stringify(a)); await verdict("sign out at once: the trip closed", a.tap, { items: 2, total: 12.47 });
        const n = await out("nothing waiting", { wrap: false }); check("nothing waiting: Sign out is as quick as before", n.ms !== null && n.ms < 400 && !n.left.length, JSON.stringify(n));
        const h = await out("server silent", { hold: 9000 }); check("the server silent: signed out after 3 s, the phone cleared", h.ms >= 2800 && h.ms < 3600 && !h.left.length, JSON.stringify(h)); rules = []; await sleep(7000); },
    },
    adds: {
      addback: async () => { await start([["Carrots", 1], ["Apples", 2]], { check: ["Carrots", "Apples"] }); await net(700); await film(); const tap = await tapDone(); await sleep(150); const added = await addByName("Apples"); await sleep(500); const early = await onScreen(); await landed(tap - 1500); await waitFor(async () => (await live()).Apples === "1", 8000); await sleep(2500); const F = await cut();
        check("add a finished item back at once: it shows at once with the quantity just added", early.includes("Apples") && added - tap < 1500, JSON.stringify({ early })); const from = F.frames.findIndex(([t, r]) => t > tap && r === "Apples"); check("…and stays in every frame", from >= 0 && F.frames.slice(from).every(([, r]) => r.split("|").includes("Apples")), JSON.stringify(F.frames.map(([t, r]) => [t - tap, r])));
        await verdict("add back", tap, { items: 2, total: 12.47 }); await net(0); await go(); await sleep(1000); check("…and is there after a reload, at 1", (await live()).Apples === "1" && (await onScreen()).includes("Apples"), JSON.stringify(await live())); },
      addnew: async () => { await start([["Carrots", 1]], { check: ["Carrots"] }); await net(700); await film(); const tap = await tapDone(); await sleep(150); await addByName("Bread"); const shown = await waitFor(async () => (await onScreen()).includes("Bread"), 12000); const at = Date.now() - tap; await waitFor(async () => { await tick("Bread"); await sleep(120); return !(await onScreen()).includes("Bread"); }, 8000); await landed(tap - 1500); await waitFor(async () => (await live()).Bread === "1x", 10000); await verdict("add something new and check it off", tap, { items: 1, total: 2.49 }); check("…it shows while the Wrap up is still on its way", shown && at < 4500, `${at} ms`); check("…both belong to the next trip: Bread in the cart, its trip open", (await live()).Bread === "1x", JSON.stringify(await live())); },
      addfails: async () => { await start([["Carrots", 1], ["Apples", 2]], { check: ["Carrots", "Apples"] }); await net(500); await film(); const tap = await tapDone(); await sleep(150); rules = [{ m: "POST", u: /^rpc\/adjust_list_item_quantity/, n: 9, fail: true }]; await addByName("Apples"); await landed(tap - 1500); await sleep(2500); const F = await cut(); const sent = seen.filter((s) => s.at > tap && /adjust/.test(s.u)).length; check("a held add that fails: sent once, off the list, with a message", sent === 1 && /Could not add/.test(F.err || "") && !(await onScreen()).includes("Apples"), JSON.stringify({ sent, err: F.err, rows: await onScreen() })); },
      meal: async () => { let meal = null;
        try { await wipe(); meal = (await rest("POST", "meals", { household_id: HH, name: "Walk crumble", base_servings: 1, created_by: me }))[0]; for (const n of ["Apples", "Rice"]) await rest("POST", "meal_ingredients", { meal_id: meal.id, catalog_item_id: cid[n], quantity_per_serving: 1 });
          await start([["Carrots", 1], ["Apples", 2]], { check: ["Carrots", "Apples"] }); await p.evaluate(() => { window.location.hash = "#/plan"; }); await sleep(2500); await p.evaluate(() => { window.location.hash = "#/shop"; }); await waitFor(() => p.$(".all-done-btn"), 8000); await sleep(1200); await net(700); const tap = await tapDone(); await p.evaluate(() => { window.location.hash = "#/home"; });
          const added = await waitFor(() => p.evaluate((id) => { const el = document.querySelector(".app-root"); let f = el[Object.keys(el).find((k) => k.startsWith("__reactFiber"))]; while (f.return) f = f.return; const st = [f]; while (st.length) { const x = st.pop(), pr = x.memoizedProps; const fn = pr && pr.deck && pr.deck.onLockIn; if (typeof fn === "function") { fn(id); return true; } if (x.sibling) st.push(x.sibling); if (x.child) st.push(x.child); } return false; }, meal.id), 6000);
          await landed(tap - 1500); await waitFor(async () => (await live()).Rice, 10000); await sleep(2500); const sent = seen.filter((s) => s.at > tap && /add_meal|close_cycle/.test(s.u)).map((s) => s.u.slice(4)); await verdict("a meal with a finished ingredient", tap, { items: 2, total: 12.47 });
          check("…goes once, whole, after the trip closed: Apples 1 and Rice 1", sent.join() === "close_cycle,add_meal_to_list" && JSON.stringify(Object.entries(await live()).sort()) === '[["Apples","1"],["Rice","1"]]', JSON.stringify({ added, sent, live: await live() }));
        } finally { await net(0); if (meal) await rest("PATCH", `meals?id=eq.${meal.id}`, { deleted_at: new Date().toISOString() }).catch(() => {}); } },
      all: async () => { const ev = await rpc("create_event", { p_name: "Walk dinner", p_starts_on: plus(5), p_ends_on: plus(5), p_host_household_id: HH }); const ev2 = await rpc("create_event", { p_name: "Untouched", p_starts_on: plus(9), p_ends_on: plus(9), p_host_household_id: HH });
        try { await wipe(); await put("Milk", 1); await put("Bread", 1, ev); await put("Rice", 1, ev2); await go(); await p.evaluate(() => document.querySelector('.op-list-filter button[data-filter="all"]')?.click()); await waitFor(async () => (await onScreen()).length >= 3, 12000); for (const n of ["Milk", "Bread"]) { await tick(n); await sleep(1500); await dismiss(); }
          let closes = 0; rules = [{ m: "POST", u: /^rpc\/archive_trip_items/, n: 1, fail: true, body: new RegExp(ev) }]; await film(); const tap = await tapBar(true); await landed(tap - 1500, 1, 30000, ev); const F = await cut(); closes = (await cyclesClosed(tap - 1500)).length;
          const h = await verdict("All: the home", tap, { items: 1, total: 3.19 }), e = await verdict("All: the event, whose close failed once", tap, { items: 1, total: 2.5, place: ev }); check("All: both share my session, the home closed once, the untouched event left alone", !!h?.session_id && h.session_id === e?.session_id && closes === 1 && (await cyclesClosed(tap - 1500, ev2)).length === 0 && (await live(ev2)).Rice === "1", JSON.stringify({ same: h?.session_id === e?.session_id, closes })); check("All: no finished item reappears in any frame", !back(F, tap, ["Milk", "Bread"]).length, back(F, tap, ["Milk", "Bread"]).join(", "));
        } finally { for (const id of [ev, ev2]) await rpc("delete_household", { p_household_id: id }).catch(() => {}); } },
      calm: async () => { await start([["Carrots", 1], ["Apples", 2]], { check: ["Carrots", "Apples"] }); const calm = await p.evaluate(() => /:on$/.test(document.querySelector("[data-op-calm-home]")?.getAttribute("data-op-calm-home") || "")); if (!calm) { log("NOTE  calm Home is off in this build: the All set. case is skipped"); return; } await net(1200); await film(); const tap = await tapDone(); await p.evaluate(() => { window.location.hash = "#/home"; }); await waitFor(async () => (await cut()).calm.some(([t, c]) => t > tap && c), 6000, 30); const open0 = (await cyclesClosed(tap - 1500)).length === 0; await landed(tap - 1500); const F = await cut(), after = F.calm.filter(([t, c]) => t > tap && c); const line = await p.evaluate(() => document.querySelector(".calm-shopped")?.textContent || ""); check("calm Home during a slow wrap-up: \"All set. / Shopped today.\", never \"Let's build our list.\"", open0 && after.length > 0 && after.every(([, c]) => c === "shopped: All set.") && /Shopped today/.test(line), JSON.stringify({ open0, calm: F.calm.map(([t, c]) => [t - tap, c]), line })); },
    },
    partner: {
      wrapped: async () => { await start([["Carrots", 1], ["Apples", 1]], { check: ["Carrots"] }); const s0 = await mine(); check("set-up: a check-off starts my trip", s0.length === 1, JSON.stringify(s0));
        const at = new Date().toISOString(); const next = await partnerWraps(at, ["Apples"]);
        const ended = await waitFor(async () => (await sess(s0[0].id)).ended_at, 15000, 500);
        check("a partner wraps up: my trip ends by itself, at their tap", !!ended && Math.abs(Date.parse(ended) - Date.parse(at)) < 1500, `${ended} / ${at}`);
        const t0 = Date.now(); await nav.openFeeder(p, BASE); await p.type(".item-picker .item-search-field input", "Bread", { delay: 12 }); await sleep(600);
        await p.evaluate(() => { const r = [...document.querySelectorAll(".item-picker .pick-row")].find((x) => (x.querySelector(".pick-name")?.innerText || "").replace(/^★\s*/, "").replace(/, on the list$/, "").trim() === "Bread"); (r?.querySelector(".pick-hit") || r)?.click(); });
        await sleep(1500); await nav.closeFeeder(p); await sleep(2500);
        check("…what I add next is on the list with no \"added here\"", (await onScreen()).includes("Bread") && !(await p.$(".added-here-tag")), JSON.stringify({ rows: await onScreen(), tags: await p.evaluate(() => document.querySelectorAll(".added-here-tag").length) }));
        check("…not logged as added in the store, and no trip open", !(await evs(t0)).length && !(await mine()).length, JSON.stringify({ ev: await evs(t0), open: await mine() }));
        await tick("Apples"); const s1 = await waitFor(async () => { const m = await mine(); return m.length ? m : null; }, 12000, 400); await dismiss();
        check("…my next check-off starts a new trip, on the new list", s1?.length === 1 && s1[0].id !== s0[0].id && s1[0].cycle_id === next, JSON.stringify({ s1, next })); },
      offline: async () => { await start([["Carrots", 1], ["Apples", 1], ["Milk", 1]], { check: ["Carrots"] }); const s0 = await mine(); await net(0, true); await sleep(500);
        const t0 = Date.now(); await tick("Apples"); await sleep(1500); const at = new Date().toISOString(); const next = await partnerWraps(at, ["Apples", "Milk"]); await sleep(1500); const t1 = Date.now(); await tick("Milk"); await sleep(1000); await net(0);
        await waitFor(async () => (await evs(t0)).length >= 2, 30000, 500); const e = await evs(t0), old = await sess(s0[0].id), now = await mine(); await dismiss();
        const of = (n) => e.find((x) => x.catalog_item_id === cid[n]);
        check("offline when it was wrapped up: my old trip ended at their tap", Math.abs(Date.parse(old.ended_at) - Date.parse(at)) < 1500, JSON.stringify(old));
        check("…the check from before it is on the old trip", of("Apples")?.session_id === s0[0].id, JSON.stringify(e));
        check("…the check from after it starts one new trip, at that check, on the new list", now.length === 1 && of("Milk")?.session_id === now[0].id && now[0].cycle_id === next && Math.abs(Date.parse(now[0].started_at) - t1) < 1500, JSON.stringify({ now, next, t1: new Date(t1).toISOString() })); },
      late: async () => { await start([["Carrots", 1], ["Apples", 1], ["Milk", 1]]); await sleep(1500); const at = new Date().toISOString(); await sleep(2500); await tick("Carrots"); const s0 = await waitFor(async () => { const m = await mine(); return m.length ? m : null; }, 12000, 400); await dismiss();
        const next = await partnerWraps(at, ["Apples", "Milk"]); const moved = await waitFor(async () => (await sess(s0[0].id)).cycle_id === next, 15000, 500); const s1 = await sess(s0[0].id);
        check("their Wrap up was tapped before my trip began, and arrives later: my trip stays open, on the new list", moved && !s1.ended_at, JSON.stringify({ s1, next }));
        await tick("Apples"); await sleep(3000); const now = await mine(); check("…and my next check-off is on that same trip", now.length === 1 && now[0].id === s0[0].id, JSON.stringify(now)); },
    },
    pill: {
      cart: () => withEvent([["Bread", 1]], async (ev) => { await pick("event"); await tick("Bread"); await shut(); await pick("home"); await film(); await pick("event"); const tap = await tapDone(); await landed(tap - 1500, 1, 30000, ev); await pick("home"); const F = await cut();
        await homeKept("an event's pill, all of it in the cart", tap); await verdict("…the event's trip", tap, { items: 1, total: 2.5, place: ev }); check("…the home's list on screen still has Rice to get", (await onScreen()).includes("Rice") && !F.err, JSON.stringify({ rows: await onScreen(), err: F.err }));
        await go(); await waitFor(async () => (await onScreen()).length, 12000); await pick("home"); check("…and after a reload", (await onScreen()).includes("Rice"), (await onScreen()).join()); }),
      left: () => withEvent([["Bread", 1], ["Eggs", 1]], async (ev) => { await pick("event"); await tick("Bread"); await shut(); const tap = await tapBar(true); await landed(tap - 1500, 1, 30000, ev); await homeKept("an event's pill, Eggs carried forward", tap); await verdict("…the event's trip", tap, { items: 1, total: 2.5, place: ev }); check("…Eggs is on the event's next list", JSON.stringify(await live(ev)) === '{"Eggs":"1"}', JSON.stringify(await live(ev))); }),
      offline: () => withEvent([["Bread", 1]], async (ev) => { await pick("event"); await net(0, true); await sleep(500); await tick("Bread"); await shut(); const tap = await tapDone(); await sleep(1500); await pick("home"); check("offline, an event's pill: the home still shows Rice", (await onScreen()).includes("Rice"), (await onScreen()).join()); await tick("Rice"); await shut(); const tap2 = await tapDone(); await sleep(1200); await net(0); await landed(tap - 1500, 1, 40000, ev); await landed(tap2 - 1500, 1, 40000);
        await verdict("offline, then the home's own: the home's trip", tap2, { items: 2, total: 5.18 }); const c = await cyclesClosed(tap - 1500, ev), r = await recs(tap - 1500, ev); check("…and the event's: one record, one close", c.length === 1 && r.length === 1 && r[0].cart_items === 1, JSON.stringify({ closes: c.length, r })); check("…nothing left behind", JSON.stringify([await live(), await live(ev)]) === "[{},{}]", JSON.stringify([await live(), await live(ev)])); }),
      home: () => withEvent([["Bread", 1]], async (ev) => { await tick("Rice"); await shut(); const tap = await tapDone(); await landed(tap - 1500); await verdict("Home's pill: the home's trip", tap, { items: 2, total: 5.18 }); check("…the event is left alone", (await live(ev)).Bread === "1" && !(await cyclesClosed(tap - 1500, ev)).length, JSON.stringify(await live(ev))); }),
    },
  };
  // Someone else's Wrap up, as an app sends it: the record at their tap, the archive, the close. Never my session (032).
  const mine = () => rest("GET", `shopping_sessions?select=id,cycle_id,started_at&household_id=eq.${HH}&user_id=eq.${me}&ended_at=is.null&deleted_at=is.null`);
  const sess = async (id) => (await rest("GET", `shopping_sessions?select=id,cycle_id,started_at,ended_at&id=eq.${id}`))[0] || {};
  const evs = (since) => rest("GET", `list_item_events?select=event_type,session_id,catalog_item_id&household_id=eq.${HH}&created_at=gte.${encodeURIComponent(new Date(since).toISOString())}`);
  const partnerWraps = async (at, carry) => { const c = (await rest("GET", `provision_cycles?select=id&household_id=eq.${HH}&closed_at=is.null&deleted_at=is.null`))[0].id;
    const keep = (await rest("GET", `list_items?select=id,catalog_item_id&household_id=eq.${HH}&deleted_at=is.null`)).filter((r) => carry.includes(nameOf[r.catalog_item_id])).map((r) => r.id);
    await rpc("record_trip", { p_cycle_id: c, p_session_id: null, p_wrapped_at: at }); await rpc("archive_trip_items", { p_household_id: HH, p_keep_item_ids: keep }); return rpc("close_cycle", { p_cycle_id: c, p_roll_item_ids: keep }); };
  // The home has Rice to get and Milk in the cart; the event has the items given.
  const pick = async (f) => { await p.evaluate((x) => document.querySelector(`.op-list-filter button[data-filter="${x}"]`)?.click(), f); await sleep(700); };
  const shut = async () => { await sleep(1200); await dismiss(); };
  const withEvent = async (items, fn) => { const ev = await rpc("create_event", { p_name: "Walk dinner", p_starts_on: plus(5), p_ends_on: plus(5), p_host_household_id: HH });
    try { await wipe(); await put("Rice", 1); await put("Milk", 1); for (const [n, q] of items) await put(n, q, ev); await go(); await waitFor(() => p.$('.op-list-filter button[data-filter="event"]'), 12000); await pick("home"); await waitFor(async () => (await onScreen()).length >= 2, 12000); await tick("Milk"); await waitFor(async () => (await live()).Milk === "1x"); await shut(); await fn(ev); }
    finally { await net(0); await rpc("delete_household", { p_household_id: ev }).catch((e) => log(`NOTE  the event: ${e.message}`)); } };
  const homeKept = async (label, tap) => { const l = await live(), c = await cyclesClosed(tap - 1500), r = await recs(tap - 1500); check(`${label}: the home's list is exactly as it was, its trip still open, no record of it`, l.Rice === "1" && l.Milk === "1x" && Object.keys(l).length === 2 && !c.length && !r.length, JSON.stringify({ home: l, closes: c.length, records: r.length })); };
  // The add, the way a person makes it: the picker's own row for the item, else the hook's adjustQty through React.
  const addByName = async (name) => { await p.evaluate((n) => { const el = document.querySelector(".app-root"); let f = el[Object.keys(el).find((k) => k.startsWith("__reactFiber"))]; while (f.return) f = f.return; const stack = [f]; while (stack.length) { const x = stack.pop(); const pr = x.memoizedProps; if (pr) { if (pr.feeder && typeof pr.feeder.onStep === "function") { pr.feeder.onStep({ name: n }, 1); return; } } if (x.sibling) stack.push(x.sibling); if (x.child) stack.push(x.child); } throw new Error("no adder on screen"); }, name); return Date.now(); };
  try { for (const name of ONLY || Object.keys(CASES[SET])) await run(name, CASES[SET][name]); }
  catch (e) { check("the walk ran to the end", false, e.message); }
  finally {
    await wipe().catch(() => {}); await p.evaluate((v) => { if (v === null) localStorage.removeItem("op_showPrices"); else localStorage.setItem("op_showPrices", v); }, prices0).catch(() => {});
    log(`one-wrap-up ${SET}: ${checks - fails}/${checks} ${fails ? "FAIL" : "ALL PASS"}`); b.disconnect(); process.exit(fails ? 1 : 0);
  }
})().catch((e) => { console.error(e); process.exit(1); });
