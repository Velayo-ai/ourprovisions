// SYNC ORDER (2026-12-01, one add's prod blockers, A1). The invariant: a pending local change is never overwritten by a
// server snapshot (or a request) older than it. Three parts, on a SLOW network (each request +OP_SYNC_LATENCY ms, 750 kbps):
//   car    Dan's iPhone in a moving car (dev 034489b): add 6 (3, then 3), check off 4, remove the last 2 — one by the
//          List's swipe, one by the feeder's − — with each delete held a further OP_SYNC_DELETE_MS on the wire (a weak
//          signal). Sampled every 50 ms: a removed item NEVER reappears on the List, and All done (Wrap up) shows only
//          once nothing unchecked is left. Then the server: the 2 removed, the 4 bought.
//   late   the shop-burst "Undo all" miss: a check and its Undo while the check is still on the wire, then the check's
//          request arrives AGAIN, late (the walk replays it: an aborted fetch can still reach the server after the write
//          sent in its place). The row ends unchecked, on the server and on screen.
//   revive the qty-burst 4 → 0 → 1 → 5, in the feeder: an item stepped to 0 (removed), then 5 quick taps on + that revive
//          its row (the circle +, then the stepper's +) — every tap counts (Dan, 2026-12-01: never one dropped), the
//          number, sampled every 25 ms, never goes down, and ends at 5 on screen and on the server.
// Flag-on build (one add), signed in; local or `remote`. Phone view. Its own items, all taken off again at the end.
const lib = require("../lib.js");
const nav = require("../oneadd-nav.js");
const { restFor } = require("./rest.js");
const REMOTE = process.argv[2] === "remote";
const BASE = REMOTE ? lib.DEV_URL : require("./use-local.js").LOCAL_URL;
const HOUSE = process.env.OP_WALK_HOUSE || process.env.OP_HOUSE || "Cody Test House";
const LATENCY = Number(process.env.OP_SYNC_LATENCY || 300);
const DELETE_MS = Number(process.env.OP_SYNC_DELETE_MS || 6000);
const PARTS = (process.env.OP_SYNC_PARTS || "car,late,revive").split(",");
const ITEMS = ["Lemons", "Rice", "Pasta", "Butter", "Flour", "Sugar"];   // the car's six, in add order
const LATE = "Coffee", REVIVE = "Garlic";
const { sleep, log, connect, firstPage } = lib;

let checks = 0, fails = 0;
const check = (name, ok, detail = "") => { checks++; if (!ok) fails++; log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`); };

(async () => {
  const b = await connect(); const p = await firstPage(b);
  await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const { rest, rpc } = restFor(p);
  const cdp = await p.target().createCDPSession();
  await cdp.send("Network.enable");
  const slow = (on) => cdp.send("Network.emulateNetworkConditions", on
    ? { offline: false, latency: LATENCY, downloadThroughput: 750 * 128, uploadThroughput: 750 * 128 }
    : { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  const HH = (await rest("GET", `households?select=id&name=eq.${encodeURIComponent(HOUSE)}&deleted_at=is.null`))[0]?.id;
  if (!HH) throw new Error(`no ${HOUSE}`);
  const cidOf = {};
  for (const n of [...ITEMS, LATE, REVIVE]) {
    const r = await rest("GET", `catalog_items?select=id&name=eq.${encodeURIComponent(n)}&is_global=eq.true&deleted_at=is.null`);
    if (!r.length) throw new Error(`no catalog item ${n}`);
    cidOf[n] = r[0].id;
  }
  const offList = async (names) => { for (const n of names) await rpc("remove_list_item", { p_household_id: HH, p_catalog_item_id: cidOf[n] }).catch(() => {}); };
  const serverRow = async (n) => (await rest("GET", `list_items?select=id,status,quantity,status_changed_at&household_id=eq.${HH}&catalog_item_id=eq.${cidOf[n]}&deleted_at=is.null`))[0] || null;
  // On the List, by name: present (not a ghost), checked or not.
  const listState = () => p.evaluate(() => {
    const out = {};
    for (const r of document.querySelectorAll(".list-item:not(.op-ghost)")) {
      const n = r.querySelector(".li-name")?.firstChild?.textContent.trim();
      if (n) out[n] = r.querySelector(".shop-check")?.getAttribute("aria-checked") === "true";
    }
    return out;
  });
  const tapCheck = (n) => p.evaluate((n) => {
    const r = [...document.querySelectorAll(".list-item:not(.op-ghost)")].find((x) => x.querySelector(".li-name")?.firstChild?.textContent.trim() === n);
    const btn = r?.querySelector(".shop-check"); if (!btn) return false; btn.scrollIntoView({ block: "center" }); btn.click(); return true;
  }, n);
  // The List's swipe-to-remove, as a finger (mouse events: the row listens to both): drag 160 px left and let go.
  const swipeRemove = (n) => p.evaluate(async (n) => {
    const s = (ms) => new Promise((r) => setTimeout(r, ms));
    const row = [...document.querySelectorAll(".list-item:not(.op-ghost)")].find((x) => x.querySelector(".li-name")?.firstChild?.textContent.trim() === n);
    if (!row) return "no row";
    row.scrollIntoView({ block: "center" }); await s(200);
    let el = row; while (el && !(el.style && /grab/.test(el.style.cursor))) el = el.parentElement;
    if (!el) return "no swipe";
    const box = el.getBoundingClientRect(); const y = box.top + box.height / 2; const x0 = box.right - 40;
    const ev = (type, x, buttons) => el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, buttons, button: 0 }));
    ev("mousedown", x0, 1);
    for (let i = 1; i <= 8; i++) { ev("mousemove", x0 - i * 20, 1); await s(16); }
    ev("mouseup", x0 - 160, 0);
    return "ok";
  }, n);
  const onList = async () => {
    await p.evaluate(() => { window.location.hash = "#/shop"; }); await sleep(1500);
    await p.evaluate(() => [...document.querySelectorAll(".shop-seg button")].find((x) => x.textContent.trim() === "A–Z")?.click()); await sleep(600);
  };

  try {
    await p.goto(BASE + "#/shop", { waitUntil: "networkidle2" }); await sleep(2500);
    const bundle = await p.evaluate(() => [...document.scripts].map((s) => s.src).find((s) => /main\.[a-z0-9]+\.js/.test(s)) || "");
    log(`bundle ${bundle.replace(/.*\//, "")} · ${HOUSE} · latency ${LATENCY} ms, deletes +${DELETE_MS} ms`);
    if (!(await nav.isOneAdd(p))) throw new Error("not a one-add build (flag off)");
    const hhId = await p.evaluate(() => { try { const k = Object.keys(localStorage).find((x) => x.startsWith("activeHouseholdId:") && x.endsWith(window.Clerk?.user?.id || "")); return k ? localStorage.getItem(k) : null; } catch { return null; } });
    check(`the page is on ${HOUSE}`, hhId === HH, `${hhId} vs ${HH}`);
    await offList([...ITEMS, LATE, REVIVE]);
    await p.reload({ waitUntil: "networkidle2" }); await sleep(3000);

    // ── car ──
    if (PARTS.includes("car")) {
      await slow(true);
      for (const group of [ITEMS.slice(0, 3), ITEMS.slice(3)]) {
        await nav.openFeeder(p, BASE);
        for (const n of group) {
          await p.$eval(".item-picker .item-search-field input", (i) => { i.focus(); i.select(); });
          await p.type(".item-picker .item-search-field input", n, { delay: 10 }); await sleep(700);
          await p.evaluate((n) => { const r = [...document.querySelectorAll(".item-picker .pick-row")].find((x) => (x.querySelector(".pick-name")?.innerText || "").replace(/^★\s*/, "").replace(/, on the list$/, "").trim() === n); (r?.querySelector(".pick-hit") || r)?.click(); }, n);
          await sleep(300);
        }
        await sleep(1500); await nav.closeFeeder(p);
      }
      await onList();
      let st = {}; const t0 = Date.now();
      while (Date.now() - t0 < lib.FUNC_MS) { st = await listState(); if (ITEMS.every((n) => n in st)) break; await sleep(300); }
      check("car: the 6 added items are on the List", ITEMS.every((n) => n in st), JSON.stringify(st));
      for (const n of ITEMS.slice(0, 4)) { await tapCheck(n); await sleep(450); }
      // Every delete held on the wire: the List's swipe (PATCH list_items deleted_at) and the feeder's − to 0 (the RPC).
      await p.setRequestInterception(true);
      const held = [];
      const onReq = (r) => {
        const u = r.url(), body = r.postData() || "";
        const isDelete = (r.method() === "PATCH" && /\/rest\/v1\/list_items\?/.test(u) && /deleted_at/.test(body))
          || (r.method() === "POST" && /\/rpc\/(adjust_list_item_quantity|remove_list_item)/.test(u) && /"p_delta":-|remove_list_item/.test(u + body));
        if (!isDelete) return r.continue().catch(() => {});
        held.push(u.replace(/^.*\/rest\/v1\//, "").replace(/\?.*/, ""));
        setTimeout(() => r.continue().catch(() => {}), DELETE_MS);
      };
      p.on("request", onReq);
      // The sampler: from now, every 50 ms — the removed items on the List, the unchecked count, All done.
      await p.evaluate((watch) => {
        window.__car = { actAt: {}, removedAt: {}, back: [], doneWithUnchecked: [], doneAt: null };
        const t0 = performance.now();
        window.__carAct = (n) => { window.__car.actAt[n] = Math.round(performance.now() - t0); };
        window.__carT = setInterval(() => {
          const c = window.__car; const now = Math.round(performance.now() - t0);
          const rows = {};
          for (const r of document.querySelectorAll(".list-item:not(.op-ghost)")) { const n = r.querySelector(".li-name")?.firstChild?.textContent.trim(); if (n) rows[n] = r.querySelector(".shop-check")?.getAttribute("aria-checked") === "true"; }
          for (const n of watch) { if (c.actAt[n] == null) continue; if (!(n in rows) && c.removedAt[n] == null) c.removedAt[n] = now; if (n in rows && c.removedAt[n] != null) { c.back.push(`${n}@${now}`); if (!c.backHtml) { const el = [...document.querySelectorAll(".list-item:not(.op-ghost)")].find((r) => r.querySelector(".li-name")?.firstChild?.textContent.trim() === n); c.backHtml = el ? `${el.parentElement?.className} > ${el.outerHTML.slice(0, 300)}` : null; } } }
          const done = !!document.querySelector(".all-done") && /All done/i.test(document.body.innerText);
          const unchecked = Object.values(rows).filter((v) => !v).length;
          if (done && c.doneAt == null) c.doneAt = now;
          if (done && unchecked > 0) c.doneWithUnchecked.push(`${unchecked}@${now}`);
        }, 50);
      }, ITEMS.slice(4));
      await p.evaluate((n) => window.__carAct(n), ITEMS[4]);
      const sw = await swipeRemove(ITEMS[4]);
      await sleep(700);
      await nav.openFeeder(p, BASE);
      await p.$eval(".item-picker .item-search-field input", (i) => { i.focus(); i.select(); });
      await p.type(".item-picker .item-search-field input", ITEMS[5], { delay: 10 }); await sleep(700);
      await p.evaluate((n) => { const r = [...document.querySelectorAll(".item-picker .pick-row")].find((x) => (x.querySelector(".pick-name")?.innerText || "").replace(/^★\s*/, "").replace(/, on the list$/, "").trim() === n); r?.querySelector('.pick-step-btn[aria-label="One fewer"], button[aria-label="One fewer"]')?.click(); window.__carAct(n); }, ITEMS[5]);
      await sleep(600); await nav.closeFeeder(p);
      await onList();
      await sleep(DELETE_MS + 12000);   // the deletes land, the polls catch up, the holds and Undo windows run out
      const car = await p.evaluate(() => { clearInterval(window.__carT); return window.__car; });
      p.off("request", onReq); await p.setRequestInterception(false);
      st = await listState();
      check(`car: swipe-removed ${ITEMS[4]} (${sw}) and stepped ${ITEMS[5]} to 0 — both deletes held ${DELETE_MS} ms on the wire`, held.length >= 2, JSON.stringify(held));
      // Off at once (the swipe's own 400 ms slide, the feeder's − at its tap: within 1.5 s), however long the delete takes —
      // the old build kept a swiped row on screen until its delete landed (each poll put it back) — and never back.
      const lag = Object.fromEntries(ITEMS.slice(4).map((n) => [n, car.removedAt[n] != null && car.actAt[n] != null ? car.removedAt[n] - car.actAt[n] : null]));
      check("car: each removed item left the List at once (≤ 1.5 s, the delete still on the wire) and NEVER came back (sampled every 50 ms)",
        car.back.length === 0 && Object.values(lag).every((ms) => ms != null && ms <= 1500), JSON.stringify({ msToGone: lag, back: car.back.slice(0, 6), backHtml: car.backHtml || null }));
      check("car: All done (Wrap up) showed only with nothing unchecked on the List", car.doneWithUnchecked.length === 0 && car.doneAt != null, JSON.stringify({ doneAt: car.doneAt, doneWithUnchecked: car.doneWithUnchecked.slice(0, 6), list: st }));
      const srv = {}; for (const n of ITEMS) { const r = await serverRow(n); srv[n] = r ? r.status : "off"; }
      check("car: the server — the 4 checked are bought, the 2 removed are off", ITEMS.slice(0, 4).every((n) => srv[n] === "bought") && ITEMS.slice(4).every((n) => srv[n] === "off"), JSON.stringify(srv));
      await slow(false);
      await offList(ITEMS);
      await p.reload({ waitUntil: "networkidle2" }); await sleep(2500);
    }

    // ── late ──
    if (PARTS.includes("late")) {
      await rpc("adjust_list_item_quantity", { p_household_id: HH, p_catalog_item_id: cidOf[LATE], p_delta: 1, p_price_per_unit: null });
      await p.reload({ waitUntil: "networkidle2" }); await sleep(2500);
      await onList();
      await slow(true);
      // The check's request: captured, held 1.2 s on the wire, then let go (if the page still wants it).
      await p.setRequestInterception(true);
      let captured = null;
      const seenWrites = [];
      const onReq = (r) => {
        const u = r.url(), body = r.postData() || "";
        if (r.method() !== "GET" && r.method() !== "OPTIONS" && /\/rest\/v1\//.test(u)) seenWrites.push(`${r.method()} ${u.replace(/^.*\/rest\/v1\//, "").replace(/\?.*/, "")} ${body.slice(0, 70)}`);
        if (!captured && r.method() === "PATCH" && /\/rest\/v1\/list_items\?/.test(u) && /"status":"bought"/.test(body)) {
          captured = { url: u, body, headers: r.headers() };
          setTimeout(() => r.continue().catch(() => {}), 1200);
          return;
        }
        r.continue().catch(() => {});
      };
      p.on("request", onReq);
      const tapped = await tapCheck(LATE);
      await sleep(300);
      await tapCheck(LATE);   // the Undo while the check is still on the wire (a tap in the hold takes it back)
      await sleep(4000);
      p.off("request", onReq); await p.setRequestInterception(false);
      // The late arrival: the same request, again, after the Undo has landed.
      let replay = "not captured";
      if (captured) {
        const h = { ...captured.headers }; delete h["content-length"]; delete h.host;
        const r = await fetch(captured.url, { method: "PATCH", headers: h, body: captured.body });
        replay = `${r.status} ${(await r.text()).slice(0, 80)}`;
      }
      await sleep(4500);   // two polls
      const row = await serverRow(LATE);
      const shown = (await listState())[LATE];
      check(`late: check, Undo while the check is on the wire, then the check's request arrives again late (${replay}) — the server keeps the Undo (pending)`, !!tapped && !!captured && row?.status === "pending", JSON.stringify({ server: row?.status, changed: row?.status_changed_at, writes: seenWrites.slice(0, 6) }));
      check("late: … and the List shows it unchecked", shown === false, JSON.stringify({ shown }));
      await slow(false);
      await offList([LATE]);
    }

    // ── revive ──
    if (PARTS.includes("revive")) {
      await rpc("adjust_list_item_quantity", { p_household_id: HH, p_catalog_item_id: cidOf[REVIVE], p_delta: 2, p_price_per_unit: null });
      await p.reload({ waitUntil: "networkidle2" }); await sleep(2500);
      await slow(true);
      await nav.openFeeder(p, BASE);
      await p.$eval(".item-picker .item-search-field input", (i) => { i.focus(); i.select(); });
      await p.type(".item-picker .item-search-field input", REVIVE, { delay: 10 }); await sleep(900);
      await p.evaluate((n) => {
        const nameOf = (r) => (r.querySelector(".pick-name")?.innerText || "").replace(/^★\s*/, "").replace(/, on the list$/, "").trim();
        window.__row = () => [...document.querySelectorAll(".item-picker .pick-row")].find((x) => nameOf(x) === n);
        window.__qty = () => { const r = window.__row(); if (!r) return null; if (!r.classList.contains("on")) return 0; const v = r.querySelector(".pick-qty"); return v ? Number(v.textContent.trim()) : null; };
      }, REVIVE);
      // to 0 with the stepper's − (the row comes off: removed)
      for (let k = 0; k < 6 && (await p.evaluate(() => window.__qty())) > 0; k++) { await p.evaluate(() => window.__row()?.querySelector('[aria-label="One fewer"]')?.click()); await sleep(250); }
      await sleep(300);
      const zero = await p.evaluate(() => window.__qty());
      await p.evaluate(() => { window.__s = []; window.__sT = setInterval(() => window.__s.push(window.__qty()), 25); });
      // 5 quick taps on + straight after the removal: the circle + while the row is off, the stepper's + once it's on
      for (let i = 0; i < 5; i++) {
        await p.evaluate(() => { const r = window.__row(); if (!r) return; const plus = r.classList.contains("on") ? r.querySelector('[aria-label="One more"]') : (r.querySelector(".pick-hit") || r); plus?.click(); });
        await sleep(90);
      }
      let end = null; const t0 = Date.now();
      while (Date.now() - t0 < lib.FUNC_MS) { const srv = (await serverRow(REVIVE))?.quantity || 0; const shown = await p.evaluate(() => window.__qty()); if (srv === 5 && shown === 5) { end = { srv, shown }; break; } await sleep(400); }
      await sleep(2500);
      const samples = (await p.evaluate(() => { clearInterval(window.__sT); return window.__s; })).filter((x) => x != null);
      const down = samples.some((x, i) => i > 0 && x < samples[i - 1]);
      const runs = samples.reduce((acc, x) => { const l = acc[acc.length - 1]; if (l && l[0] === x) l[1]++; else acc.push([x, 1]); return acc; }, []).map(([x, n]) => (n > 1 ? `${x}×${n}` : `${x}`)).join(" ");
      const last = await p.evaluate(() => window.__qty());
      check(`revive: stepped to 0 (${zero}), then 5 quick taps on + revive the row — every tap counts, the number never goes down, 5 on screen and server`, zero === 0 && !down && !!end && last === 5, `${end ? JSON.stringify(end) : `not settled (server ${(await serverRow(REVIVE))?.quantity || 0}, shown ${last})`} · ${runs}`);
      await nav.closeFeeder(p);
      await slow(false);
      await offList([REVIVE]);
    }
  } catch (e) {
    check("the walk ran to the end", false, e.message);
  } finally {
    await slow(false).catch(() => {});
    await p.setRequestInterception(false).catch(() => {});
    await offList([...ITEMS, LATE, REVIVE]).catch(() => {});
  }
  log(`${checks - fails}/${checks} ${fails ? "FAIL" : "ALL PASS"}`);
  b.disconnect();
})().catch((e) => { console.error(e); process.exit(1); });
