// CHANGES BY OTHERS, IN PLACE (one add, 2026-11-28; removals by person, 090 deleted_by, 2026-11-29) — two sessions
// on the dev DB.
//   ACTOR    the harness tab (the test account) makes real changes through the app: adds, removals, a check-off.
//   OBSERVER a second window of the app, on the List (A–Z), as "another phone". The test house has one member, so
//            the observer's READS are rewritten for the walk's own items to come from a second member, "Paige Test":
//            the list RPC's added_by, get_list_removals' deleted_by (090), the member list + profiles, and the check
//            events' user_id. No write is faked. A removal NOT rewritten keeps deleted_by = the test account, i.e. the
//            observer's own removal on another device — by person, not device: it must say nothing.
// Checks (on the observer, never a toast):
//   arrival   Bananas (added by "Paige") arrives with the glow and "Added by Paige"
//   ghost     Apples, taken off as "Paige", fades as a struck-through ghost "Paige removed this"; gone after ~3 s
//   own-dev   Milk, taken off by the observer's own account on the other window (a second device) → no ghost
//   checked   Carrots, checked by "Paige", shows "✓ Paige" in the In cart tray
//   since     the observer away (Home) while Eggs is added, and Bananas (Paige), Bread (own, other device) and Butter
//             (deleted_by null: an older row) are removed → back on the List: Eggs arrives in place (glow, "Added by
//             Paige", "New" that clears); ONE line "Paige removed Bananas" (nothing for Bread or Butter); Dismiss
//             takes it away; coming back again, no line
//   several   away again while Lemons, Onions and Garlic go (Paige) → "Paige removed 3 · see"; see lists all three
//   wrap up   Wrap up isn't a removal (091, Dan 2026-11-29). "Paige" checks Potatoes and wraps up dropping Tomatoes
//             while the observer watches → Tomatoes leaves with no ghost (the server marks it deleted_via 'wrap_up',
//             deleted_by still set); then away while "Paige" checks Spinach and wraps up dropping Rice → back, no
//             line; get_list_removals has neither. (Tomatoes and Rice are in the Paige rewrite: if the server ever
//             returned them, the observer would name Paige — so silence proves the server left them out.)
//   own       the observer's own removal (its feeder's −) leaves no ghost
// THE PAIR (SPEC_parallel_testing Phase 2, 2026-11-30): with OP_PAIR_PORT (tier.js --workers sets it for Harness A) the
// other member is REAL — the house's second member (OP_PAIR_USER, harness-a2) in its own harness Chrome (OP_PAIR_PORT /
// OP_PAIR_PROFILE), named as the app names them (their first name, from get_household_member_profiles) — and no read is
// rewritten but one: Butter's removal reads deleted_by null (an "older row" can't be made for real). Without a pair: the
// rewritten "Paige", as before (Cody Test House).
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
const FAKE = "00000000-0000-4000-8000-00000000fa4e";
const FAKE_ADDED = new Set(["Bananas", "Eggs"]);
const FAKE_CHECKED = new Set(["Carrots"]);
const FAKE_REMOVED = new Set(["Apples", "Bananas", "Lemons", "Onions", "Garlic", "Tomatoes", "Rice"]);   // "by Paige"
const NULL_REMOVED = new Set(["Butter"]);                                             // deleted_by null (before 090)
const PAIR = !!process.env.OP_PAIR_PORT;
const ITEMS = ["Apples", "Carrots", "Milk", "Bread", "Butter", "Lemons", "Onions", "Garlic", "Potatoes", "Tomatoes", "Spinach", "Rice", "Pasta"];

async function rewriteAsPaige(o) {
  const checkedIds = new Set();
  await o.setRequestInterception(true);
  o.on("request", async (r) => {
    const u = r.url();
    if (PAIR && !/\/rest\/v1\/rpc\/get_list_removals/.test(u)) return r.continue();   // the pair is real: only Butter's null
    const kind = r.method() === "POST" && /\/rest\/v1\/rpc\/get_list_items_for_household/.test(u) ? "list"
      : r.method() === "GET" && /\/rest\/v1\/household_members\?/.test(u) ? "members"
      : r.method() === "POST" && /\/rest\/v1\/rpc\/get_household_member_profiles/.test(u) ? "profiles"
      : r.method() === "GET" && /\/rest\/v1\/list_item_events\?/.test(u) ? "events"
      : r.method() === "POST" && /\/rest\/v1\/rpc\/get_list_removals/.test(u) ? "removals" : null;
    if (!kind) return r.continue();
    try {
      const h = { ...r.headers() }; delete h["content-length"]; delete h.host;
      const res = await fetch(u, { method: r.method(), headers: h, body: r.postData() || undefined });
      let data = await res.json();
      if (res.ok && Array.isArray(data)) {
        if (kind === "list") data = data.map((row) => { if (FAKE_CHECKED.has(row.name)) checkedIds.add(row.id); return FAKE_ADDED.has(row.name) ? { ...row, added_by: FAKE } : row; });
        if (kind === "members") data = [...data, { id: "00000000-0000-4000-8000-00000000fa4f", user_id: FAKE, role: "member" }];
        if (kind === "profiles") data = [...data, { user_id: FAKE, full_name: "Paige Test", clerk_id: "user_harness_paige" }];
        if (kind === "events") data = data.map((e) => (checkedIds.has(e.list_item_id) ? { ...e, user_id: FAKE } : e));
        if (kind === "removals") data = data.map((x) => (FAKE_REMOVED.has(x.name) && !PAIR ? { ...x, deleted_by: FAKE } : NULL_REMOVED.has(x.name) ? { ...x, deleted_by: null } : x));
      }
      r.respond({ status: res.status, contentType: "application/json", headers: { "access-control-allow-origin": new URL(BASE).origin, "access-control-allow-credentials": "true" }, body: JSON.stringify(data) });
    } catch (e) { r.continue().catch(() => {}); }
  });
}

const addVia = async (p, name) => {
  await nav.openFeeder(p, BASE);
  await p.type(".item-picker .item-search-field input", name, { delay: 12 }); await sleep(600);
  await p.evaluate((name) => { const r = [...document.querySelectorAll(".item-picker .pick-row")].find((x) => (x.querySelector(".pick-name")?.innerText || "").replace(/^★\s*/, "").replace(/, on the list$/, "").trim() === name); (r?.querySelector(".pick-hit") || r)?.click(); }, name);
  await sleep(1500); await nav.closeFeeder(p); await sleep(400);
};
const removeVia = async (p, name) => {
  await nav.openFeeder(p, BASE);
  await p.type(".item-picker .item-search-field input", name, { delay: 12 }); await sleep(600);
  await p.evaluate((name) => { const r = [...document.querySelectorAll(".item-picker .pick-row")].find((x) => (x.querySelector(".pick-name")?.innerText || "").replace(/^★\s*/, "").replace(/, on the list$/, "").trim() === name); r?.querySelector('button[aria-label="One fewer"]')?.click(); }, name);
  await sleep(1500); await nav.closeFeeder(p); await sleep(400);
};
// Wrap up from the actor's List: check `buy`, open Wrap up from the bar, untick `drop` (everything else pending rolls
// forward), confirm, then clear whatever follows (the trip summary, the store question).
const wrapUpVia = async (p, buy, drop) => {
  await p.evaluate((n) => { const r = [...document.querySelectorAll(".list-item")].find((x) => x.querySelector(".li-name")?.firstChild?.textContent.trim() === n); r?.querySelector(".shop-check")?.click(); }, buy);
  await sleep(4500);   // past the 3 s hold and the collapse
  await p.evaluate(() => document.querySelector("button.wrapbar")?.click()); await sleep(1200);
  const unticked = await p.evaluate((n) => {
    const d = document.querySelector('[role="dialog"][aria-label="Wrap up this trip"]'); if (!d) return "no dialog";
    const row = [...d.querySelectorAll("span")].find((x) => x.textContent.trim() === n)?.parentElement; if (!row) return "no row";
    row.click(); return "ok";
  }, drop);
  await sleep(500);
  await p.evaluate(() => document.querySelector('[role="dialog"][aria-label="Wrap up this trip"] .modal-confirm')?.click());
  await sleep(3000);
  for (let i = 0; i < 3; i++) { await lib.clickText(p, /^(Skip|Not now|Done|Close)\b/).catch(() => null); await sleep(1000); }
  return unticked;
};
// The pair's own harness Chrome: started, signed in as OP_PAIR_USER if it isn't, on the List; their first name as the
// app shows it (member profiles). Returns { pb, q, NAME }.
async function openPair(HH, rpc) {
  const path = require("path");
  const { spawnSync } = require("child_process");
  const puppeteer = require("puppeteer-core");
  const dir = path.join(__dirname, "..");
  const env = { ...process.env, OP_PORT: process.env.OP_PAIR_PORT, OP_PROFILE: process.env.OP_PAIR_PROFILE };
  spawnSync("node", ["chrome.js", "start"], { cwd: dir, env, timeout: 60000 });
  const open = async () => {
    const pb = await puppeteer.connect({ browserURL: `http://127.0.0.1:${process.env.OP_PAIR_PORT}`, defaultViewport: { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true } });
    const q = await firstPage(pb);
    await q.goto(`${BASE}?pair=${Date.now()}#/shop`, { waitUntil: "networkidle2" });
    await q.waitForFunction(() => window.Clerk && window.Clerk.loaded, { timeout: 30000 });
    return { pb, q };
  };
  let { pb, q } = await open();
  if (!(await q.evaluate(() => !!window.Clerk.user))) {
    pb.disconnect();
    spawnSync("node", [...(REMOTE ? [] : ["-r", "./local/use-local.js"]), "signin.js"], { cwd: dir, env: { ...env, OP_USER: process.env.OP_PAIR_USER, OP_HOUSE: HOUSE }, timeout: 180000 });
    ({ pb, q } = await open());
  }
  const clerk = await q.evaluate(() => window.Clerk.user.id);
  const me = (await rpc("get_household_member_profiles", { p_household_id: HH })).find((x) => x.clerk_id === clerk);
  if (!me) throw new Error(`the pair (${process.env.OP_PAIR_USER}) is not a member of ${HOUSE}`);
  // The pair's active place must be the walk's house: a pair who also belongs to another place (e.g. after
  // household-events-walk removed and re-added them) keeps that one active, and its edits never reach ${HOUSE}.
  const key = "activeHouseholdId:" + clerk;
  if ((await q.evaluate((k) => localStorage.getItem(k), key)) !== HH) {
    await q.evaluate((k, v) => localStorage.setItem(k, v), key, HH);
    await q.goto(`${BASE}?pair=${Date.now()}#/shop`, { waitUntil: "networkidle2" });
    await q.waitForFunction(() => window.Clerk && window.Clerk.loaded && window.Clerk.user, { timeout: 30000 });
    await sleep(2000);
    log(`the pair's active place was another household: set to ${HOUSE}`);
  }
  return { pb, q, NAME: (me.full_name || "").trim().split(/\s+/)[0] || "Someone" };
}
const waitFor = async (p, fn, arg, ms = 8000) => { const name = ms < lib.FUNC_MS ? lib.site() : null; ms = lib.funcMs(ms); const t0 = Date.now(); let v; while (Date.now() - t0 < ms) { v = await p.evaluate(fn, arg); if (v && v.ok) { if (name) lib.speed(name, Date.now() - t0); return { ...v, at: Date.now() - t0 }; } await sleep(150); } return v; };

(async () => {
  const b = await connect(); const p = await firstPage(b);
  await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const { rest, rpc } = restFor(p);
  await p.goto(BASE + "#/shop", { waitUntil: "networkidle2" }); await sleep(2500);
  const HH = (await rest("GET", `households?select=id&name=eq.${encodeURIComponent(HOUSE)}&deleted_at=is.null`))[0]?.id;
  let o = null;
  let q = p, NAME = "Paige", pb = null;   // the other member: the rewritten "Paige" (p acts), or the real pair (q acts)
  try {
    if (PAIR) ({ pb, q, NAME } = await openPair(HH, rpc));
    log(`the other member: ${PAIR ? `${process.env.OP_PAIR_USER} ("${NAME}"), in its own Chrome` : 'the rewritten "Paige"'}`);
    // set-up: the actor puts the walk's items on the list (its own)
    for (const n of ITEMS) await addVia(p, n);
    // the observer: a second window, on the List, A–Z
    const bc = await b.target().createCDPSession();
    const { targetId } = await bc.send("Target.createTarget", { url: "about:blank", newWindow: true });
    o = await (await b.waitForTarget((x) => x._targetId === targetId, { timeout: lib.FUNC_MS })).page();
    await o.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await rewriteAsPaige(o);
    // Two windows of ONE browser profile share localStorage; two phones don't. The observer keeps its "last seen"
    // snapshot (op_one_add_list_seen) in its own sessionStorage, as a second phone would.
    await o.evaluateOnNewDocument(() => {
      const K = "op_one_add_list_seen"; const g = Storage.prototype.getItem, st = Storage.prototype.setItem;
      Storage.prototype.getItem = function (k) { return k === K && this === window.localStorage ? g.call(window.sessionStorage, k) : g.call(this, k); };
      Storage.prototype.setItem = function (k, v) { return k === K && this === window.localStorage ? st.call(window.sessionStorage, k, v) : st.call(this, k, v); };
    });
    await o.goto(BASE + "#/shop", { waitUntil: "networkidle2" }); await sleep(3000);
    await o.evaluate(() => [...document.querySelectorAll(".shop-seg button")].find((x) => x.textContent.trim() === "A–Z")?.click()); await sleep(800);
    const start = await o.evaluate(() => [...document.querySelectorAll(".list-item .li-name")].map((e) => e.firstChild?.textContent.trim()));
    check("set-up: the observer's list shows the walk's items", ITEMS.every((n) => start.includes(n)), JSON.stringify(start));

    // ── arrival: Bananas, added by "Paige" ──
    // The arrival's marks are brief (the glow ~1.2 s, "Added by" 4 s) and the add's own steps take ~2.5 s after its tap,
    // so the observer records them from BEFORE the add (every 50 ms) and the check reads what it saw — a late first
    // look missed them (the 2026-11-29/30 "arrival flake": no glow, no label, the row already there; with a real pair
    // too, so not the rewrite).
    await o.evaluate((n) => {
      window.__arr = { glow: false, by: null, isNew: null, seenAt: null };
      const t0 = Date.now();
      clearInterval(window.__arrT);
      window.__arrT = setInterval(() => {
        const r = [...document.querySelectorAll(".list-item")].find((x) => x.querySelector(".li-name")?.firstChild?.textContent.trim() === n);
        if (!r) return;
        const a = window.__arr;
        if (a.seenAt === null) a.seenAt = Date.now() - t0;
        if (r.classList.contains("op-arrive")) a.glow = true;
        const by = r.querySelector(".op-by")?.textContent; if (by) a.by = by;
        const nw = r.querySelector(".op-new")?.textContent; if (nw) a.isNew = nw;
      }, 50);
    }, "Bananas");
    await addVia(q, "Bananas");
    await waitFor(o, () => (window.__arr && window.__arr.by ? { ok: true } : null), null, 9000);
    const rec = await o.evaluate(() => { clearInterval(window.__arrT); return window.__arr; });
    const arr = { ok: !!rec && rec.glow && rec.by === `Added by ${NAME}` && !!rec.isNew, ...rec };
    check(`another member's add arrives with the glow, "Added by ${NAME}" and "New" — no toast`, !!arr?.ok && !(await o.$(".op-toast")), JSON.stringify(arr));

    // ── ghost: Apples, taken off by the actor ──
    await removeVia(q, "Apples");
    const gh = await waitFor(o, () => { const g = [...document.querySelectorAll(".list-item.op-ghost")].find((x) => x.querySelector(".op-ghost-name")?.textContent.trim() === "Apples"); return g ? { ok: true, by: g.querySelector(".op-ghost-by")?.textContent, struck: getComputedStyle(g.querySelector(".op-ghost-name")).textDecorationLine } : null; }, null, 9000);
    check(`a removal by someone else fades as a struck-through ghost, "${NAME} removed this"`, !!gh?.ok && gh.by === `${NAME} removed this` && /line-through/.test(gh.struck || ""), JSON.stringify(gh));
    await sleep(3400);
    check("… and the ghost is gone after ~3 s", !(await o.evaluate(() => [...document.querySelectorAll(".op-ghost")].length)));

    // ── own-dev: Milk, taken off by the observer's own account on the other window (a second device) ──
    await removeVia(p, "Milk");
    const goneMilk = await waitFor(o, () => { const names = [...document.querySelectorAll(".list-item:not(.op-ghost) .li-name")].map((e) => e.firstChild?.textContent.trim()); return names.includes("Milk") ? null : { ok: true }; }, null, 9000);
    let milkGhost = false; const t0 = Date.now();
    while (Date.now() - t0 < 4000) { if (await o.evaluate(() => [...document.querySelectorAll(".op-ghost")].some((g) => g.textContent.includes("Milk")))) { milkGhost = true; break; } await sleep(150); }
    check("the observer's own removal on another device (same person) leaves the List with no ghost", !!goneMilk?.ok && !milkGhost, JSON.stringify({ gone: !!goneMilk?.ok, ghost: milkGhost }));

    // ── checked: Carrots, by the other member ──
    await q.evaluate(() => { const r = [...document.querySelectorAll(".list-item")].find((x) => x.querySelector(".li-name")?.firstChild?.textContent.trim() === "Carrots"); r?.querySelector(".shop-check")?.click(); });
    await sleep(2500);
    await o.evaluate(() => { const h = document.querySelector(".in-cart-tray .tray-head"); if (h && h.getAttribute("aria-expanded") !== "true") h.click(); });
    const ck = await waitFor(o, (name) => { const r = [...document.querySelectorAll(".in-cart-tray .tray-body .list-item")].find((x) => x.querySelector(".li-name")?.textContent.trim() === "Carrots"); if (!r) { const h = document.querySelector(".in-cart-tray .tray-head"); if (h && h.getAttribute("aria-expanded") !== "true") h.click(); return null; } return { ok: (r.querySelector(".tray-by")?.textContent || "") === `✓ ${name}`, by: r.querySelector(".tray-by")?.textContent || null }; }, NAME, 12000);
    check(`their check-off shows checked, with their name ("✓ ${NAME}") in the In cart tray`, !!ck?.ok, JSON.stringify(ck));

    // ── since you were here ──
    await o.evaluate(() => { location.hash = "#/home"; }); await sleep(1500);
    await addVia(q, "Eggs"); await removeVia(q, "Bananas"); await removeVia(p, "Bread"); await removeVia(q, "Butter");
    await sleep(4000);   // the observer's polls carry both while it's away
    await o.evaluate(() => { location.hash = "#/shop"; });
    // looked at straight away: the glow fades in ~1.2 s, the tags hold ARRIVAL_LABEL_MS (4 s)
    const seen = await waitFor(o, (name) => { const r = [...document.querySelectorAll(".list-item")].find((x) => x.querySelector(".li-name")?.firstChild?.textContent.trim() === "Eggs"); return r ? { ok: r.classList.contains("op-arrive") && r.querySelector(".op-by")?.textContent === `Added by ${name}` && r.querySelector(".op-new")?.textContent === "New", glow: r.classList.contains("op-arrive"), by: r.querySelector(".op-by")?.textContent || null, isNew: r.querySelector(".op-new")?.textContent || null } : null; }, NAME, 3000);
    check(`back on the List: Eggs (added while away) arrives in place — the glow, "Added by ${NAME}", "New"`, !!seen?.ok, JSON.stringify(seen));
    const line = await waitFor(o, () => { const el = document.querySelector(".op-since .op-since-line"); return el ? { ok: true, text: el.textContent.trim(), see: !!document.querySelector(".op-since-see"), x: !!document.querySelector(".op-since-x") } : null; }, null, 6000);
    check(`… ONE line "${NAME} removed Bananas" — nothing for Bread (own, other device) or Butter (no name)`, !!line?.ok && line.text === `${NAME} removed Bananas` && !line.see && line.x
      && (await o.evaluate(() => document.querySelectorAll(".op-since").length)) === 1, JSON.stringify(line));
    const extras = await o.evaluate(() => ({ toast: document.querySelector(".op-toast")?.textContent || null, ghosts: [...document.querySelectorAll(".op-ghost")].map((g) => g.textContent) }));
    check("… no toast and no ghosts for removals made while away", !extras.toast && extras.ghosts.length === 0, JSON.stringify(extras));
    await o.evaluate(() => document.querySelector(".op-since-x")?.click()); await sleep(400);
    check("… Dismiss takes the line away", !(await o.$(".op-since")));
    await sleep(4600);
    const cleared = await o.evaluate(() => { const r = [...document.querySelectorAll(".list-item")].find((x) => x.querySelector(".li-name")?.firstChild?.textContent.trim() === "Eggs"); return r ? { isNew: !!r.querySelector(".op-new"), glow: r.classList.contains("op-arrive") } : null; });
    check("… then the tag clears (shown the first time only)", !!cleared && !cleared.isNew && !cleared.glow, JSON.stringify(cleared));
    await o.evaluate(() => { location.hash = "#/home"; }); await sleep(1200); await o.evaluate(() => { location.hash = "#/shop"; }); await sleep(3500);
    const again = await o.evaluate(() => ({ isNew: [...document.querySelectorAll(".op-new")].length, line: document.querySelector(".op-since")?.textContent || null }));
    check("… and coming back again, it isn't New any more, and there's no line", again.isNew === 0 && !again.line, JSON.stringify(again));

    // ── several: away again while three go, by the other member ──
    await o.evaluate(() => { location.hash = "#/home"; }); await sleep(1500);
    for (const n of ["Lemons", "Onions", "Garlic"]) await removeVia(q, n);
    await sleep(3000);
    await o.evaluate(() => { location.hash = "#/shop"; });
    const sev = await waitFor(o, () => { const el = document.querySelector(".op-since .op-since-line"); return el ? { ok: true, text: el.textContent.replace(/\s+/g, " ").trim(), see: document.querySelector(".op-since-see")?.textContent || null } : null; }, null, 6000);
    check(`several removed by one person → "${NAME} removed 3 · see"`, !!sev?.ok && sev.text === `${NAME} removed 3 · see` && sev.see === "see", JSON.stringify(sev));
    await o.evaluate(() => document.querySelector(".op-since-see")?.click()); await sleep(400);
    const det = await o.evaluate(() => [...document.querySelectorAll(".op-since-details li")].map((li) => li.textContent.trim()));
    const listed = (det[0] || "").replace(`${NAME}: `, "").split(", ").sort();
    check(`… see lists them: "${NAME}: Garlic, Lemons, Onions" (any order)`, det.length === 1 && (det[0] || "").startsWith(`${NAME}: `) && JSON.stringify(listed) === JSON.stringify(["Garlic", "Lemons", "Onions"]), JSON.stringify(det));

    // ── wrap up, live: the other member wraps up dropping Tomatoes while the observer watches ──
    const wa = await wrapUpVia(q, "Potatoes", "Tomatoes");
    const goneTom = await waitFor(o, () => { const names = [...document.querySelectorAll(".list-item:not(.op-ghost) .li-name")].map((e) => e.firstChild?.textContent.trim()); return names.includes("Tomatoes") ? null : { ok: true }; }, null, 12000);
    let wrapGhost = null; const tw = Date.now();
    while (Date.now() - tw < 4000) { wrapGhost = await o.evaluate(() => [...document.querySelectorAll(".op-ghost")].map((g) => g.textContent).join(" | ") || null); if (wrapGhost) break; await sleep(150); }
    const tomRow = (await rest("GET", `list_items?select=deleted_via,deleted_by,deleted_at,catalog_items!inner(name)&household_id=eq.${HH}&catalog_items.name=eq.Tomatoes`))[0] || null;
    check("Wrap up (another member) drops Tomatoes: it leaves the observer's List with no ghost", wa === "ok" && !!goneTom?.ok && !wrapGhost, JSON.stringify({ untick: wa, gone: !!goneTom?.ok, ghost: wrapGhost }));
    check("… the server marks it a Wrap up, not a removal: deleted_via 'wrap_up', deleted_by still stamped", !!tomRow && !!tomRow.deleted_at && tomRow.deleted_via === "wrap_up" && !!tomRow.deleted_by, JSON.stringify(tomRow && { via: tomRow.deleted_via, by: !!tomRow.deleted_by, at: !!tomRow.deleted_at }));

    // ── wrap up, while away: the other member wraps up dropping Rice; back on the List, no line ──
    await o.evaluate(() => { location.hash = "#/home"; }); await sleep(1500);
    const wb = await wrapUpVia(q, "Spinach", "Rice");
    await sleep(3000);
    await o.evaluate(() => { location.hash = "#/shop"; }); await sleep(5000);
    const wrapLine = await o.evaluate(() => ({ line: document.querySelector(".op-since")?.textContent || null, ghosts: [...document.querySelectorAll(".op-ghost")].map((g) => g.textContent) }));
    const riceGone = (await rest("GET", `list_items?select=deleted_via,catalog_items!inner(name)&household_id=eq.${HH}&deleted_at=not.is.null&catalog_items.name=eq.Rice`))[0] || null;
    check("back on the List after a Wrap up dropped Rice: no line, no ghost", wb === "ok" && !wrapLine.line && wrapLine.ghosts.length === 0 && riceGone?.deleted_via === "wrap_up", JSON.stringify({ untick: wb, ...wrapLine, rice: riceGone?.deleted_via || null }));
    const rr = await rpc("get_list_removals", { p_household_id: HH, p_since: new Date(Date.now() - 30 * 60000).toISOString() });
    const leaked = (rr || []).map((r) => r.name).filter((n) => ["Tomatoes", "Rice", "Potatoes", "Spinach", "Carrots"].includes(n));
    check("… get_list_removals leaves both Wrap ups out (nor the bought rows)", leaked.length === 0, `removals ${JSON.stringify((rr || []).map((r) => r.name))}`);

    // ── own: the observer's own removal leaves no ghost ──
    await removeVia(o, "Eggs");
    await sleep(3000);
    check("the observer's own removal (its feeder's −) leaves no ghost", !(await o.evaluate(() => [...document.querySelectorAll(".op-ghost")].some((g) => g.textContent.includes("Eggs")))));
  } catch (e) {
    check("the walk ran to the end", false, e.message);
  } finally {
    // the List's lens is remembered on this browser profile: put it back on Aisles for the walks after this one
    if (o) await o.evaluate(() => [...document.querySelectorAll(".shop-seg button")].find((x) => x.textContent.trim() === "Aisles")?.click()).catch(() => {});
    if (o) { o.removeAllListeners("request"); await o.setRequestInterception(false).catch(() => {}); await o.close().catch(() => {}); }
    if (pb) { await q.goto("about:blank").catch(() => {}); pb.disconnect(); require("child_process").spawnSync("node", ["chrome.js", "stop"], { cwd: require("path").join(__dirname, ".."), env: { ...process.env, OP_PORT: process.env.OP_PAIR_PORT, OP_PROFILE: process.env.OP_PAIR_PROFILE }, timeout: 60000 }); }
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
