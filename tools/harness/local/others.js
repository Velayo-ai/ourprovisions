// CHANGES BY OTHERS, IN PLACE (one add, 2026-11-28) — two sessions on the dev DB.
//   ACTOR    the harness tab (the test account) makes real changes through the app: adds, a removal, a check-off.
//   OBSERVER a second window of the app, on the List (A–Z), as "another phone". The test house has one member, so
//            the observer's READS are rewritten for the walk's own items to come from a second member, "Paige Test":
//            the list RPC's added_by, the member list + profiles, and the check events' user_id. No write is faked.
// Checks (on the observer, never a toast):
//   arrival   Bananas (added by "Paige") arrives with the glow and "Added by Paige"
//   ghost     Apples, taken off by the actor, fades as a struck-through ghost reading "Removed" (removals don't record
//             who); the ghost is gone after ~3 s
//   checked   Carrots, checked by "Paige", shows "✓ Paige" in the In cart tray
//   since     the observer away (Home) while Eggs is added and Bananas removed → back on the List, Eggs arrives in
//             place (the glow, "Added by Paige", a "New" tag that clears); no summary line, and nothing for Bananas
//             (removals say nothing until deleted_by names the remover) — 2026-11-29
//   own       the observer's own removal (its feeder's −) leaves no ghost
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

async function rewriteAsPaige(o) {
  const checkedIds = new Set();
  await o.setRequestInterception(true);
  o.on("request", async (r) => {
    const u = r.url();
    const kind = r.method() === "POST" && /\/rest\/v1\/rpc\/get_list_items_for_household/.test(u) ? "list"
      : r.method() === "GET" && /\/rest\/v1\/household_members\?/.test(u) ? "members"
      : r.method() === "POST" && /\/rest\/v1\/rpc\/get_household_member_profiles/.test(u) ? "profiles"
      : r.method() === "GET" && /\/rest\/v1\/list_item_events\?/.test(u) ? "events" : null;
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
      }
      r.respond({ status: res.status, contentType: "application/json", headers: { "access-control-allow-origin": new URL(BASE).origin, "access-control-allow-credentials": "true" }, body: JSON.stringify(data) });
    } catch (e) { r.continue().catch(() => {}); }
  });
}

const addVia = async (p, name) => {
  await nav.openFeeder(p, BASE);
  await p.type(".item-picker .item-search-field input", name, { delay: 12 }); await sleep(600);
  await p.evaluate((name) => { const r = [...document.querySelectorAll(".item-picker .pick-row")].find((x) => (x.querySelector(".pick-name")?.innerText || "").replace(/^★\s*/, "").trim() === name); (r?.querySelector(".pick-hit") || r)?.click(); }, name);
  await sleep(1500); await nav.closeFeeder(p); await sleep(400);
};
const removeVia = async (p, name) => {
  await nav.openFeeder(p, BASE);
  await p.type(".item-picker .item-search-field input", name, { delay: 12 }); await sleep(600);
  await p.evaluate((name) => { const r = [...document.querySelectorAll(".item-picker .pick-row")].find((x) => (x.querySelector(".pick-name")?.innerText || "").replace(/^★\s*/, "").trim() === name); r?.querySelector('button[aria-label="One fewer"]')?.click(); }, name);
  await sleep(1500); await nav.closeFeeder(p); await sleep(400);
};
const waitFor = async (p, fn, arg, ms = 8000) => { const t0 = Date.now(); let v; while (Date.now() - t0 < ms) { v = await p.evaluate(fn, arg); if (v && v.ok) return { ...v, at: Date.now() - t0 }; await sleep(150); } return v; };

(async () => {
  const b = await connect(); const p = await firstPage(b);
  await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const { rest, rpc } = restFor(p);
  await p.goto(BASE + "#/shop", { waitUntil: "networkidle2" }); await sleep(2500);
  const HH = (await rest("GET", `households?select=id&name=eq.${encodeURIComponent(HOUSE)}&deleted_at=is.null`))[0]?.id;
  let o = null;
  try {
    // set-up: the actor puts Apples and Carrots on the list (its own)
    await addVia(p, "Apples"); await addVia(p, "Carrots");
    // the observer: a second window, on the List, A–Z
    const bc = await b.target().createCDPSession();
    const { targetId } = await bc.send("Target.createTarget", { url: "about:blank", newWindow: true });
    o = await (await b.waitForTarget((x) => x._targetId === targetId, { timeout: 10000 })).page();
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
    check("set-up: the observer's list shows Apples and Carrots", start.includes("Apples") && start.includes("Carrots"), JSON.stringify(start));

    // ── arrival: Bananas, added by "Paige" ──
    await addVia(p, "Bananas");
    const arr = await waitFor(o, () => { const r = [...document.querySelectorAll(".list-item")].find((x) => x.querySelector(".li-name")?.firstChild?.textContent.trim() === "Bananas"); return r ? { ok: r.classList.contains("op-arrive") && /Added by Paige/.test(r.querySelector(".op-by")?.textContent || "") && !!r.querySelector(".op-new"), glow: r.classList.contains("op-arrive"), by: r.querySelector(".op-by")?.textContent || null, isNew: r.querySelector(".op-new")?.textContent || null } : null; }, null, 9000);
    check("another member's add arrives with the glow, \"Added by Paige\" and \"New\" — no toast", !!arr?.ok && !(await o.$(".op-toast")), JSON.stringify(arr));

    // ── ghost: Apples, taken off by the actor ──
    await removeVia(p, "Apples");
    const gh = await waitFor(o, () => { const g = [...document.querySelectorAll(".list-item.op-ghost")].find((x) => x.querySelector(".op-ghost-name")?.textContent.trim() === "Apples"); return g ? { ok: true, by: g.querySelector(".op-ghost-by")?.textContent, struck: getComputedStyle(g.querySelector(".op-ghost-name")).textDecorationLine } : null; }, null, 9000);
    check("a removal by someone else fades as a struck-through ghost reading \"Removed\"", !!gh?.ok && gh.by === "Removed" && /line-through/.test(gh.struck || ""), JSON.stringify(gh));
    await sleep(3400);
    check("… and the ghost is gone after ~3 s", !(await o.evaluate(() => [...document.querySelectorAll(".op-ghost")].length)));

    // ── checked: Carrots, by "Paige" ──
    await p.evaluate(() => { const r = [...document.querySelectorAll(".list-item")].find((x) => x.querySelector(".li-name")?.firstChild?.textContent.trim() === "Carrots"); r?.querySelector(".shop-check")?.click(); });
    await sleep(2500);
    await o.evaluate(() => { const h = document.querySelector(".in-cart-tray .tray-head"); if (h && h.getAttribute("aria-expanded") !== "true") h.click(); });
    const ck = await waitFor(o, () => { const r = [...document.querySelectorAll(".in-cart-tray .tray-body .list-item")].find((x) => x.querySelector(".li-name")?.textContent.trim() === "Carrots"); if (!r) { const h = document.querySelector(".in-cart-tray .tray-head"); if (h && h.getAttribute("aria-expanded") !== "true") h.click(); return null; } return { ok: /✓ Paige/.test(r.querySelector(".tray-by")?.textContent || ""), by: r.querySelector(".tray-by")?.textContent || null }; }, null, 12000);
    check("their check-off shows checked, with their name (\"✓ Paige\") in the In cart tray", !!ck?.ok, JSON.stringify(ck));

    // ── since you were here ──
    await o.evaluate(() => { location.hash = "#/home"; }); await sleep(1500);
    await addVia(p, "Eggs"); await removeVia(p, "Bananas");
    await sleep(4000);   // the observer's polls carry both while it's away
    await o.evaluate(() => { location.hash = "#/shop"; });
    // looked at straight away: the glow fades in ~1.2 s, the tags hold ARRIVAL_LABEL_MS (4 s)
    const seen = await waitFor(o, () => { const r = [...document.querySelectorAll(".list-item")].find((x) => x.querySelector(".li-name")?.firstChild?.textContent.trim() === "Eggs"); return r ? { ok: r.classList.contains("op-arrive") && /Added by Paige/.test(r.querySelector(".op-by")?.textContent || "") && r.querySelector(".op-new")?.textContent === "New", glow: r.classList.contains("op-arrive"), by: r.querySelector(".op-by")?.textContent || null, isNew: r.querySelector(".op-new")?.textContent || null } : null; }, null, 3000);
    check("back on the List: Eggs (added while away) arrives in place — the glow, \"Added by Paige\", \"New\"", !!seen?.ok, JSON.stringify(seen));
    const extras = await o.evaluate(() => ({ since: !!document.querySelector(".op-since"), toast: document.querySelector(".op-toast")?.textContent || null, ghosts: [...document.querySelectorAll(".op-ghost")].map((g) => g.textContent) }));
    check("… no summary line, no toast, and nothing for Bananas (a removal while away says nothing yet)", !extras.since && !extras.toast && extras.ghosts.length === 0, JSON.stringify(extras));
    await sleep(4600);
    const cleared = await o.evaluate(() => { const r = [...document.querySelectorAll(".list-item")].find((x) => x.querySelector(".li-name")?.firstChild?.textContent.trim() === "Eggs"); return r ? { isNew: !!r.querySelector(".op-new"), glow: r.classList.contains("op-arrive") } : null; });
    check("… then the tag clears (shown the first time only)", !!cleared && !cleared.isNew && !cleared.glow, JSON.stringify(cleared));
    await o.evaluate(() => { location.hash = "#/home"; }); await sleep(1200); await o.evaluate(() => { location.hash = "#/shop"; }); await sleep(3500);
    const again = await o.evaluate(() => [...document.querySelectorAll(".op-new")].length);
    check("… and coming back again, it isn't New any more", again === 0, `New tags ${again}`);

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
