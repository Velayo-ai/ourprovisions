// shop-burst.js — signed in already (signin.js): Shop → a 6-item check burst → the undo fold.
// Checks, in order: 3 separate toasts; the 4th check folds into "✓ 4 items in cart · Undo all"; a tap
// on a held row lowers n; 6 checks → n; Undo all puts the still-checked rows back; a second burst
// expires as one group after UNDO_MS from the last check; "All done" never shows while a toast is up.
// Screenshots: out/burst-3.png, burst-4.png, burst-6.png, burst-undone.png. Needs ≥ 6 unchecked rows
// on Cody Test House's list; with fewer, it adds staples from Browse first and says so.
// OP_BURST_LOOP=10: the looped Undo-all check — burst 1's taps 10 times, Undo all timed into the first row's
// collapse (the 2026-11-29 miss); every row of the group unchecked on screen and on the server. 0 misses passes.
const lib = require("./lib");
const { sleep, log, connect, firstPage, shot } = lib;
const { isOneAdd, feederAdd, feederZero } = require("./oneadd-nav");   // a build without Browse: List's + Add instead
// The target: dev by default, a local build when run with  node -r ./local/use-local.js shop-burst.js
const BASE = lib.DEV_URL;

const toasts = (page) => page.evaluate(() => [...document.querySelectorAll(".check-undo")].map((t) => ({
  group: t.classList.contains("check-undo-group"), text: t.innerText.replace(/\s+/g, " ").trim() })));
const unchecked = (page) => page.evaluate(() => [...document.querySelectorAll('button.shop-check[role="checkbox"][aria-checked="false"]')].length);
const checkNth = (page, n) => page.evaluate((n) => {
  const b = [...document.querySelectorAll('button.shop-check[role="checkbox"][aria-checked="false"]')][n];
  if (!b) return null; b.scrollIntoView({ block: "center" }); b.click(); return b.innerText.trim();
}, n);
const allDone = (page) => page.evaluate(() => /All done/i.test(document.body.innerText));

let fails = 0;
let addedNames = [];
const check = (name, ok, detail = "") => { log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? "  " + detail : ""}`); if (!ok) fails++; };

(async () => {
  const browser = await connect();
  const page = await firstPage(browser);
  await page.setViewport(lib.VIEWPORT); await lib.applyView(page);   // OP_VIEW=desktop: a mouse viewport
  log(`view: ${lib.DESKTOP ? "desktop mouse 1280×800" : "phone touch 390×844"}`);
  const t0 = Date.now();
  const stampMs = () => ((Date.now() - t0) / 1000).toFixed(1) + "s";
  if (process.env.OP_BURST_TRACE) {
    page.on("response", async (r) => {
      const u = r.url();
      if (!/\/rest\/v1\/(list_items|rpc\/[a-z_]*list[a-z_]*)|\/rpc\/(toggle|check|set_list|upsert|get_list_items_for_household)/.test(u)) return;
      const m = r.request().method();
      if (m === "GET" && !/get_list_items/.test(u)) return;
      let body = ""; try { body = (await r.text()).slice(0, 140); } catch (e) {}
      log(`  [${stampMs()}] ${m} ${r.status()} ${u.replace(/^.*\/rest\/v1\//, "").replace(/\?.*/, "")} ${/get_list_items/.test(u) ? "" : body}`);
    });
    page.on("console", (c) => { if (c.type() === "error" || c.type() === "warning") log(`  [${stampMs()}] console.${c.type()}: ${c.text().slice(0, 160)}`); });
  }
  await page.goto(BASE + "#/shop", { waitUntil: "networkidle2" });
  await page.reload({ waitUntil: "networkidle2" });
  await page.waitForFunction(() => window.Clerk && window.Clerk.user, { timeout: 30000 });
  await sleep(3000);
  const bundle = await page.evaluate(() => [...document.scripts].map((s) => s.src).find((s) => /main\.[a-z0-9]+\.js/.test(s)) || "");
  log("bundle " + bundle.replace(/.*\//, ""));

  let free = await unchecked(page);
  log(`unchecked rows on Shop: ${free}`);
  if (free < 7) {
    // Top up from Browse: add staples (qty 0 → 1) until 7 rows are free. (One add: from List's + Add.)
    if (await isOneAdd(page)) addedNames = await feederAdd(page, BASE, 7 - free);
    else { await page.goto(BASE + "#/browse", { waitUntil: "networkidle2" }); await sleep(2500);
    addedNames = await page.evaluate(async (need) => {
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const rows = [...document.querySelectorAll("button.add-btn")].filter((b) => b.offsetParent && b.innerText.trim() === "Add");
      const names = [];
      for (const b of rows.slice(0, need)) {
        const row = b.closest(".item-row") || b.parentElement.parentElement;
        names.push((row.querySelector(".item-name") || row).innerText.split("\n")[0].trim());
        b.click(); await sleep(400);
      }
      return names;
    }, 7 - free); }
    log(`added ${addedNames.length} items from Browse to make room: ${JSON.stringify(addedNames)}`);
    // Wait until the server has them before reloading (2026-12-02: under 4-worker load a reload 2.5 s after the taps cut
    // adds still on the wire — 2 of 7 arrived). Did it work: up to lib.FUNC_MS; how fast: timed.
    {
      const { rest } = require("./local/rest.js").restFor(page);
      const HH = (await rest("GET", `households?select=id&name=eq.${encodeURIComponent(process.env.OP_HOUSE || "Cody Test House")}&deleted_at=is.null`))[0]?.id;
      const live = async () => (await rest("GET", `list_items?select=id&household_id=eq.${HH}&quantity=gt.0&status=neq.bought&deleted_at=is.null`)).length;
      const name = `${lib.site()} server has the top-up`; const t0 = Date.now(); let n = await live();
      while (n < 7 && Date.now() - t0 < lib.FUNC_MS) { await sleep(400); n = await live(); }
      if (n >= 7) lib.speed(name, Date.now() - t0);
      log(`server: ${n} unchecked rows after the top-up`);
    }
    await page.goto(BASE + "#/shop", { waitUntil: "networkidle2" }); await sleep(3000);
    free = await unchecked(page);
    log(`unchecked rows now: ${free}`);
  }
  if (free < 6) throw new Error("fewer than 6 unchecked rows — can't burst");

  // ── REVERT MODE (OP_BURST_REVERTS=N): for code without the undo fold (prod). N bursts of 6 checks;
  // every row's state is sampled every 50 ms for 6 s after each burst, and a checked row that turns
  // unchecked with no tap of ours is a REVERT (the 2026-11-14 poll race). Each burst ends with all six
  // rows checked, then they are unchecked from the tray before the next one.
  const reverts = Number(process.env.OP_BURST_REVERTS || 0);
  if (reverts > 0) {
    let total = 0;
    for (let n = 1; n <= reverts; n++) {
      await page.evaluate(() => {
        window.__hist = {};
        window.__sampler = setInterval(() => {
          for (const b of document.querySelectorAll('button.shop-check[role="checkbox"]')) {
            const name = b.innerText.trim().split("\n").pop().trim(), v = b.getAttribute("aria-checked");   // a checked box also renders a ✓ line
            const h = (window.__hist[name] = window.__hist[name] || []);
            if (h[h.length - 1] !== v) h.push(v);
          }
        }, 50);
      });
      const hit = [];
      for (let i = 0; i < 6; i++) { hit.push(await checkNth(page, 0)); await sleep(350); }
      await sleep(6000);
      const hist = await page.evaluate(() => { clearInterval(window.__sampler); return window.__hist; });
      // Checked rows have moved to the In cart tray by now; open it so their checkboxes render.
      await page.evaluate(() => { const h = document.querySelector("button.tray-head"); if (h && h.getAttribute("aria-expanded") !== "true") h.click(); });
      await sleep(500);
      const rows = [...new Set(hit)];                               // a reverted row can be clicked twice
      const rev = rows.filter((name) => { const h = hist[name] || []; const i = h.indexOf("true"); return i >= 0 && h.slice(i).includes("false"); });
      const stillChecked = await page.evaluate((names) => names.filter((nm) => [...document.querySelectorAll('button.shop-check[role="checkbox"][aria-checked="true"]')].some((b) => b.innerText.trim().split("\n").pop().trim() === nm)).length, rows);
      total += rev.length;
      check(`burst ${n}: 6 checks on ${rows.length} rows, ${rev.length} reverted, ${stillChecked}/${rows.length} still checked after 6s`, rev.length === 0 && rows.length === 6 && stillChecked === 6, rev.length ? `reverted: ${JSON.stringify(rev)} ${JSON.stringify(rev.map((r) => hist[r]))}` : "");
      // reset: uncheck them from the tray, slowly, so the next burst starts from 7 unchecked
      await page.evaluate(async () => {
        const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
        const head = document.querySelector("button.tray-head");
        if (head && head.getAttribute("aria-expanded") !== "true") { head.click(); await sleep(400); }
        for (let k = 0; k < 12; k++) {
          const b = [...document.querySelectorAll('button.shop-check[role="checkbox"][aria-checked="true"]')][0];
          if (!b) break; b.scrollIntoView({ block: "center" }); b.click(); await sleep(700);
        }
      });
      await sleep(4000);
      if ((await unchecked(page)) < 6) { log("could not reset to 6 unchecked rows; stopping"); break; }
    }
    log(`REVERTS TOTAL: ${total}`);
  }
  if (reverts > 0) {
    if (addedNames.length) {
      const removed = (await isOneAdd(page)) ? (await feederZero(page, BASE, addedNames)).length : await (async () => {
      await page.goto(BASE + "#/browse", { waitUntil: "networkidle2" }); await sleep(2500);
      return page.evaluate(async (names) => {
        const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
        let n = 0;
        for (const name of names) {
          const row = [...document.querySelectorAll(".item-row")].find((r) => (r.querySelector(".item-name") || r).innerText.split("\n")[0].trim() === name);
          const minus = row && [...row.querySelectorAll("button.qty-btn")].find((b) => b.innerText.trim() === "−");
          if (minus) { minus.click(); n++; await sleep(500); }
        }
        return n;
      }, addedNames); })();
      log(`tidied: set ${removed} of ${addedNames.length} added items back to 0`);
    }
    log(fails ? `${fails} FAILED` : "ALL PASS");
    await browser.disconnect();
    process.exit(fails ? 1 : 0);
  }

  // ── LOOP MODE (OP_BURST_LOOP=N, 2026-11-29): burst 1's exact taps N times — 4 checks (the fold), a tap on the
  // newest during its hold, 3 more, Undo all — and after each, every row of the group must be unchecked on screen
  // AND on the server, read 6 s after the tap (past the polls). A row left checked is a MISS; its screen history
  // (sampled every 50 ms) and the row's writes are logged. 0 misses in N is the pass.
  // The Undo all tap is TIMED from the first check (in-page clock): most loops put it inside the first row's
  // 200 ms collapse that follows its CHECK_HOLD_MS hold (3000–3200 ms) — the moment the 2026-11 misses hit, when
  // a call on a collapsing row was ignored — and one in five early (2500 ms), mid-hold.
  const UNDO_AT = [3050, 3100, 3150, 3100, 2500];
  const loops = Number(process.env.OP_BURST_LOOP || 0);
  if (loops > 0) {
    const { rest } = require("./local/rest.js").restFor(page);
    const HH = (await rest("GET", `households?select=id&name=eq.${encodeURIComponent(process.env.OP_HOUSE || "Cody Test House")}&deleted_at=is.null`))[0]?.id;
    const writes = [];
    page.on("response", async (r) => {
      if (!/\/rest\/v1\/list_items\?/.test(r.url()) || r.request().method() !== "PATCH") return;
      let body = ""; try { body = (await r.text()).slice(0, 60); } catch (e) {}
      writes.push(`${stampMs()} ${r.status()} ${(r.request().postData() || "").slice(0, 80)} → ${body}`);
    });
    page.on("requestfailed", (r) => { if (/\/rest\/v1\/list_items\?/.test(r.url()) && r.request?.().method?.() === "PATCH") writes.push(`${stampMs()} FAILED ${r.failure()?.errorText}`); });
    let misses = 0;
    for (let n = 1; n <= loops; n++) {
      writes.length = 0;
      await page.evaluate(() => {
        window.__hist = {};
        clearInterval(window.__sampler);
        window.__sampler = setInterval(() => {
          for (const b of document.querySelectorAll('button.shop-check[role="checkbox"]')) {
            const name = b.innerText.trim().split("\n").pop().trim(), v = b.getAttribute("aria-checked");
            const h = (window.__hist[name] = window.__hist[name] || []);
            if ((h[h.length - 1] || "").split("@")[0] !== v) h.push(`${v}@${Date.now() % 100000}`);
          }
        }, 50);
      });
      const hit = [];
      await page.evaluate(() => { window.__t0 = null; });
      for (let i = 0; i < 4; i++) { hit.push(await checkNth(page, 0)); if (i === 0) await page.evaluate(() => { window.__t0 = performance.now(); }); await sleep(250); }
      const tapped = await page.evaluate(() => { const b = [...document.querySelectorAll('button.shop-check[role="checkbox"][aria-checked="true"]')].pop(); if (!b) return null; b.click(); return b.innerText.trim().split("\n").pop().trim(); });
      await sleep(300);
      for (let i = 0; i < 3; i++) { hit.push(await checkNth(page, 0)); await sleep(250); }
      const group = [...new Set(hit.map((x) => (x || "").split("\n").pop().trim()))];
      const tg = (await toasts(page)).map((x) => x.text);
      const tUndo = Date.now() % 100000;
      const at = UNDO_AT[(n - 1) % UNDO_AT.length];
      const undoMs = await page.evaluate(async (at) => {
        while (performance.now() - window.__t0 < at) await new Promise((r) => setTimeout(r, 5));
        [...document.querySelectorAll(".check-undo-group .check-undo-btn")][0]?.click();
        return Math.round(performance.now() - window.__t0);
      }, at);
      await sleep(6000);
      const hist = await page.evaluate(() => { clearInterval(window.__sampler); return window.__hist; });
      await page.evaluate(() => { const h = document.querySelector("button.tray-head"); if (h && h.getAttribute("aria-expanded") !== "true") h.click(); });
      await sleep(400);
      const shownChecked = await page.evaluate((names) => names.filter((nm) => [...document.querySelectorAll('button.shop-check[role="checkbox"][aria-checked="true"]')].some((b) => b.innerText.trim().split("\n").pop().trim() === nm)), group);
      const server = await rest("GET", `list_items?select=status,catalog_items!inner(name)&household_id=eq.${HH}&quantity=gt.0&deleted_at=is.null&status=eq.bought`);
      const serverChecked = server.map((r) => r.catalog_items.name).filter((nm) => group.includes(nm));
      const miss = shownChecked.length + serverChecked.length > 0;
      if (miss) misses++;
      check(`loop ${n}/${loops}: Undo all at +${undoMs} ms on ${group.length} rows (toast ${JSON.stringify(tg)}, tapped ${JSON.stringify(tapped)} in its hold) → 0 left checked`, !miss && group.length === 6,
        miss ? `screen ${JSON.stringify(shownChecked)} server ${JSON.stringify(serverChecked)}; undo @${tUndo}; history ${JSON.stringify(Object.fromEntries([...new Set([...shownChecked, ...serverChecked])].map((k) => [k, hist[k]])))}; writes ${JSON.stringify(writes)}` : "");
      if (miss) {   // put the row back by hand, so the next loop starts from the same list
        await page.evaluate(async (names) => { const s = (ms) => new Promise((r) => setTimeout(r, ms)); for (const nm of names) { const b = [...document.querySelectorAll('button.shop-check[role="checkbox"][aria-checked="true"]')].find((x) => x.innerText.trim().split("\n").pop().trim() === nm); if (b) { b.click(); await s(800); } } }, [...new Set([...shownChecked, ...serverChecked])]);
        await sleep(4000);
      }
      await sleep(1500);
      if ((await unchecked(page)) < 7) { check("the list is back to 7+ unchecked rows for the next loop", false, `unchecked ${await unchecked(page)}`); break; }
    }
    log(`UNDO-ALL LOOP: ${misses} miss(es) in ${loops}`);
    if (addedNames.length) {
      const removed = (await isOneAdd(page)) ? (await feederZero(page, BASE, addedNames)).length : await (async () => {
        await page.goto(BASE + "#/browse", { waitUntil: "networkidle2" }); await sleep(2500);
        return page.evaluate(async (names) => {
          const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
          let k = 0;
          for (const name of names) {
            const row = [...document.querySelectorAll(".item-row")].find((r) => (r.querySelector(".item-name") || r).innerText.split("\n")[0].trim() === name);
            const minus = row && [...row.querySelectorAll("button.qty-btn")].find((b) => b.innerText.trim() === "−");
            if (minus) { minus.click(); k++; await sleep(500); }
          }
          return k;
        }, addedNames);
      })();
      log(`tidied: set ${removed} of ${addedNames.length} added items back to 0`);
    }
    log(fails ? `${fails} FAILED` : "ALL PASS");
    await browser.disconnect();
    process.exit(fails ? 1 : 0);
  }

  // ── Burst 1: 3, then the fold, then a tap during the hold, then 6, then Undo all ──
  // One add (2026-11-28/29): ONE check-off toast — the second check folds it into "✓ N checked · Undo all".
  const ONE = await isOneAdd(page);
  const grp = (n) => (ONE ? new RegExp(`^✓ ${n} checked`, "i") : new RegExp(`^✓ ${n} items in cart`, "i"));
  const names = [];
  for (let i = 0; i < 3; i++) { names.push(await checkNth(page, 0)); await sleep(350); }
  let t = await toasts(page);
  await shot(page, "burst-3");
  if (ONE) check("one add: 3 checks → ONE toast, \"✓ 3 checked · Undo all\"", t.length === 1 && t[0].group && /^✓ 3 checked · Undo all$/i.test(t[0].text), JSON.stringify(t.map((x) => x.text)));
  else check("3 checks → 3 separate toasts", t.length === 3 && t.every((x) => !x.group && /checked · Undo$/i.test(x.text)), JSON.stringify(t.map((x) => x.text)));
  names.push(await checkNth(page, 0)); await sleep(350);
  t = await toasts(page);
  await shot(page, "burst-4");
  check("the 4th check folds into one group, n = 4", t.length === 1 && t[0].group && grp(4).test(t[0].text) && /Undo all$/i.test(t[0].text), JSON.stringify(t.map((x) => x.text)));
  check("All done waits while the group is up", !(await allDone(page)));
  // A tap on a row still in its hold (the newest, still struck through in its aisle) takes it out.
  const tapped = await page.evaluate(() => {
    const b = [...document.querySelectorAll('button.shop-check[role="checkbox"][aria-checked="true"]')].pop();
    if (!b) return null; b.click(); return b.innerText.trim();
  });
  await sleep(400);
  t = await toasts(page);
  check("a tap during the hold lowers n to 3 and the group stays folded", t.length === 1 && t[0].group && grp(3).test(t[0].text), `tapped ${JSON.stringify(tapped)} → ${JSON.stringify(t.map((x) => x.text))}`);
  for (let i = 0; i < 3; i++) {
    const hit = await checkNth(page, 0); await sleep(350);
    const state = await page.evaluate(() => [...document.querySelectorAll('button.shop-check[role="checkbox"]')].map((b) => `${b.innerText.trim()}:${b.getAttribute("aria-checked")}`).join(" "));
    log(`  check ${i + 1}: clicked ${JSON.stringify(hit)} → ${JSON.stringify((await toasts(page)).map((x) => x.text))} | ${state}`);
  }
  t = await toasts(page);
  await shot(page, "burst-6");
  check("three more checks → n = 6", t.length === 1 && grp(6).test(t[0].text), JSON.stringify(t.map((x) => x.text)));
  const clipped = await page.evaluate(() => { const el = document.querySelector(".check-undo-group .check-undo-text"); return el ? el.scrollWidth > el.clientWidth : null; });
  check("the group's text is not cut off on a phone-width screen", clipped === false, `clipped=${clipped}`);
  const before = await unchecked(page);
  await page.evaluate(() => [...document.querySelectorAll(".check-undo-group .check-undo-btn")][0].click());
  await sleep(2500);
  const after = await unchecked(page);
  t = await toasts(page);
  await shot(page, "burst-undone");
  check("Undo all puts all 6 back and the group goes", after - before === 6 && t.length === 0, `unchecked ${before} → ${after}; toasts ${t.length}`);

  // ── Burst 2: the group expires as one, UNDO_MS after the LAST check (5s) ──
  for (let i = 0; i < 4; i++) { await checkNth(page, 0); await sleep(300); }
  await sleep(3500);
  await checkNth(page, 0);                                 // restarts the group's clock
  await sleep(3500);                                       // 7s after the 4th check, 3.5s after the 5th
  t = await toasts(page);
  check("the group's timer restarted on the 5th check (still up 7s after the 4th)", t.length === 1 && grp(5).test(t[0].text), JSON.stringify(t.map((x) => x.text)));
  await sleep(2200);
  t = await toasts(page);
  check("…and the whole group drops UNDO_MS after the last check", t.length === 0, JSON.stringify(t.map((x) => x.text)));
  // Tidy: uncheck what burst 2 left checked, so the test list is as it was.
  const restored = await page.evaluate(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    let n = 0;
    for (let k = 0; k < 5; k++) {
      const tray = [...document.querySelectorAll('button.shop-check[role="checkbox"][aria-checked="true"]')];
      if (!tray.length) break; tray[0].click(); n++; await sleep(700);
    }
    return n;
  });
  log(`tidied: unchecked ${restored} rows from burst 2`);
  if (addedNames.length) {
    // Put the list back as it was: the items this walk added go back to 0 from Browse.
    const removed = (await isOneAdd(page)) ? (await feederZero(page, BASE, addedNames)).length : await (async () => {
    await page.goto(BASE + "#/browse", { waitUntil: "networkidle2" }); await sleep(2500);
    return page.evaluate(async (names) => {
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      let n = 0;
      for (const name of names) {
        const row = [...document.querySelectorAll(".item-row")].find((r) => (r.querySelector(".item-name") || r).innerText.split("\n")[0].trim() === name);
        const minus = row && [...row.querySelectorAll("button.qty-btn")].find((b) => b.innerText.trim() === "−");
        if (minus) { minus.click(); n++; await sleep(500); }
      }
      return n;
    }, addedNames); })();
    log(`tidied: set ${removed} of ${addedNames.length} added items back to 0`);
  }
  log(fails ? `${fails} FAILED` : "ALL PASS");
  await browser.disconnect();
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log("SHOP-BURST ERROR:", e.message.split("\n")[0]); process.exit(1); });
