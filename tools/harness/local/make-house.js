// make-house.js — a harness house made the app's own way (SPEC_parallel_testing Phase 2). Run in a harness Chrome
// signed in as the house's user (signin.js with OP_USER=<user>; that first sign-in bootstraps the user's "My Household").
//   OP_HOUSE="Harness A" node local/make-house.js remote
// If the user's only place is the bootstrap's "My Household", it is renamed to OP_HOUSE through the app — Manage place →
// the place's edit → Edit place → the name → Save (saveEditHousehold) — and read back. If the user already has a place
// of that name, nothing changes. Cody Test House (user TEST) is only recorded. Either way houses.json gets its id.
// Refuses (exit 2) anything else: several places, or a single place of another name — a person decides those.
const lib = require("../lib.js");
const houses = require("../houses.js");
const { restFor } = require("./rest.js");
const REMOTE = process.argv[2] === "remote";
const BASE = REMOTE ? lib.DEV_URL : require("./use-local.js").LOCAL_URL;
const { sleep, log, connect, firstPage } = lib;
const NAME = process.env.OP_HOUSE;

(async () => {
  if (!NAME || !houses.load().houses[NAME]) throw new Error(`OP_HOUSE must name a house in houses.json (got ${NAME || "nothing"})`);
  const b = await connect(); const p = await firstPage(b);
  await p.goto(`${BASE}?mh=${Date.now()}#/home`, { waitUntil: "networkidle2" });
  await p.waitForFunction(() => window.Clerk && window.Clerk.loaded, { timeout: 30000 });
  if (!(await p.evaluate(() => !!window.Clerk.user))) throw new Error("signed out — run signin.js with this house's OP_USER first");
  const clerkId = await p.evaluate(() => window.Clerk.user.id);
  const { rest } = restFor(p);
  let me = null;
  for (let i = 0; i < 20 && !me; i++) { me = (await rest("GET", `users?select=id&clerk_id=eq.${encodeURIComponent(clerkId)}`))[0]?.id; if (!me) await sleep(1500); }
  if (!me) throw new Error("no users row yet (the bootstrap hasn't run)");
  const mine = async () => (await rest("GET", `household_members?select=household_id,households(name,deleted_at)&user_id=eq.${me}&deleted_at=is.null`))
    .filter((m) => m.households && !m.households.deleted_at).map((m) => ({ id: m.household_id, name: m.households.name }));
  let places = await mine();
  log(`this user's places: ${JSON.stringify(places.map((x) => x.name))}`);
  let hit = places.find((x) => x.name === NAME);
  if (!hit) {
    // OP_RENAME_FROM: a repair a person asked for (the one place's current name); never the legacy house's own id
    const from = process.env.OP_RENAME_FROM || "My Household";
    const legacy = houses.load().houses[houses.DEFAULT]?.id;
    if (from !== "My Household" && (!legacy || places.some((x) => x.id === legacy))) { log(`make-house: REFUSED  rename from "${from}" needs the legacy house's id recorded first, and never renames it`); b.disconnect(); process.exit(2); }
    if (places.length !== 1 || places[0].name !== from) {
      log(`make-house: REFUSED  ${NAME} — the user has ${places.length} place(s), not one "My Household"; a person decides`);
      b.disconnect(); process.exit(2);
    }
    // the app's own rename: Manage place → the row's edit → Edit place → name → Save
    await p.waitForSelector('button[aria-label="Manage place"]', { visible: true, timeout: 30000 });
    await p.evaluate(() => document.querySelector('button[aria-label="Manage place"]').click()); await sleep(1200);
    if (!(await p.evaluate(() => { const x = document.querySelector('button[aria-labelledby^="hh-verb-edit"]'); if (x) x.click(); return !!x; }))) throw new Error("no edit on the place row");
    await sleep(1200);
    const typed = await p.evaluate((name, from) => {
      const inp = [...document.querySelectorAll("input")].find((i) => i.value === from && i.offsetParent);
      if (!inp) return false;
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
      set.call(inp, name); inp.dispatchEvent(new Event("input", { bubbles: true }));
      return true;
    }, NAME, from);
    if (!typed) throw new Error(`Edit place has no name field reading ${from}`);
    await sleep(400);
    if (!(await p.evaluate(() => { const x = [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === "Save" && b.offsetParent); if (x) x.click(); return !!x; }))) throw new Error("no Save on Edit place");
    for (let i = 0; i < 20; i++) { await sleep(1000); places = await mine(); hit = places.find((x) => x.name === NAME); if (hit) break; }
    if (!hit) throw new Error(`renamed, but no place called ${NAME} read back (${JSON.stringify(places.map((x) => x.name))})`);
    log(`renamed ${from} → ${NAME} through Edit place`);
  }
  houses.record(NAME, { id: hit.id });
  log(`make-house: PASS  ${NAME} ${hit.id.slice(0, 8)}… recorded in houses.json`);
  await p.goto("about:blank").catch(() => {});
  b.disconnect();
})().catch((e) => { log(`make-house: FAIL  ${e.message.split("\n")[0]}`); process.exit(1); });
