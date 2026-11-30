// tier.js — which walks a push runs, and (with --run) runs them (SPEC_parallel_testing Phase 1, 2026-11-30).
//   node tier.js --base <rev> --head <rev> [--build one-add|flag-off] [--full] [--target remote|local]
//                [--base-url <preview url>] [--run] [--out report.md] [--only walk,walk] [--workers N] [--final-reset]
// --workers N (Phase 2): N workers at once, each its own house + user from houses.json (worker w: phone Chrome :934w
// profile-w<w>, desktop Chrome :935w profile-desk-w<w>, the pair's :936w profile-pair-w<w>); longest walks first; others
// only on the worker whose house has a pair. --final-reset: a reset (the same refuse-to-stray guard) on every worker's
// house at the end, in the report.
// Per push = smoke + mapped (walkmap.json); --full (promotions, "full set") = every walk of the build, both views.
// A changed file no rule covers, or a hunk of App.js / useProvisions.js no line rule matches → the full set.
// Each walk runs through runwalk.sh from its own reset (OP_RESET), phone views in the usual harness Chrome, desktop views
// (and desktop-only walks) in the desktop Chrome; runwalk does the one labelled infra retry. The report says which tier
// ran, why each walk was chosen, and each walk's result, retry note and time.
const fs = require("fs");
const path = require("path");
const { execFileSync, spawnSync } = require("child_process");

const HERE = __dirname;
const ROOT = path.join(HERE, "..", "..");
const MAP = JSON.parse(fs.readFileSync(path.join(HERE, "walkmap.json"), "utf8"));
const DESK_ENV = { OP_PORT: "9336", OP_PROFILE: "profile-desk", OP_CHROME_FLAGS: "--blink-settings=primaryPointerType=4,availablePointerTypes=4,primaryHoverType=2,availableHoverTypes=2" };

const args = process.argv.slice(2);
const opt = (k, d = null) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const flag = (k) => args.includes(k);
const base = opt("--base"), head = opt("--head", "HEAD");
const build = opt("--build", "one-add");
const target = opt("--target", "remote");
const baseUrl = opt("--base-url");
const out = opt("--out");
const only = opt("--only") ? new Set(opt("--only").split(",")) : null;
if (!MAP.full[build]) { console.error(`unknown build ${build}`); process.exit(2); }

// ── glob → RegExp (** any depth, * within a segment) ──
const esc = (s) => s.replace(/[.+?^${}()|[\]\\]/g, "\\$&");
const globRe = (g) => new RegExp("^" + g.split("**/").map((part) => part.split("**").map((p) => p.split("*").map(esc).join("[^/]*")).join(".*")).join("(?:.*/)?") + "$");
const matches = (file, globs) => globs.some((g) => globRe(g).test(file) || (!g.includes("/") && globRe(g).test(path.basename(file))));
// walk refs: "wagon" → every view of it, "wagon:phone" → one; "@GROUP" → a group; only walks of this build
const expand = (refs) => {
  const list = typeof refs === "string" ? (refs.startsWith("@") ? MAP.groups[refs.slice(1)] : [refs]) : refs;
  const outRefs = [];
  for (const r of list) {
    if (r.startsWith("@")) { outRefs.push(...expand(r)); continue; }
    const [id, view] = r.split(":");
    const w = MAP.walks[id];
    if (!w) throw new Error(`walkmap: unknown walk ${id}`);
    if (!w.builds.includes(build)) continue;
    if (w.views && !view) outRefs.push(...Object.keys(w.views).map((v) => `${id}:${v}`));
    else outRefs.push(r);
  }
  return outRefs;
};

// ── what changed ──
const plan = new Map();   // ref → Set(reasons)
const add = (refs, why) => { for (const r of expand(refs)) { if (!plan.has(r)) plan.set(r, new Set()); plan.get(r).add(why); } };
let full = flag("--full") ? ["requested (--full: a promotion or \"full set\")"] : [];
let files = [];
if (base) {
  files = execFileSync("git", ["diff", "--name-only", `${base}..${head}`], { cwd: ROOT, encoding: "utf8" }).split("\n").filter(Boolean);
}
const walkCmds = new Map(Object.entries(MAP.walks).map(([id, w]) => [`tools/harness/${w.cmd}`, id]));
const fileNotes = [];
for (const f of files) {
  let covered = false;
  // tests only: Jest covers them — no other rule applies (src/lib/askRail.test.js is not Ask code)
  if (/\.test\.js$/.test(f)) { fileNotes.push(`${f}: tests only (Jest covers them) — no walk`); continue; }
  if (MAP.lineRules.files.includes(f)) {
    // per hunk: its +/- lines with 6 lines of context (a one-line change rarely names its own area) against the line rules
    const diff = execFileSync("git", ["diff", "-U6", `${base}..${head}`, "--", f], { cwd: ROOT, encoding: "utf8", maxBuffer: 64 << 20 });
    const hunks = diff.split(/^@@/m).slice(1).map((h) => {
      const body = h.split("\n").slice(1);
      return { at: (h.match(/\+(\d+)/) || [])[1], text: body.join("\n"), changed: body.filter((l) => /^[+-]/.test(l)).map((l) => l.slice(1)) };
    });
    for (const h of hunks) {
      // imports only: covered by the hunks that use what they import
      if (h.changed.length && h.changed.every((l) => /^\s*(import\b|$)|^\s*\} from ['"]/.test(l) || /^\s*[A-Za-z_$][\w$]*,\s*$/.test(l))) { fileNotes.push(`${f}:${h.at} imports only`); continue; }
      // the changed lines decide; their context only when the changed lines name no area
      let hit = MAP.lineRules.rules.filter((r) => new RegExp(r.lines).test(h.changed.join("\n")));
      let via = "";
      if (!hit.length) { hit = MAP.lineRules.rules.filter((r) => new RegExp(r.lines).test(h.text)); via = " (by its context)"; }
      if (!hit.length) { full.push(`${f}:${h.at} — a hunk no line rule matches`); continue; }
      for (const r of hit) add(r.walks, `${f}:${h.at} → ${r.why}${via}`);
    }
    fileNotes.push(`${f}: ${hunks.length} hunk(s) by line rules`);
    covered = true;
  }
  for (const r of MAP.rules) {
    if (!matches(f, r.files)) continue;
    if (r.walks === "FULL") { full.push(`${f} — ${r.why}`); covered = true; continue; }
    if (r.walks === "SELF") { if (walkCmds.has(f)) { add([walkCmds.get(f)], `${f} — ${r.why}`); covered = true; } continue; }
    if (Array.isArray(r.walks) && r.walks.length === 0) { fileNotes.push(`${f}: ${r.why} — no walk`); covered = true; continue; }
    add(r.walks, `${f} — ${r.why}`); covered = true;
  }
  for (const s of MAP.smokeIf) if (matches(f, s.files)) add(s.walks, `${f} — ${s.why} (smoke)`);
  if (!covered && !MAP.lineRules.files.includes(f)) full.push(`${f} — not in walkmap.json (fail safe; map it this round)`);
}
// smokeIf by lines (App.js / useProvisions.js)
if (base) for (const f of files.filter((x) => MAP.lineRules.files.includes(x))) {
  const d = execFileSync("git", ["diff", "-U0", `${base}..${head}`, "--", f], { cwd: ROOT, encoding: "utf8", maxBuffer: 64 << 20 }).split("\n").filter((l) => /^[+-][^+-]/.test(l)).join("\n");
  for (const s of MAP.smokeIf) if (s.lines && new RegExp(s.lines).test(d)) add(s.walks, `${f} — ${s.why} (smoke)`);
}

let tier;
if (full.length) {
  tier = "FULL SET";
  plan.clear();
  add(MAP.full[build], "the full set");
} else {
  tier = "SMOKE + MAPPED";
  const mapped = new Map(plan);
  plan.clear();
  add(MAP.smoke[build], "smoke");
  for (const [r, why] of mapped) { if (!plan.has(r)) plan.set(r, new Set()); why.forEach((w) => plan.get(r).add(w)); }
}
// the retry probe rides along when harness core changed (it needs no browser and takes a second)
const entries = [...plan.entries()].filter(([r]) => !only || only.has(r.split(":")[0]) || only.has(r));

// ── the plan ──
const lines = [];
lines.push(`**Tier: ${tier}** · build ${build} · target ${target}${baseUrl ? ` (${baseUrl})` : ""} · ${base ? `${base}..${head}` : "no diff"}`);
if (full.length) lines.push(`Why the full set: ${full.join("; ")}`);
if (files.length) lines.push(`Changed files (${files.length}): ${files.join(", ")}`);
if (fileNotes.length) lines.push(`Notes: ${fileNotes.join("; ")}`);
lines.push("");
lines.push("| # | walk | view | Chrome | why chosen |", "|---|---|---|---|---|");
entries.forEach(([r, why], i) => {
  const [id, view] = r.split(":"); const w = MAP.walks[id];
  const desk = view === "desktop" || w.chrome === "desk";
  lines.push(`| ${i + 1} | ${id} | ${view || "—"} | ${desk ? "desktop" : "usual"} | ${[...why].join("<br>")} |`);
});
console.log(lines.join("\n"));
if (!flag("--run")) process.exit(0);

// ── run ──
// One job per walk-view (and variant). Serial: in the usual harness Chrome / the desktop Chrome, on OP_HOUSE (default
// Cody Test House). --workers N (Phase 2): N workers at once, each its own house + user (houses.json), its own phone
// Chrome and desktop Chrome (and the pair's, for others); a queue, longest first; others only on a worker with a pair.
const { spawn } = require("child_process");
const houses = require("./houses.js");
const WORKERS = Number(opt("--workers", 0));
const logDir = path.join(HERE, "out", "tier");
fs.mkdirSync(logDir, { recursive: true });

const jobs = [];
for (const [r] of entries) {
  const [id, view] = r.split(":"); const w = MAP.walks[id];
  const variants = w.variants ? Object.entries(w.variants) : [[null, {}]];
  for (const [vname, venv] of variants) jobs.push({ r, id, view, w, vname, venv, desk: view === "desktop" || w.chrome === "desk", mins: w.mins || 1,
    label: `${id}${view ? ` · ${view}` : ""}${vname ? ` · ${vname}` : ""}` });
}

function envFor(job, worker) {
  const { w, view, desk, venv } = job;
  const env = { ...process.env, ...(w.env || {}), ...(view ? w.views[view] : {}) };
  for (const k of ["OP_PORT", "OP_PROFILE", "OP_CHROME_FLAGS", "OP_PAIR_PORT", "OP_PAIR_PROFILE", "OP_PAIR_USER"]) delete env[k];
  if (worker) {
    Object.assign(env, { OP_HOUSE: worker.house, OP_WALK_HOUSE: worker.house, OP_USER: worker.user });
    Object.assign(env, desk ? { OP_PORT: String(worker.deskPort), OP_PROFILE: worker.deskProfile } : { OP_PORT: String(worker.port), OP_PROFILE: worker.profile });
    if (worker.pair) Object.assign(env, { OP_PAIR_PORT: String(worker.pairPort), OP_PAIR_PROFILE: worker.pairProfile, OP_PAIR_USER: worker.pair });
  } else if (desk) Object.assign(env, { OP_PORT: DESK_ENV.OP_PORT, OP_PROFILE: DESK_ENV.OP_PROFILE });
  if (desk) env.OP_CHROME_FLAGS = DESK_ENV.OP_CHROME_FLAGS;
  if (baseUrl) env.OP_BASE_URL = baseUrl; else delete env.OP_BASE_URL;
  if (!w.noReset) env.OP_RESET = target === "local" ? "local" : "remote"; else delete env.OP_RESET;
  return { ...env, ...Object.fromEntries(Object.entries(venv).filter(([k]) => !k.startsWith("_"))) };
}
function cmdFor(job) {
  const { w, label } = job;
  const nodeArgs = target === "local" ? ["-r", "./local/use-local.js", w.cmd] : [w.cmd, ...(w.cmd.startsWith("local/") ? ["remote"] : [])];
  const logFile = path.join(logDir, `${label.replace(/[^a-z0-9]+/gi, "_")}${job.wtag ? `_${job.wtag}` : ""}.log`).replace(/\\/g, "/");
  return `timeout ${w.timeout || 700} node ${nodeArgs.map((a) => `'${a}'`).join(" ")}${w.tee ? ` 2>&1 | tee '${logFile}'` : ""}`;
}
function runJob(job, worker) {
  return new Promise((resolve) => {
    const t = Date.now();
    const tag = worker ? `w${worker.w} · ${worker.house}` : "";
    job.wtag = worker ? `w${worker.w}` : "";
    const child = spawn("bash", ["runwalk.sh", `${tag ? `${tag} · ` : ""}${job.label}`, "bash", "-c", cmdFor(job)], { cwd: HERE, env: envFor(job, worker) });
    let text = "";
    child.stdout.on("data", (d) => { text += d; });
    child.stderr.on("data", (d) => { text += d; });
    child.on("close", () => {
      process.stdout.write(text.split("\n").filter((l) => l && !l.startsWith("RESULT\t")).join("\n") + "\n");
      const rl = text.split("\n").reverse().find((l) => l.startsWith("RESULT\t"));
      let [, , status, sum, retry, secs] = rl ? rl.split("\t") : [null, job.label, "FAIL", "(no RESULT line)", "", String(Math.round((Date.now() - t) / 1000))];
      if (job.venv._expect === "PASS on retry") { const ok = status === "PASS" && /^PASS on retry/.test(retry); sum = `expected PASS on retry → ${status} (${retry || "no retry"})`; status = ok ? "PASS" : "FAIL"; }
      if (job.venv._expect === "FAIL, not retried") { const ok = status === "FAIL" && !retry; sum = `expected FAIL, not retried → ${status}, ${retry || "not retried"}`; status = ok ? "PASS" : "FAIL"; }
      resolve({ label: job.label, worker: tag || "—", chrome: job.desk ? "desktop" : "usual", why: [...plan.get(job.r)].join("<br>"), status, sum, retry, secs: Number(secs), start: t, end: Date.now() });
    });
  });
}

(async () => {
  const t0 = Date.now();
  const results = [];
  let finalLines = [];
  if (WORKERS > 0) {
    const ws = Array.from({ length: WORKERS }, (_, i) => houses.worker(i + 1));
    for (const w of ws) if (!houses.load().houses[w.house]?.id) throw new Error(`houses.json: ${w.house} has no id (local/make-house.js)`);
    const queue = [...jobs].sort((a, b) => b.mins - a.mins);
    console.log(`\n== pool: ${WORKERS} workers (${ws.map((w) => `w${w.w} ${w.house}/${w.user}${w.pair ? `+${w.pair}` : ""}`).join(", ")}) · ${queue.length} jobs, longest first`);
    const take = (w) => { const i = queue.findIndex((j) => !j.w.needsPair || w.pair); return i < 0 ? null : queue.splice(i, 1)[0]; };
    await Promise.all(ws.map(async (w) => { for (let job = take(w); job; job = take(w)) results.push(await runJob(job, w)); }));
    if (queue.length) for (const j of queue) results.push({ label: j.label, worker: "—", chrome: j.desk ? "desktop" : "usual", why: "", status: "FAIL", sum: "no worker could take it (needs a pair)", retry: "", secs: 0 });
    if (flag("--final-reset")) {
      // the final read-back on every worker's house (a real reset, the same guard), and the legacy house read dry
      for (const w of ws) {
        const env = { ...process.env, OP_HOUSE: w.house, OP_USER: w.user, OP_PORT: String(w.port), OP_PROFILE: w.profile, ...(baseUrl ? { OP_BASE_URL: baseUrl } : {}) };
        delete env.OP_CHROME_FLAGS;
        const r = require("child_process").spawnSync("bash", ["-c", "timeout 60 node chrome.js start >/dev/null 2>&1; timeout 180 node local/reset-state.js remote 2>&1 | grep 'reset:'; timeout 60 node chrome.js stop >/dev/null 2>&1"], { cwd: HERE, env, encoding: "utf8" });
        finalLines.push(`w${w.w} · ${(r.stdout || "").trim().slice(0, 260) || "(no reset line)"}`);
      }
      for (const l of finalLines) console.log(l);
    }
    // the workers' Chromes down
    for (const w of ws) for (const [port, prof] of [[w.port, w.profile], [w.deskPort, w.deskProfile], [w.pairPort, w.pairProfile]])
      require("child_process").spawnSync("node", ["chrome.js", "stop"], { cwd: HERE, env: { ...process.env, OP_PORT: String(port), OP_PROFILE: prof }, encoding: "utf8" });
  } else {
    for (const job of jobs) results.push(await runJob(job, null));
  }
  const mins = ((Date.now() - t0) / 60000).toFixed(1);
  const failed = results.filter((x) => x.status !== "PASS");
  const serial = (results.reduce((s, x) => s + x.secs, 0) / 60).toFixed(1);
  const order = new Map(jobs.map((j, i) => [j.label, i]));
  results.sort((a, b) => (order.get(a.label) ?? 999) - (order.get(b.label) ?? 999));
  const rep = [lines.join("\n"), "",
    `**Ran ${results.length} walks in ${mins} min${WORKERS ? ` on ${WORKERS} workers (their summed walk time ${serial} min)` : ""} — ${results.length - failed.length} PASS, ${failed.length} FAIL${results.some((x) => x.retry && !/^expected/.test(x.sum)) ? `, ${results.filter((x) => x.retry && !/^expected/.test(x.sum)).length} with an infra retry` : ""}.**`, "",
    `| walk | ${WORKERS ? "worker · house | " : ""}Chrome | result | summary | retry | time |`, `|---|${WORKERS ? "---|" : ""}---|---|---|---|---|`,
    ...results.map((x) => `| ${x.label} | ${WORKERS ? `${x.worker} | ` : ""}${x.chrome} | ${x.status} | ${x.sum} | ${x.retry || ""} | ${Math.round(x.secs / 6) / 10} min |`),
    ...(finalLines.length ? ["", "**Final read-back (a reset per house):**", "", ...finalLines.map((l) => `- ${l}`)] : [])].join("\n");
  console.log("\n" + rep);
  if (out) fs.writeFileSync(out, rep + "\n");
  process.exit(failed.length || finalLines.some((l) => !/reset: PASS/.test(l)) ? 1 : 0);
})();
