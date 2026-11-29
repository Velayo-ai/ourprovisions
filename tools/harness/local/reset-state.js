// Tidy between walks: the List lens back to Aisles on this browser profile (op_shop_lens), at BASE.
const lib = require("../lib.js");
const BASE = process.argv[2] === "remote" ? lib.DEV_URL : require("./use-local.js").LOCAL_URL;
(async () => { const b = await lib.connect(); const p = await lib.firstPage(b);
  await p.goto(BASE + "#/home", { waitUntil: "networkidle2" });
  await p.evaluate(() => { try { localStorage.setItem("op_shop_lens", "aisles"); } catch (e) {} });
  lib.log(`lens: ${await p.evaluate(() => localStorage.getItem("op_shop_lens"))}`); b.disconnect(); })().catch((e) => { console.error(e); process.exit(1); });
