// join-pair.js — the house's pair (harness-a2) joins it the app's own way (SPEC_parallel_testing Phase 2.1): in a FRESH
// harness Chrome, its first visit is the invite link (preRum holds the code in localStorage), then it signs in
// (signin.js, OP_USER=<pair>) and the bootstrap joins the invited place. Read back: the pair's places are exactly the
// house, and the house has both members. The code comes from out/pair-invite.txt (mint-invite.js) and isn't printed.
//   OP_HOUSE="Harness A" OP_PORT=… OP_PROFILE=… node local/join-pair.js remote
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");
const lib = require("../lib.js");
const houses = require("../houses.js");
const { restFor } = require("./rest.js");
const { sleep, log, connect, firstPage } = lib;

(async () => {
  const h = houses.current();
  if (!h || !h.id || !h.pair) throw new Error(`OP_HOUSE must be a recorded house with a pair (got ${process.env.OP_HOUSE})`);
  const code = fs.readFileSync(path.join(lib.OUT, "pair-invite.txt"), "utf8").trim();
  let b = await connect(); let p = await firstPage(b);
  await p.goto(`${lib.DEV_URL}?invite=${encodeURIComponent(code)}`, { waitUntil: "networkidle2" });
  await p.waitForFunction(() => window.Clerk && window.Clerk.loaded, { timeout: 30000 });
  if (await p.evaluate(() => !!window.Clerk.user)) log("NOTE  this profile was already signed in — the join takes the existing-user path");
  b.disconnect();
  // sign in as the pair, in this same Chrome (the hold survives the sign-in)
  const s = spawnSync("node", ["signin.js"], { cwd: path.join(__dirname, ".."), env: { ...process.env, OP_USER: h.pair }, encoding: "utf8", timeout: 180000 });
  const sl = ((s.stdout || "") + (s.stderr || "")).split("\n").filter((l) => /signed in|SIGNIN ERROR|device trust/.test(l)).map((l) => l.slice(0, 160));
  log(`signin as ${h.pair}: ${sl.join(" | ") || "(no sign-in line)"}`);
  b = await connect(); p = await firstPage(b);
  await p.goto(`${lib.DEV_URL}?jp=${Date.now()}#/home`, { waitUntil: "networkidle2" });
  await p.waitForFunction(() => window.Clerk && window.Clerk.user, { timeout: 30000 });
  const clerkId = await p.evaluate(() => window.Clerk.user.id);
  const { rest } = restFor(p);
  let places = [];
  for (let i = 0; i < 20; i++) {
    const me = (await rest("GET", `users?select=id&clerk_id=eq.${encodeURIComponent(clerkId)}`))[0]?.id;
    if (me) places = (await rest("GET", `household_members?select=household_id,households(name,deleted_at)&user_id=eq.${me}&deleted_at=is.null`)).filter((m) => m.households && !m.households.deleted_at);
    if (places.some((m) => m.household_id === h.id)) break;
    await sleep(1500);
  }
  const names = places.map((m) => m.households.name);
  const members = (await rest("GET", `household_members?select=user_id&household_id=eq.${h.id}&deleted_at=is.null`)).length;
  const ok = places.length === 1 && places[0].household_id === h.id && members === 2;
  log(`join-pair: ${ok ? "PASS" : "FAIL"}  ${h.pair}'s places ${JSON.stringify(names)} · ${h.name} has ${members} members`);
  fs.rmSync(path.join(lib.OUT, "pair-invite.txt"), { force: true });
  await p.goto("about:blank").catch(() => {});
  b.disconnect();
  process.exitCode = ok ? 0 : 1;
})().catch((e) => { log(`join-pair: FAIL  ${e.message.split("\n")[0]}`); process.exit(1); });
