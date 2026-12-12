// THE HOUSE LOCK (SPEC_parallel_testing, House lock; 2026-12-01). Before a runner resets the harness houses it claims them:
// one lease row on dev (harness.house_lock, houselock.sql) — machine, runner, start, expiry (90 min). A second runner, on
// any machine, waits briefly, then REFUSES, naming the holder. A stale lease (a crashed run) expires and is taken over.
// Reached as postgres through the Supabase CLI linked to dev (supabase/.temp/project-ref; the guard below refuses any
// other database), so it needs no app login and no new grants.
//   node houselock.js status                    who holds it
//   node houselock.js acquire <runner> [waitS]  prints the token (exit 0), or "HELD by …" (exit 3)
//   node houselock.js release <token>
//   node houselock.js renew <token>             push the lease out another TTL from now, only for its holder (a run
//                                               longer than one lease: the nightly renews every 20 min, 2026-12-11)
//   node houselock.js clear-mine                  a lease THIS machine holds but no run is using (a killed run)
// In code: const lock = require("./houselock"); const t = lock.acquire("nightly", { waitS: 120 }); … lock.release(t);
// tier.js holds it for a whole run and hands the token to its walks (OP_HOUSE_LOCK); runwalk.sh run alone takes its own.
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const { spawnSync } = require("child_process");

const ROOT = path.join(__dirname, "..", "..");
const DEV_SYSID = "7642734024280108049";
const TTL_MIN = Number(process.env.OP_LOCK_TTL_MIN || 90);
const clean = (s) => String(s || "").replace(/[^A-Za-z0-9 ._:@-]/g, "").slice(0, 80);

// macOS / Linux (2026-12-05): the npm CLI's darwin binary ships with a broken signature that macOS kills at launch, so
// off Windows the CLI is the one on PATH (Homebrew; OP_SUPABASE_CLI overrides), linked to dev in the repo
// (supabase/.temp/project-ref). CLI 3.x asks before running SQL in a non-interactive ("agent") run, and its --read-only
// refuses the DO-block guard, so every query passes --yes; the guard ahead of every statement refuses any database but
// dev, and the only table written is harness.house_lock.
// Windows: exactly as before.
function cliArgs(f) {
  if (process.platform === "win32") {
    const cli = path.join(ROOT, "node_modules", "supabase", "dist", "supabase.js");
    return [process.execPath, [cli, "db", "query", "--linked", "-o", "json", "-f", f]];
  }
  return [process.env.OP_SUPABASE_CLI || "supabase", ["db", "query", "--remote", "-o", "json", "--yes", "-f", f]];
}

function query(sql) {
  const f = path.join(os.tmpdir(), `houselock-${process.pid}-${Date.now()}.sql`);
  fs.writeFileSync(f, sql);
  try {
    // node + the CLI's own launcher (it execFile's the platform binary), no shell: `npx … shell: true` starts cmd.exe on
    // Windows, which Norton's command-line heuristic blocks when the nightly's scheduled task runs it (2026-12-02).
    const [bin, args] = cliArgs(f);
    const r = spawnSync(bin, args, { cwd: ROOT, encoding: "utf8", timeout: 120000 });
    const out = (r.stdout || "") + (r.stderr || "");
    // The rows: the CLI's JSON on stdout is a bare array (Task Scheduler, a plain shell) or { boundary, rows } (an agent's
    // shell) — both are read. (2026-12-02: only the second was, so the nightly saw no rows and its own claim as "nobody".)
    const so = r.stdout || "";
    const a = so.search(/[[{]/);
    if (r.status !== 0 || a < 0) throw new Error(`houselock: the dev query failed: ${out.split("\n").filter((l) => /error|failed/i.test(l)).slice(0, 2).join(" ") || out.slice(0, 200)}`);
    const end = Math.max(so.lastIndexOf("]"), so.lastIndexOf("}"));
    const data = JSON.parse(so.slice(a, end + 1));
    return Array.isArray(data) ? data : (data.rows || data.result || []);
  } finally { try { fs.unlinkSync(f); } catch (e) { /* tmp */ } }
}
const guard = `do $g$ begin if (select system_identifier from pg_control_system())::text <> '${DEV_SYSID}' then raise exception 'houselock: not the dev database'; end if; end $g$;`;

function status() {
  const rows = query(`${guard} select machine, runner, started_at, expires_at, expires_at < now() as expired from harness.house_lock where id = 1;`);
  return rows[0] || null;
}
const describe = (h) => (h ? `${h.runner} on ${h.machine}, since ${String(h.started_at).slice(0, 19)}Z (lease to ${String(h.expires_at).slice(11, 19)}Z${h.expired ? ", expired" : ""})` : "nobody");

// Claim the houses: free, expired, or already ours (same token) → ours. Else wait up to waitS, then throw naming the holder.
function acquire(runner, { waitS = 90, machine = os.hostname(), token = null } = {}) {
  const t = token || crypto.randomBytes(9).toString("hex");
  const sql = `${guard}
insert into harness.house_lock (id, token, machine, runner, started_at, expires_at)
values (1, '${t}', '${clean(machine)}', '${clean(runner)}', now(), now() + interval '${TTL_MIN} minutes')
on conflict (id) do update set token = excluded.token, machine = excluded.machine, runner = excluded.runner,
  started_at = excluded.started_at, expires_at = excluded.expires_at
where harness.house_lock.expires_at < now() or harness.house_lock.token = excluded.token
returning token;`;
  const until = Date.now() + waitS * 1000;
  for (let first = true; ; first = false) {
    let rows;
    try { rows = query(sql); }
    catch (e) { try { release(t); } catch (e2) { /* the lease expires */ } throw e; }   // the insert may have landed: don't leak it
    if (rows.length && rows[0].token === t) return t;
    const h = status();
    if (Date.now() >= until) { const e = new Error(`HELD by ${describe(h)} — the harness houses are in use; not resetting them`); e.holder = h; throw e; }
    if (first) console.error(`house lock held by ${describe(h)}; waiting up to ${waitS} s`);
    spawnSync("bash", ["-c", "sleep 15"]);
  }
}
// Extend OUR lease another TTL from now. False (nothing changed) when the token no longer holds it: it expired and another
// runner took it over, or it was released.
function renew(token) {
  if (!token) return false;
  const rows = query(`${guard} update harness.house_lock set expires_at = now() + interval '${TTL_MIN} minutes' where id = 1 and token = '${clean(token)}' returning expires_at;`);
  return rows.length > 0;
}
function release(token) {
  if (!token) return false;
  const rows = query(`${guard} delete from harness.house_lock where id = 1 and token = '${clean(token)}' returning token;`);
  return rows.length > 0;
}

module.exports = { acquire, release, renew, status, describe };

if (require.main === module) {
  const [cmd, a, b] = process.argv.slice(2);
  try {
    if (cmd === "status") console.log(describe(status()));
    else if (cmd === "acquire") console.log(acquire(a || "manual", { waitS: Number(b || 90) }));
    else if (cmd === "release") console.log(release(a) ? "released" : "not held by that token");
    else if (cmd === "renew") { if (renew(a)) console.log(`renewed (${TTL_MIN} min from now)`); else { console.error("not held by that token — not renewed"); process.exit(4); } }
    // a run on THIS machine that died without releasing (a killed tier.js): free it, only if this machine holds it
    else if (cmd === "clear-mine") console.log(query(`${guard} delete from harness.house_lock where id = 1 and machine = '${clean(os.hostname())}' returning runner;`).length ? "cleared (held by this machine)" : "not held by this machine — nothing cleared");
    else { console.error("usage: node houselock.js status | acquire <runner> [waitS] | release <token> | renew <token>"); process.exit(2); }
  } catch (e) { console.error(e.message); process.exit(/^HELD/.test(e.message) ? 3 : 1); }
}
