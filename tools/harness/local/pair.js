// The house's second member in their own harness Chrome (OP_PAIR_PORT / OP_PAIR_PROFILE / OP_PAIR_USER, set by tier.js for
// Harness A), signed in, on this house. → { pb, q, name }
const path = require("path");
const { spawnSync } = require("child_process");
const puppeteer = require("puppeteer-core");
const lib = require("../lib.js");

async function openPair({ base, house, HH, rpc, remote = false }) {
  const dir = path.join(__dirname, ".."), env = { ...process.env, OP_PORT: process.env.OP_PAIR_PORT, OP_PROFILE: process.env.OP_PAIR_PROFILE };
  spawnSync("node", ["chrome.js", "start"], { cwd: dir, env, timeout: 60000 });
  const open = async () => {
    const pb = await puppeteer.connect({ browserURL: `http://127.0.0.1:${process.env.OP_PAIR_PORT}`, defaultViewport: { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true } });
    const q = await lib.firstPage(pb);
    await lib.onScreen(q);
    await q.goto(`${base}?pair=${Date.now()}#/shop`, { waitUntil: "networkidle2" });
    await q.waitForFunction(() => window.Clerk && window.Clerk.loaded, { timeout: 30000 });
    return { pb, q };
  };
  let { pb, q } = await open();
  if (!(await q.evaluate(() => !!window.Clerk.user))) {
    pb.disconnect();
    spawnSync("node", [...(remote ? [] : ["-r", "./local/use-local.js"]), "signin.js"], { cwd: dir, env: { ...env, OP_USER: process.env.OP_PAIR_USER, OP_HOUSE: house }, timeout: 180000 });
    ({ pb, q } = await open());
  }
  const clerk = await q.evaluate(() => window.Clerk.user.id);
  const who = (await rpc("get_household_member_profiles", { p_household_id: HH })).find((x) => x.clerk_id === clerk);
  if (!who) throw new Error(`the pair (${process.env.OP_PAIR_USER}) is not a member of ${house}`);
  await q.evaluate((k, v) => localStorage.setItem(k, v), `activeHouseholdId:${clerk}`, HH);
  return { pb, q, name: (who.full_name || "").split(/\s+/)[0] || "The other" };
}
module.exports = { openPair };
