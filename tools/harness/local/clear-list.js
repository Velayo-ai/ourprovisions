// Tidy: every row on the test house's list off (the app's own RPC), read back. Signed in at BASE.
const lib = require("../lib.js"); const { restFor } = require("./rest.js");
const BASE = process.argv[2] === "remote" ? lib.DEV_URL : require("./use-local.js").LOCAL_URL;
(async () => { const b = await lib.connect(); const p = await lib.firstPage(b);
  await p.goto(BASE + "#/home", { waitUntil: "networkidle2" });
  const { rest, rpc } = restFor(p);
  const HH = (await rest("GET", `households?select=id&name=eq.${encodeURIComponent(process.env.OP_HOUSE || "Cody Test House")}&deleted_at=is.null`))[0]?.id;
  for (const r of await rest("GET", `list_items?select=catalog_item_id&household_id=eq.${HH}&quantity=gt.0&deleted_at=is.null`)) await rpc("remove_list_item", { p_household_id: HH, p_catalog_item_id: r.catalog_item_id }).catch((e) => lib.log(e.message));
  lib.log(`list rows left: ${(await rest("GET", `list_items?select=id&household_id=eq.${HH}&quantity=gt.0&deleted_at=is.null`)).length}`);
  b.disconnect(); })().catch((e) => { console.error(e); process.exit(1); });
