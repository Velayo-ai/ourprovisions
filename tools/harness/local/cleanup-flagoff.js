// Removes the custom catalog items flagoff-extra.js leaves behind ("Flagoff Zucchini <n>") from the test house,
// through the app's own delete (delete_custom_catalog_item, what Browse's Delete calls), as the test account; then
// reads the house back: no live "Flagoff …" catalog row, and nothing of theirs on the list. Dev only.
//   node local/cleanup-flagoff.js [remote]
const lib = require("../lib.js");
const { restFor } = require("./rest.js");
const REMOTE = process.argv[2] === "remote";
const BASE = REMOTE ? lib.DEV_URL : require("./use-local.js").LOCAL_URL;
const HOUSE = process.env.OP_HOUSE || "Cody Test House";
const { log, connect, firstPage } = lib;

(async () => {
  const b = await connect(); const p = await firstPage(b);
  if (!p.url().startsWith(BASE)) await p.goto(BASE + "#/home", { waitUntil: "networkidle2" });
  const { rest, rpc } = restFor(p);
  const HH = (await rest("GET", `households?select=id&name=eq.${encodeURIComponent(HOUSE)}&deleted_at=is.null`))[0]?.id;
  if (!HH) throw new Error(`no household ${HOUSE}`);
  const find = () => rest("GET", `catalog_items?select=id,name,is_global&household_id=eq.${HH}&name=like.Flagoff*&deleted_at=is.null`);
  const before = await find();
  log(`found ${before.length}: ${JSON.stringify(before.map((r) => r.name))}`);
  for (const r of before) {
    if (r.is_global) { log(`skip ${r.name}: a seed item`); continue; }
    await rpc("delete_custom_catalog_item", { p_household_id: HH, p_catalog_item_id: r.id }).then(() => log(`deleted ${r.name}`)).catch((e) => log(`delete ${r.name}: ${e.message}`));
  }
  const after = await find();
  const ids = before.map((r) => r.id);
  const listed = ids.length ? await rest("GET", `list_items?select=id&household_id=eq.${HH}&catalog_item_id=in.(${ids.join(",")})&deleted_at=is.null`) : [];
  log(`${after.length === 0 && listed.length === 0 ? "PASS" : "FAIL"}  read back: ${after.length} "Flagoff …" catalog rows, ${listed.length} list rows of theirs`);
  b.disconnect();
})().catch((e) => { console.error(e); process.exit(1); });
