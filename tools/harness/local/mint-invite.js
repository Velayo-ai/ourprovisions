// mint-invite.js — Harness A's owner mints an invite the app's own way (Manage place → Invite aboard), for its pair
// (harness-a2, SPEC_parallel_testing Phase 2.1). The code is taken from the app's own write (the household_invites
// insert), saved to tools/harness/out/pair-invite.txt (gitignored) and never printed.
//   OP_HOUSE="Harness A" node local/mint-invite.js remote        (in A's harness Chrome, signed in as A)
const fs = require("fs");
const path = require("path");
const lib = require("../lib.js");
const houses = require("../houses.js");
const REMOTE = process.argv[2] === "remote";
const BASE = REMOTE ? lib.DEV_URL : require("./use-local.js").LOCAL_URL;
const { sleep, log, connect, firstPage } = lib;

(async () => {
  const h = houses.current();
  if (!h || !h.id || !h.pair) throw new Error(`OP_HOUSE must be a recorded house with a pair (got ${process.env.OP_HOUSE})`);
  const b = await connect(); const p = await firstPage(b);
  let code = null;
  p.on("request", (r) => {
    if (r.method() === "POST" && /\/rest\/v1\/household_invites/.test(r.url())) {
      try { const body = JSON.parse(r.postData() || "{}"); const row = Array.isArray(body) ? body[0] : body; if (row && row.household_id === h.id && row.code) code = row.code; } catch (e) { /* not JSON */ }
    }
  });
  await p.goto(`${BASE}?mi=${Date.now()}#/home`, { waitUntil: "networkidle2" });
  await p.waitForSelector('button[aria-label="Manage place"]', { visible: true, timeout: 30000 });
  const label = await p.evaluate(() => document.querySelector('button[aria-label="Manage place"]').innerText.trim());
  if (label.toLowerCase() !== h.name.toLowerCase()) throw new Error(`the app is on "${label}", not ${h.name}`);
  await p.evaluate(() => document.querySelector('button[aria-label="Manage place"]').click()); await sleep(1200);
  if (!(await p.evaluate(() => { const x = [...document.querySelectorAll("button")].find((b) => /^Invite aboard/.test(b.textContent.trim()) && b.offsetParent); if (x) x.click(); return !!x; }))) throw new Error("no Invite aboard");
  for (let i = 0; i < 20 && !code; i++) await sleep(500);
  if (!code) throw new Error("no invite written (household_invites insert not seen)");
  fs.mkdirSync(lib.OUT, { recursive: true });
  fs.writeFileSync(path.join(lib.OUT, "pair-invite.txt"), code);
  log(`mint-invite: PASS  an invite to ${h.name} (code saved to out/pair-invite.txt, not printed)`);
  await p.goto("about:blank").catch(() => {});
  b.disconnect();
})().catch((e) => { log(`mint-invite: FAIL  ${e.message.split("\n")[0]}`); process.exit(1); });
