// place-rename.js — someone renames a place, and every open phone says so (Dan 2026-12-24; lib/placeNames). Two people:
// this walk's user (the house's first member) and the pair (OP_PAIR_USER in its own Chrome). Phone view 390×844.
//   1  the pair renames the place: this phone, untouched on Home, has the new name in the header within the 30 s
//      presence check (nothing tapped, no reload), and the place that's open hasn't changed
//   2  the pair renames it again: this phone opens Places → the row and the header both have it at once
//   3  a presence check sent before this phone's own rename, answered after it: its answer (the old name) is held on
//      this phone until the rename has saved, then let through → the header and Places keep the new name
//   4  this phone has Edit place open, the pair renames the place, this phone picks a photo and saves: what is sent has
//      no name in it, and the pair's name stays on the server, in the header and in Places
// The name is put back at the end, the photo taken off, whatever happened (and at the start, if a killed run left one).
// Run it after a reset, under the lock, with a pair: OP_LOCAL_PORT=3010 OP_HOUSE="Harness A" OP_PAIR_PORT=… \
//   OP_PAIR_PROFILE=… OP_PAIR_USER=harness-a2 node local/place-rename.js
const path = require("path");
const fs = require("fs");
const { spawnSync } = require("child_process");
const lib = require("../lib.js");
const houses = require("../houses.js");
const { restFor } = require("./rest.js");
const REMOTE = process.argv[2] === "remote";
const BASE = REMOTE ? (process.env.OP_BASE_URL || lib.DEV_URL) : require("./use-local.js").LOCAL_URL;
const HOUSE = process.env.OP_HOUSE || "Harness A";
const { sleep, log, connect, firstPage } = lib;
const VP = { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true };

let checks = 0, fails = 0;
const check = (name, ok, detail = "") => { checks++; if (!ok) fails++; log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`); };
const waitFor = async (fn, ms = 8000, step = 200) => { const t0 = Date.now(); let v; while (Date.now() - t0 < ms) { v = await fn(); if (v) return v; await sleep(step); } return v; };

// The pair's own harness Chrome (calm-front-door.js openPair): started, signed in as OP_PAIR_USER if it isn't.
async function openPair() {
  if (!process.env.OP_PAIR_PORT || !process.env.OP_PAIR_USER) throw new Error("no pair (OP_PAIR_PORT / OP_PAIR_USER): this walk needs the second member");
  const puppeteer = require("puppeteer-core");
  const dir = path.join(__dirname, "..");
  const env = { ...process.env, OP_PORT: process.env.OP_PAIR_PORT, OP_PROFILE: process.env.OP_PAIR_PROFILE };
  spawnSync("node", ["chrome.js", "start"], { cwd: dir, env, timeout: 60000 });
  const open = async () => {
    const pb = await puppeteer.connect({ browserURL: `http://127.0.0.1:${process.env.OP_PAIR_PORT}`, defaultViewport: VP });
    const q = await firstPage(pb);
    await q.goto(`${BASE}?pair=${Date.now()}#/home`, { waitUntil: "networkidle2" });
    await q.waitForFunction(() => window.Clerk && window.Clerk.loaded, { timeout: 30000 });
    return { pb, q };
  };
  let { pb, q } = await open();
  if (!(await q.evaluate(() => !!window.Clerk.user))) {
    pb.disconnect();
    spawnSync("node", [...(REMOTE ? [] : ["-r", "./local/use-local.js"]), "signin.js"], { cwd: dir, env: { ...env, OP_USER: process.env.OP_PAIR_USER, OP_HOUSE: HOUSE }, timeout: 180000 });
    ({ pb, q } = await open());
  }
  if (!(await q.evaluate(() => !!window.Clerk.user))) throw new Error(`the pair (${process.env.OP_PAIR_USER}) could not sign in`);
  return { pb, q };
}

(async () => {
  const b = await connect(); const p = await firstPage(b);
  await p.setViewport(VP);
  const HH = (houses.load().houses[HOUSE] || {}).id;
  if (!HH) throw new Error(`${HOUSE} isn't in houses.json`);
  // The gate for part 3: while __holdNext is set, the next get_my_households is answered by the server as usual and its
  // answer kept from the app until __release().
  await p.evaluateOnNewDocument(() => {
    const real = window.fetch.bind(window);
    window.__held = { got: false, delivered: false, body: null };
    window.fetch = async (...a) => {
      const url = String((a[0] && a[0].url) || a[0]);
      if (!window.__holdNext || !/rpc\/get_my_households/.test(url)) return real(...a);
      window.__holdNext = false;
      const gate = new Promise((r) => { window.__release = r; });
      const res = await real(...a);
      window.__held.body = await res.clone().text(); window.__held.got = true;
      await gate;
      window.__held.delivered = true;
      return res;
    };
  });
  const { rest, storage } = restFor(p);
  const photoOff = async () => {
    await rest("PATCH", `households?id=eq.${HH}`, { photo_path: null, photo_position_x: 50, photo_position_y: 50, photo_zoom: 100 });
    await storage("DELETE", `household-photos/${HH}/header.jpg`).catch((e) => log(`NOTE  photo delete: ${e.message}`));
  };
  const photoNow = async () => (await rest("GET", `households?select=photo_path&id=eq.${HH}`))[0]?.photo_path || null;
  const rename = (r, name) => r("PATCH", `households?id=eq.${HH}`, { name });
  const nameNow = async () => (await rest("GET", `households?select=name&id=eq.${HH}`))[0]?.name;
  const header = () => p.evaluate(() => (document.querySelector('button[aria-label="Manage place"]')?.textContent || "").trim());
  const placesRow = () => p.evaluate((id) => (document.getElementById(`hh-name-${id}`)?.textContent || "").trim() || null, HH);
  const openPlace = () => p.evaluate(() => localStorage.getItem(`activeHouseholdId:${window.Clerk.user.id}`));
  const tapHeader = () => p.evaluate(() => document.querySelector('button[aria-label="Manage place"]').click());
  const closePlaces = () => p.evaluate(() => document.querySelector('.op-places-sheet button[aria-label="Close"]')?.click());
  const stamp = String(Date.now()).slice(-5);
  let pair = null;
  try {
    if ((await nameNow()) !== HOUSE) { log(`the place was left as "${await nameNow()}": put back`); await rename(rest, HOUSE); }
    if (await photoNow()) { log("a header photo was left by a killed run: taken off"); await photoOff(); }
    pair = await openPair();
    const { rest: qrest } = restFor(pair.q);
    await p.evaluate((hh) => localStorage.setItem(`activeHouseholdId:${window.Clerk.user.id}`, hh), HH);
    await p.goto(`${BASE}?pr=${Date.now()}#/home`, { waitUntil: "networkidle2" });
    await waitFor(async () => (await header()) === HOUSE, 15000);
    check(`this phone is in ${HOUSE}`, (await header()) === HOUSE, await header());

    // 1. the pair renames it; this phone isn't touched
    const one = `Rename one ${stamp}`;
    await p.evaluate(() => { window.__sameLoad = true; });
    await rename(qrest, one);
    const t1 = Date.now();
    await waitFor(async () => (await header()) === one, 40000, 500);
    check("1: the other member's rename reaches this phone's header with the 30 s check, nothing tapped", (await header()) === one, `${await header()} after ${((Date.now() - t1) / 1000).toFixed(1)} s`);
    check("1: no reload, and the same place is open", (await p.evaluate(() => window.__sameLoad === true)) && (await openPlace()) === HH);

    // 2. again; this phone opens Places
    const two = `Rename two ${stamp}`;
    await rename(qrest, two);
    const before = await header();
    await tapHeader();
    const t2 = Date.now();
    await waitFor(async () => (await placesRow()) === two && (await header()) === two, 5000, 100);
    check("2: opening Places brings the new name to its row and to the header at once", before === one && (await placesRow()) === two && (await header()) === two,
      `before "${before}"; row "${await placesRow()}", header "${await header()}", ${Date.now() - t2} ms`);
    check("2: the same place is open", (await openPlace()) === HH);

    // 3. a check sent before my own rename, answered after it
    await closePlaces(); await sleep(5500);   // an asked-for check runs at most once in 5 s
    await p.evaluate(() => { window.__holdNext = true; });
    await tapHeader();
    const got = await waitFor(() => p.evaluate(() => window.__held.got), 15000);
    const heldOld = await p.evaluate((id, n) => { try { return JSON.parse(window.__held.body).some((r) => Object.values(r).includes(id) && Object.values(r).includes(n)); } catch (e) { return false; } }, HH, two);
    check("3: a check is on its way, holding the old name", !!got && heldOld);
    const three = `Rename three ${stamp}`;
    await p.evaluate(() => document.querySelector('button[aria-labelledby^="hh-verb-edit"]').click());
    const typed = await waitFor(() => p.evaluate((from, to) => {
      const inp = [...document.querySelectorAll("input")].find((i) => i.value === from && i.offsetParent);
      if (!inp) return false;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(inp, to);
      inp.dispatchEvent(new Event("input", { bubbles: true }));
      return true;
    }, two, three), 6000);
    await sleep(300);
    await p.evaluate(() => [...document.querySelectorAll("button")].find((x) => x.textContent.trim() === "Save" && x.offsetParent)?.click());
    await waitFor(async () => (await header()) === three, 8000);
    check("3: my own rename saved (Edit place → Save)", !!typed && (await header()) === three && (await nameNow()) === three, await header());
    await sleep(1500);   // the save's own refresh
    await p.evaluate(() => window.__release && window.__release());
    await waitFor(() => p.evaluate(() => window.__held.delivered), 3000);
    const seen = new Set();
    for (let i = 0; i < 20; i++) { seen.add(await header()); await sleep(150); }
    if (!(await placesRow())) { await tapHeader(); await sleep(600); }
    check("3: the old answer arrives and the header keeps the new name", (await p.evaluate(() => window.__held.delivered)) && seen.size === 1 && seen.has(three), [...seen].join(" / "));
    check("3: Places keeps it too, the same place open", (await placesRow()) === three && (await openPlace()) === HH, String(await placesRow()));

    // 4. Edit place open here, renamed there, a photo saved here
    if (!(await placesRow())) { await tapHeader(); await sleep(600); }
    await p.evaluate(() => document.querySelector('button[aria-labelledby^="hh-verb-edit"]').click());
    const nameField = (v) => p.evaluate((x) => [...document.querySelectorAll("input")].some((i) => i.value === x && i.offsetParent), v);
    const editOpen = await waitFor(() => nameField(three), 6000);
    const four = `Rename four ${stamp}`;
    await rename(qrest, four);
    const jpg = path.join(__dirname, "..", "out", "place-rename.jpg"); fs.mkdirSync(path.dirname(jpg), { recursive: true });
    fs.writeFileSync(jpg, Buffer.from(await p.evaluate(() => {
      const c = document.createElement("canvas"); c.width = 900; c.height = 500; const x = c.getContext("2d");
      x.fillStyle = "#2F7D7A"; x.fillRect(0, 0, 900, 500); x.fillStyle = "#C9A97A"; x.fillRect(100, 100, 300, 200);
      return c.toDataURL("image/jpeg", 0.85).split(",")[1];
    }), "base64"));
    const input = await p.evaluateHandle(() => {
      const save = [...document.querySelectorAll("button")].find((x) => x.textContent.trim() === "Save" && x.offsetParent);
      let n = save; while (n && !n.querySelector('input[type="file"]')) n = n.parentElement;
      return n && n.querySelector('input[type="file"]');
    });
    await input.asElement().uploadFile(jpg); await sleep(800);
    const stillOld = await nameField(three);
    const sent = [];
    const onReq = (r) => { if (r.method() === "PATCH" && /\/rest\/v1\/households\?/.test(r.url())) sent.push(JSON.parse(r.postData() || "{}")); };
    p.on("request", onReq);
    await p.evaluate(() => [...document.querySelectorAll("button")].find((x) => x.textContent.trim() === "Save" && x.offsetParent)?.click());
    const saved = await waitFor(photoNow, 20000, 500);
    await waitFor(async () => !(await nameField(three)) && (await header()) === four, 8000);
    p.off("request", onReq);
    check("4: Edit place was open with the old name in its field when the place was renamed elsewhere", !!editOpen && stillOld);
    check("4: a photo saved from it sends the photo and no name", !!saved && sent.length === 1 && !!sent[0].photo_path && !("name" in sent[0]), JSON.stringify(sent));
    check("4: the other member's name stays: on the server, in the header and in Places", (await nameNow()) === four && (await header()) === four && (await placesRow()) === four,
      `server "${await nameNow()}", header "${await header()}", row "${await placesRow()}"`);
  } finally {
    await photoOff().catch((e) => log(`could not take the photo off: ${e.message}`));
    check("tidy: no header photo", (await photoNow().catch(() => "?")) === null);
    await rename(rest, HOUSE).catch((e) => log(`could not put the name back: ${e.message}`));
    check("tidy: the place has its own name again", (await nameNow().catch(() => null)) === HOUSE);
    await p.goto("about:blank").catch(() => {});
    if (pair) { await pair.q.goto("about:blank").catch(() => {}); pair.pb.disconnect(); }
    b.disconnect();
  }
  log(`${checks - fails}/${checks} ${fails ? "FAIL" : "ALL PASS"}`);
  process.exit(fails ? 1 : 0);
})().catch((e) => { log(`FAIL  place-rename: ${e.message.split("\n")[0]}`); log(`${checks - fails}/${checks + 1} FAIL`); process.exit(1); });
