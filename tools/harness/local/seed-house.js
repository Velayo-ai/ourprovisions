// seed-house.js — what every harness house carries (house-seed.json, dumped from Cody Test House), written the app's own
// way as the house's owner (SPEC_parallel_testing Phase 2.1): the standing asks through create_ask (the app's createAsk),
// the staples through household_staples inserts (the app's toggleStaple). Idempotent; read back; never touches a house
// outside houses.json (the house must be recorded and the user a member of it).
//   OP_HOUSE="Harness B" node local/seed-house.js remote        (in that house's harness Chrome, signed in as its user)
const crypto = require("crypto");
const lib = require("../lib.js");
const houses = require("../houses.js");
const SEED = require("../house-seed.json");
const { restFor } = require("./rest.js");
const REMOTE = process.argv[2] === "remote";
const BASE = REMOTE ? lib.DEV_URL : require("./use-local.js").LOCAL_URL;
const { log, connect, firstPage } = lib;

(async () => {
  const h = houses.current();
  if (!h || !h.id) { log(`seed-house: REFUSED  ${process.env.OP_HOUSE} is not a recorded house in houses.json`); process.exit(2); }
  if (h.name === houses.DEFAULT) { log(`seed-house: REFUSED  ${h.name} is the seed's source, not a target`); process.exit(2); }
  const b = await connect(); const p = await firstPage(b);
  await p.goto(`${BASE}?sh=${Date.now()}#/home`, { waitUntil: "networkidle2" });
  const { rest, rpc } = restFor(p);
  const HH = (await rest("GET", `households?select=id,name&id=eq.${h.id}&deleted_at=is.null`))[0];
  if (!HH || HH.name !== h.name) throw new Error(`the signed-in user can't see ${h.name} (${h.id.slice(0, 8)}…)`);
  const asks = async () => rest("GET", `asks?select=id,label,pick_target,screen_style&household_id=eq.${h.id}&deleted_at=is.null`);
  let made = 0;
  for (const a of SEED.asks) {
    if ((await asks()).some((x) => x.label === a.label)) continue;
    await rpc("create_ask", { p_id: crypto.randomUUID(), p_household_id: h.id, p_label: a.label, p_shelf_noun: a.noun || null, p_screen_style: a.style, p_pick_target: a.target, p_catalog_item_ids: a.items.map((i) => i.id) });
    made++;
  }
  const have = new Set((await rest("GET", `household_staples?select=catalog_item_id&household_id=eq.${h.id}`)).map((s) => s.catalog_item_id));
  let starred = 0;
  for (const s of SEED.staples) if (!have.has(s.id)) { await rest("POST", "household_staples", { household_id: h.id, catalog_item_id: s.id }, "return=minimal"); starred++; }
  // read back: every seed ask with its shelf, every seed staple
  const got = await asks();
  const bad = [];
  for (const a of SEED.asks) {
    const x = got.find((g) => g.label === a.label);
    if (!x) { bad.push(`no ask ${a.label}`); continue; }
    const shelf = (await rest("GET", `ask_shelf_items?select=catalog_item_id&ask_id=eq.${x.id}`)).map((s) => s.catalog_item_id).sort();
    if (JSON.stringify(shelf) !== JSON.stringify(a.items.map((i) => i.id).sort()) || x.pick_target !== a.target || x.screen_style !== a.style) bad.push(`ask ${a.label} differs from the seed`);
  }
  const st = new Set((await rest("GET", `household_staples?select=catalog_item_id&household_id=eq.${h.id}`)).map((s) => s.catalog_item_id));
  const missing = SEED.staples.filter((s) => !st.has(s.id)).map((s) => s.name);
  if (missing.length) bad.push(`staples missing ${JSON.stringify(missing)}`);
  log(`seed-house: ${bad.length ? "FAIL" : "PASS"}  ${h.name} — asks ${got.map((g) => g.label).sort().join(",")} (made ${made}) · staples ${st.size} (added ${starred})${bad.length ? ` · ${bad.join("; ")}` : ""}`);
  await p.goto("about:blank").catch(() => {});
  b.disconnect();
  process.exitCode = bad.length ? 1 : 0;
})().catch((e) => { log(`seed-house: FAIL  ${e.message.split("\n")[0]}`); process.exit(1); });
