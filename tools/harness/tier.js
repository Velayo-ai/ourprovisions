// tier.js — which walks a push runs, and (with --run) runs them (SPEC_parallel_testing Phase 1, 2026-11-30).
//   node tier.js --base <rev> --head <rev> [--build one-add|flag-off] [--full] [--target remote|local]
//                [--base-url <preview url>] [--run] [--out report.md] [--only walk,walk]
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
const logDir = path.join(HERE, "out", "tier");
fs.mkdirSync(logDir, { recursive: true });
const results = [];
const t0 = Date.now();
for (const [r] of entries) {
  const [id, view] = r.split(":"); const w = MAP.walks[id];
  const desk = view === "desktop" || w.chrome === "desk";
  const env = { ...process.env, ...(w.env || {}), ...(view ? w.views[view] : {}) };
  for (const k of ["OP_PORT", "OP_PROFILE", "OP_CHROME_FLAGS"]) delete env[k];
  if (desk) Object.assign(env, DESK_ENV);
  if (baseUrl) env.OP_BASE_URL = baseUrl; else delete env.OP_BASE_URL;
  if (!w.noReset) env.OP_RESET = target === "local" ? "local" : "remote"; else delete env.OP_RESET;
  const isLocalDir = w.cmd.startsWith("local/");
  const nodeArgs = target === "local" ? ["-r", "./local/use-local.js", w.cmd] : [w.cmd, ...(isLocalDir ? ["remote"] : [])];
  const variants = w.variants ? Object.entries(w.variants) : [[null, {}]];
  for (const [vname, venv] of variants) {
    const label = `${id}${view ? ` · ${view}` : ""}${vname ? ` · ${vname}` : ""}`;
    const logFile = path.join(logDir, `${label.replace(/[^a-z0-9]+/gi, "_")}.log`);
    const cmd = `timeout ${w.timeout || 700} node ${nodeArgs.map((a) => `'${a}'`).join(" ")}${w.tee ? ` 2>&1 | tee '${logFile.replace(/\\/g, "/")}'` : ""}`;
    const venvEnv = Object.fromEntries(Object.entries(venv).filter(([k]) => !k.startsWith("_")));
    const res = spawnSync("bash", ["runwalk.sh", label, "bash", "-c", cmd], { cwd: HERE, env: { ...env, ...venvEnv }, encoding: "utf8", maxBuffer: 64 << 20 });
    const text = (res.stdout || "") + (res.stderr || "");
    process.stdout.write(text.split("\n").filter((l) => !l.startsWith("RESULT\t")).join("\n") + "\n");
    const rl = text.split("\n").reverse().find((l) => l.startsWith("RESULT\t"));
    let [, , status, sum, retry, secs] = rl ? rl.split("\t") : [null, label, "FAIL", "(no RESULT line)", "", "0"];
    // the retry probe's variants say what they must do: "PASS on retry" / "FAIL, not retried"
    if (venv._expect === "PASS on retry") { const ok = status === "PASS" && /^PASS on retry/.test(retry); sum = `expected PASS on retry → ${status} (${retry || "no retry"})`; status = ok ? "PASS" : "FAIL"; }
    if (venv._expect === "FAIL, not retried") { const ok = status === "FAIL" && !retry; sum = `expected FAIL, not retried → ${status}, ${retry || "not retried"}`; status = ok ? "PASS" : "FAIL"; }
    results.push({ label, view: view || "—", chrome: desk ? "desktop" : "usual", why: [...plan.get(r)].join("<br>"), status, sum, retry, secs: Number(secs) });
  }
}
const mins = ((Date.now() - t0) / 60000).toFixed(1);
const failed = results.filter((x) => x.status !== "PASS");
const rep = [lines.join("\n"), "", `**Ran ${results.length} walks in ${mins} min — ${results.length - failed.length} PASS, ${failed.length} FAIL${results.some((x) => x.retry) ? `, ${results.filter((x) => x.retry).length} with an infra retry` : ""}.**`, "",
  "| walk | Chrome | result | summary | retry | time |", "|---|---|---|---|---|---|",
  ...results.map((x) => `| ${x.label} | ${x.chrome} | ${x.status} | ${x.sum} | ${x.retry || ""} | ${Math.round(x.secs / 6) / 10} min |`)].join("\n");
console.log("\n" + rep);
if (out) fs.writeFileSync(out, rep + "\n");
process.exit(failed.length ? 1 : 0);
