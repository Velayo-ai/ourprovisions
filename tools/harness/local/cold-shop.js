// cold-shop.js — where does a COLD load of #/shop land? (2026-11-29: "deployed dev lands on Home for #/shop").
// Signed in (the harness profile). Each case opens a NEW tab straight onto BASE#/shop and samples the hash and the
// shown screen (Our list / Home / …) at +1, +3, +6 s:
//   warm      — the origin's service worker and caches as they are
//   no-sw     — service workers + Cache Storage cleared for the origin first (localStorage and cookies kept)
//   no-hash   — BASE (no hash) first, then BASE#/shop in a new tab (an installed app / a bookmark of the root)
//   welcome   — op_list_welcome_seen cleared (the retired welcome's gate), then a cold #/shop: still no welcome card
// Every case: the retired new member welcome (.list-welcome, 2026-12-07) never shows.
// `remote` = the dev URL (or OP_BASE_URL); else the local build. Read-only: no writes.
const lib = require("../lib.js");
const REMOTE = process.argv[2] === "remote";
const BASE = REMOTE ? lib.DEV_URL : require("./use-local.js").LOCAL_URL;
const { sleep, log, connect } = lib;
let checks = 0, fails = 0;
const check = (name, ok, detail = "") => { checks++; if (!ok) fails++; log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`); };
const screen = (p) => p.evaluate(() => ({
  hash: location.hash,
  list: !!document.querySelector(".list-header, .list-guide"),
  welcome: !!document.querySelector(".list-welcome"),
  home: !!document.querySelector(".home-view, .home-card, .home-hero, [data-view=home]"),
  title: (document.querySelector(".list-title, h1, .page-title")?.innerText || "").trim().slice(0, 40),
  signedIn: !!(window.Clerk && window.Clerk.user),
}));
(async () => {
  const b = await connect();
  const origin = new URL(BASE).origin;
  const cases = ["warm", "no-sw", "no-hash", "welcome"];
  for (const c of cases) {
    const p = await b.newPage();
    await p.setViewport(lib.VIEWPORT);
    const cdp = await p.createCDPSession();
    if (c === "no-sw") await cdp.send("Storage.clearDataForOrigin", { origin, storageTypes: "service_workers,cache_storage" });
    if (c === "no-hash") { await p.goto(BASE, { waitUntil: "networkidle2" }); await sleep(2000); await p.close(); }
    const q = c === "no-hash" ? await b.newPage() : p;
    if (c === "no-hash") await q.setViewport(lib.VIEWPORT);
    if (c === "welcome") { await q.goto(origin + "/robots.txt").catch(() => {}); await q.evaluate(() => { for (const k of Object.keys(localStorage)) if (/list_welcome/.test(k)) localStorage.removeItem(k); }).catch(() => {}); }
    const t0 = Date.now();
    await q.goto(BASE + "#/shop", { waitUntil: "domcontentloaded" });
    const samples = [];
    for (const at of [1000, 3000, 6000]) { await sleep(Math.max(0, at - (Date.now() - t0))); samples.push({ at, ...(await screen(q)) }); }
    log(`${c}: ${samples.map((s) => `+${s.at / 1000}s ${s.hash} ${s.list ? "LIST" : s.home ? "HOME" : "?"} "${s.title}"${s.signedIn ? "" : " (signed out)"}`).join(" · ")}`);
    const last = samples[samples.length - 1];
    check(`${c}: a cold #/shop lands on the List and stays (hash #/shop, the list shown at +6 s), no welcome card`, last.hash === "#/shop" && last.list && !samples.some((s) => s.home && s.signedIn) && !samples.some((s) => s.welcome), JSON.stringify(samples.map((s) => [s.hash, s.list, s.home])));
    await q.close().catch(() => {});
    if (q !== p) await p.close().catch(() => {});
  }
  log(`${checks - fails}/${checks} ${fails ? "FAIL" : "ALL PASS"}`);
  b.disconnect();
})().catch((e) => { console.error(e); process.exit(1); });
