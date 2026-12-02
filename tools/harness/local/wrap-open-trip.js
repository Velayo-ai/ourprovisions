// Tidy: an open shopping trip left by a walk's check-offs is ended the app's way — one item on, checked, "Wrap up
// trip →" (skipping the store question) — then the trip and the list are read back. Flag-on build; local or `remote`.
const lib = require("../lib.js");
const { restFor } = require("./rest.js");
const nav = require("../oneadd-nav.js");
const REMOTE = process.argv[2] === "remote";
const BASE = REMOTE ? lib.DEV_URL : require("./use-local.js").LOCAL_URL;
const HOUSE = process.env.OP_HOUSE || "Cody Test House";
const { sleep, log, connect, firstPage } = lib;
(async () => {
  const b = await connect(); const p = await firstPage(b);
  await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await p.goto(BASE + "#/shop", { waitUntil: "networkidle2" }); await sleep(2500);
  const { rest } = restFor(p);
  const HH = (await rest("GET", `households?select=id&name=eq.${encodeURIComponent(HOUSE)}&deleted_at=is.null`))[0]?.id;
  const open = async () => rest("GET", `shopping_sessions?select=id,started_at&household_id=eq.${HH}&ended_at=is.null`);
  log(`open trips before: ${JSON.stringify(await open())}`);
  if ((await open()).length) {
    await nav.feederAdd(p, BASE, 1); await sleep(1500);
    await p.evaluate(() => document.querySelector(".list-item .shop-check")?.click()); await sleep(6500);
    await p.evaluate(() => document.querySelector(".all-done-btn")?.click()); await sleep(2500);
    for (let i = 0; i < 3; i++) { const t = await lib.clickText(p, /^(Skip|Not now|Wrap up|Done)/); if (t) log(`tapped ${t}`); await sleep(1500); }
  }
  const lr = await rest("GET", `list_items?select=id,status&household_id=eq.${HH}&quantity=gt.0&deleted_at=is.null`);
  log(`open trips after: ${JSON.stringify(await open())} · live list rows: ${lr.length}`);
  b.disconnect();
})().catch((e) => { console.error(e); process.exit(1); });
