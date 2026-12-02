// dump-seed.js — what a harness house must hold (SPEC_parallel_testing Phase 2), read from Cody Test House as the dev
// test account: the standing asks (label, shelf noun, style, pick target, shelf items) and the staples. Writes
// tools/harness/house-seed.json (committed: item names and global catalog ids, no secrets). Read-only.
//   node local/dump-seed.js remote
const fs = require("fs");
const path = require("path");
const lib = require("../lib.js");
const { restFor } = require("./rest.js");
const HOUSE = process.env.OP_HOUSE || "Cody Test House";
const STANDING = ["Test", "Wagon", "Kid", "Five"];

(async () => {
  const b = await lib.connect(); const p = await lib.firstPage(b);
  const { rest } = restFor(p);
  const HH = (await rest("GET", `households?select=id&name=eq.${encodeURIComponent(HOUSE)}&deleted_at=is.null`))[0]?.id;
  if (!HH) throw new Error(`no ${HOUSE}`);
  const asks = await rest("GET", `asks?select=id,label,shelf_noun,screen_style,pick_target,created_at&household_id=eq.${HH}&deleted_at=is.null&order=created_at`);
  const out = { about: "The seed every harness house carries (Phase 2), dumped from Cody Test House by local/dump-seed.js. seed-house.js creates it the app's own way (create_ask; household_staples). Global catalog items only.", from: HOUSE, dumped: new Date().toISOString().slice(0, 10), asks: [], staples: [] };
  for (const a of asks.filter((x) => STANDING.includes(x.label))) {
    const shelf = await rest("GET", `ask_shelf_items?select=position,catalog_items(id,name,is_global)&ask_id=eq.${a.id}&order=position`);
    const items = shelf.map((s) => s.catalog_items).filter(Boolean);
    const custom = items.filter((i) => !i.is_global).map((i) => i.name);
    if (custom.length) throw new Error(`ask ${a.label} shelves custom items ${JSON.stringify(custom)} — a seed can only carry global items`);
    out.asks.push({ label: a.label, noun: a.shelf_noun, style: a.screen_style, target: a.pick_target, items: items.map((i) => ({ id: i.id, name: i.name })) });
  }
  const missing = STANDING.filter((l) => !out.asks.some((a) => a.label === l));
  if (missing.length) throw new Error(`standing asks missing in ${HOUSE}: ${missing.join(", ")}`);
  const st = await rest("GET", `household_staples?select=catalog_items(id,name,is_global)&household_id=eq.${HH}`);
  const sitems = st.map((s) => s.catalog_items).filter(Boolean);
  const customSt = sitems.filter((i) => !i.is_global).map((i) => i.name);
  if (customSt.length) throw new Error(`custom staples ${JSON.stringify(customSt)} — a seed can only carry global items`);
  out.staples = sitems.map((i) => ({ id: i.id, name: i.name })).sort((x, y) => x.name.localeCompare(y.name));
  fs.writeFileSync(path.join(__dirname, "..", "house-seed.json"), JSON.stringify(out, null, 2) + "\n");
  lib.log(`seed: ${out.asks.map((a) => `${a.label} (${a.style}, pick ${a.target}, ${a.items.length} items)`).join(" · ")} · ${out.staples.length} staples → house-seed.json`);
  b.disconnect();
})().catch((e) => { console.error("DUMP-SEED ERROR:", e.message); process.exit(1); });
