// Tidy: named asks off the test house, the app's own way (deleteAsk: asks.deleted_at / deleted_by), read back.
//   node local/delete-asks.js remote Pair Twin
const lib = require("../lib.js"); const { restFor } = require("./rest.js");
const BASE = process.argv[2] === "remote" ? lib.DEV_URL : require("./use-local.js").LOCAL_URL;
const labels = process.argv.slice(3);
(async () => { const b = await lib.connect(); const p = await lib.firstPage(b);
  await p.goto(BASE + "#/home", { waitUntil: "networkidle2" });
  const { rest } = restFor(p);
  const HH = (await rest("GET", `households?select=id&name=eq.${encodeURIComponent(process.env.OP_HOUSE || "Cody Test House")}&deleted_at=is.null`))[0]?.id;
  const me = await p.evaluate(() => null);
  for (const l of labels) {
    for (const a of await rest("GET", `asks?select=id&household_id=eq.${HH}&label=eq.${encodeURIComponent(l)}&deleted_at=is.null`)) {
      await rest("PATCH", `asks?id=eq.${a.id}&household_id=eq.${HH}&deleted_at=is.null`, { deleted_at: new Date().toISOString() }, "return=minimal").catch((e) => lib.log(`delete ${l}: ${e.message}`));
    }
  }
  const left = await rest("GET", `asks?select=label&household_id=eq.${HH}&deleted_at=is.null`);
  lib.log(`live asks now: ${JSON.stringify(left.map((a) => a.label))}`); void me; b.disconnect(); })().catch((e) => { console.error(e); process.exit(1); });
