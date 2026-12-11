// tier.js — what a build prompt runs, and (with --run) runs it (SPEC_parallel_testing; run policy revised 2026-12-01).
//
// THE RUN POLICY (walkmap.json "policy"; policy.mode picks the default for a diff):
//   INCUBATE (policy.mode "incubate", Dan 2026-12-10, until the App Store launch; or --incubate): per prompt, Jest (the
//     build's two modes) + the walks walkmap.json maps to the diff, on policy.incubate.build (Events while it has a flag,
//     else one-add), phone only unless the change is layout (--both-views forces both). A mapped walk not on that build
//     is listed with the command that runs it on its own. An unmapped file or global code adds the build's smoke set and
//     says to map it. ESCALATES to the full set, saying why, ONLY for data / RLS / grants, auth or the sync / poll /
//     offline queues (policy.incubateEscalate: files, or a changed code line matching its lines), or anything bound for
//     main (--branch other than dev / exp/*, or --for-main). Plain UI or copy in a shared file doesn't escalate. The full
//     set itself (every build, both views, then the preview) runs nightly, before any promotion and on "full test".
//   SCALE (policy.mode "scale", from the App Store launch; or --close in incubate): close mode below is the default.
//   CLOSE MODE (the default in scale mode) — the end of every build prompt, any push to dev, any promotion (on the exact commit),
//     the nightly run, "full test": Jest + THE FULL SET (every walk of the build, both views, on 4 workers) when code
//     changed (src/, migrations/, supabase/, public/, the package files, the Vercel config). Docs, tests or harness only ->
//     Jest only. A file the policy doesn't name -> the full set (fail safe).
//   QUICK (--quick; design iteration on exp/* only — copy, spacing, colour, layout): Jest + the walks walkmap.json maps to
//     the diff, and the report says "Quick — full set pending". It ESCALATES to close mode, and says why, when the diff
//     touches shared code (policy.shared: sync / polling, useProvisions.js, connectivity, auth, the DB layer, migrations,
//     shopCheck, othersChanges …), a file walkmap.json doesn't map, or a branch that isn't exp/*.
//   EVENTS ROUND (--events-round, 2026-12-09; dev work gated by EVENTS_ENABLED, nothing bound for main): Jest (events off
//     and on) + the mapped walks + the Events build set, both views; the report says "Events round: flag-off / one-add
//     sets pending" (those run once per round). ESCALATES to close mode, and says why, on shared code, an app change
//     outside the Events flag (a src/ hunk with no policy.eventsRound.gate match in it or around it, or a build / config
//     file), a file walkmap.json doesn't map, or a branch that isn't dev.
// When several pushes land close together, ONE run tests the newest head (--branch: from the last head tested), and
// the report lists every sha it covers.
//
//   node tier.js --branch <b> [--build one-add|flag-off|events] [--base-url <preview>] --run        newest head of origin/<b>,
//                                                                                             from the last head tested
//   node tier.js --base <rev> --head <rev> [--build …] [--target remote|local] [--run] [--out report.md]
//                                                            (incubate while policy.mode is "incubate"; --close: close mode)
//   node tier.js --full [--build …] --run                    the full set, no diff (a promotion, the nightly run)
//   node tier.js --quick --base <rev> --head <rev> --run     QUICK: Jest + mapped walks (escalates as above)
//   node tier.js --events-round --base <rev> --head <rev> [--base-url <preview>] --run   EVENTS ROUND (escalates as above)
//                                                            (--tier, the old name, is the same plus smoke)
//   node tier.js --baseline --only wagon,… [--repeat 3] --run  speed baselines, each walk alone (timings-baseline.json)
// Options: --workers N (default: 4 for the full set, 1 otherwise; worker w = houses.json's house + user, phone Chrome
// :934w profile-w<w>, desktop Chrome :935w profile-desk-w<w>, the pair's :936w profile-pair-w<w>) · --no-final-reset
// (default: a reset per house at the end of a pooled run, the same refuse-to-stray guard) · --no-jest · --only a,b ·
// --settle <s> (with --branch: wait until origin/<b> stops moving for s seconds before testing its head) ·
// --runner <name> (who holds the house lock; default "manual", the nightly passes "nightly").
// Every run that resets houses holds the HOUSE LOCK first (houselock.js: a lease on dev; a second runner waits, then
// refuses, naming the holder). Each walk runs through runwalk.sh from its own house's reset; runwalk does the one labelled
// infra retry and carries SLOW notes (speed, never a FAIL: lib.js) into the report.
const fs = require("fs");
const path = require("path");
const { execFileSync, spawnSync, spawn } = require("child_process");

const HERE = __dirname;
const ROOT = path.join(HERE, "..", "..");
const MAP = JSON.parse(fs.readFileSync(path.join(HERE, "walkmap.json"), "utf8"));
const DESK_FLAGS = "--blink-settings=primaryPointerType=4,availablePointerTypes=4,primaryHoverType=2,availableHoverTypes=2";
const BASELINE_FILE = path.join(HERE, "timings-baseline.json");
const TESTED_FILE = path.join(HERE, "out", "tier", "tested.json");

const args = process.argv.slice(2);
const opt = (k, d = null) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const flag = (k) => args.includes(k);
const git = (...a) => execFileSync("git", a, { cwd: ROOT, encoding: "utf8", maxBuffer: 64 << 20 }).trim();
const sh = (s) => { try { return git("rev-parse", "--short", s); } catch (e) { return s; } };
const sleepS = (s) => spawnSync("bash", ["-c", `sleep ${Number(s)}`]);

const branch = opt("--branch");
let base = opt("--base"), head = opt("--head", branch ? null : "HEAD");
const EVENTS_ROUND = flag("--events-round");
const BASELINE = flag("--baseline");
const QUICK = flag("--quick");
const MANUAL_TIER = flag("--tier") || QUICK;
// INCUBATE (Dan 2026-12-10): the default for a diff while walkmap.json policy.mode is "incubate"; --close plans close mode
const MODE = MAP.policy.mode || "scale";
const INCUBATE = flag("--incubate") || (MODE === "incubate" && !flag("--close") && !flag("--full") && !BASELINE && !EVENTS_ROUND && !MANUAL_TIER);
const build = opt("--build", EVENTS_ROUND ? "events" : INCUBATE ? MAP.policy.incubate.build : "one-add");
if (EVENTS_ROUND && build !== "events") { console.error(`--events-round runs the events build (got --build ${build})`); process.exit(2); }
const target = opt("--target", "remote");
const baseUrl = opt("--base-url");
const out = opt("--out");
const only = opt("--only") ? new Set(opt("--only").split(",")) : null;
if (!MAP.full[build]) { console.error(`unknown build ${build}`); process.exit(2); }
const TIMING_SET = `${target} ${build}`;

// ── --branch: the newest head, from the last head tested (several close pushes → one run) ──
const tested = (() => { try { return JSON.parse(fs.readFileSync(TESTED_FILE, "utf8")); } catch (e) { return {}; } })();
if (branch) {
  git("fetch", "-q", "origin", branch);
  head = git("rev-parse", `origin/${branch}`);
  const settle = Number(opt("--settle", 0));
  for (let i = 0; settle && i < 6; i++) {
    sleepS(settle); git("fetch", "-q", "origin", branch);
    const now = git("rev-parse", `origin/${branch}`);
    if (now === head) break;
    console.log(`origin/${branch} moved ${sh(head)} → ${sh(now)} while settling; waiting again`); head = now;
  }
  if (!base) base = tested[`${branch} · ${build} · ${target}`]?.head || null;
  if (!base) { console.error(`--branch ${branch}: no head tested yet for ${build} · ${target} — give --base the last head you tested`); process.exit(2); }
}
const covers = base && head ? git("log", "--format=%h %s", `${base}..${head}`).split("\n").filter(Boolean) : [];

// ── glob → RegExp (** any depth, * within a segment); a glob with no "/" also matches the basename ──
const esc = (s) => s.replace(/[.+?^${}()|[\]\\]/g, "\\$&");
const globRe = (g) => new RegExp("^" + g.split("**/").map((part) => part.split("**").map((p) => p.split("*").map(esc).join("[^/]*")).join(".*")).join("(?:.*/)?") + "$");
const matches = (file, globs) => globs.some((g) => globRe(g).test(file) || (!g.includes("/") && globRe(g).test(path.basename(file))));
// walk refs: "wagon" → every view of it, "wagon:phone" → one; "@GROUP" → a group; only walks of this build
const expand = (refs, b = build) => {
  const list = typeof refs === "string" ? (refs.startsWith("@") ? MAP.groups[refs.slice(1)] : [refs]) : refs;
  const outRefs = [];
  for (const r of list) {
    if (r.startsWith("@")) { outRefs.push(...expand(r, b)); continue; }
    const [id, view] = r.split(":");
    const w = MAP.walks[id];
    if (!w) throw new Error(`walkmap: unknown walk ${id}`);
    if (!w.builds.includes(b)) continue;
    if (w.views && !view) outRefs.push(...Object.keys(w.views).map((v) => `${id}:${v}`));
    else outRefs.push(r);
  }
  return outRefs;
};

const files = base ? git("diff", "--name-only", `${base}..${head}`).split("\n").filter(Boolean) : [];
const plan = new Map();   // ref → Set(reasons)
const add = (refs, why) => { for (const r of expand(refs)) { if (!plan.has(r)) plan.set(r, new Set()); plan.get(r).add(why); } };
const fileNotes = [];
let tier, why = [], roundNote = null;

if (BASELINE) {
  tier = "BASELINE (each walk alone)";
  add(only ? [...only] : MAP.full[build], "speed baseline");
} else if (EVENTS_ROUND) {
  // ── EVENTS ROUND (Dan 2026-12-09, prompt 07be480): dev work gated by EVENTS_ENABLED, nothing bound for main ──
  // Jest (events off and on) + the walks walkmap.json maps to the diff + the Events build set, both views. The flag-off
  // and one-add sets wait for the end of the round. Escalates to close mode, saying why, on shared code, an app change
  // outside the Events flag, a file walkmap.json doesn't map, or a branch that isn't dev.
  const P = MAP.policy, ER = P.eventsRound;
  const gateRe = new RegExp(ER.gate), notRe = new RegExp(ER.notGate, "g");
  const gated = (text) => gateRe.test(text.replace(notRe, " "));
  const rawIds = (refs) => (typeof refs === "string" ? [refs] : refs).flatMap((r) => r.startsWith("@") ? rawIds(MAP.groups[r.slice(1)]) : [r.split(":")[0]]);
  const esc = [];
  let app = 0;
  if (flag("--full")) esc.push("requested (--full)");
  if (!base) esc.push("no diff given (the events round reads the diff)");
  if (branch && branch !== "dev") esc.push(`the events round is for dev; ${branch} runs close mode`);
  if (JSON.stringify(ER.walks) !== JSON.stringify(MAP.full.events)) fileNotes.push("policy.eventsRound.walks differs from full.events — keep them in step");
  for (const f of files) {
    if (matches(f, P.tests)) { fileNotes.push(`${f}: tests (Jest)`); continue; }
    if (matches(f, P.harness) || matches(f, P.docs)) { fileNotes.push(`${f}: harness / docs (Jest)`); continue; }
    if (matches(f, P.shared)) { esc.push(`${f} — shared code (policy.shared)`); continue; }
    if (!/^src\//.test(f)) { esc.push(matches(f, P.full) ? `${f} — an app change outside the Events flag (build / config)` : `${f} — not named by the policy (fail safe)`); continue; }
    app++;
    if (matches(f, ER.files)) fileNotes.push(`${f}: an Events-only file`);
    else {
      const diff = git("diff", "-U6", `${base}..${head}`, "--", f);
      const hunks = diff.split(/^@@/m).slice(1).map((h) => {
        const body = h.split("\n").slice(1);
        return { at: (h.match(/\+(\d+)/) || [])[1], text: body.join("\n"), changed: body.filter((l) => /^[+-]/.test(l)).map((l) => l.slice(1)) };
      });
      let byCode = 0, byContext = 0, imports = 0;
      for (const h of hunks) {
        if (h.changed.length && h.changed.every((l) => /^\s*(import\b|$)|^\s*\} from ['"]/.test(l) || /^\s*[A-Za-z_$][\w$]*,\s*$/.test(l))) { imports++; continue; }
        if (gated(h.changed.join("\n"))) { byCode++; continue; }
        if (gated(h.text)) { byContext++; continue; }
        esc.push(`${f}:${h.at} — a hunk with no Events code in it or around it: an app change outside the Events flag`);
      }
      fileNotes.push(`${f}: ${hunks.length} hunk(s) — ${byCode} Events by their code, ${byContext} by their context${imports ? `, ${imports} imports only` : ""}`);
    }
    if (MAP.lineRules.files.includes(f)) continue;   // App.js: the Events build set covers its Events hunks
    const rules = MAP.rules.filter((r) => matches(f, r.files));
    if (!rules.length) { esc.push(`${f} — not in walkmap.json (fail safe; map it this round)`); continue; }
    for (const r of rules) {
      if (r.walks === "FULL") { esc.push(`${f} — ${r.why}`); continue; }
      if (!Array.isArray(r.walks) && typeof r.walks !== "string") continue;
      add(r.walks, `${f} — ${r.why}`);
      const off = [...new Set(rawIds(r.walks).filter((id) => MAP.walks[id] && !MAP.walks[id].builds.includes("events")))];
      if (off.length) fileNotes.push(`${f}: ${off.join(", ")} not on the events build — runs with the round's ${ER.later.join(" / ")} sets`);
    }
  }
  if (esc.length) {
    tier = "FULL SET (Events round escalated to close mode)"; why = esc; plan.clear(); add(MAP.full[build], "the full set");
    roundNote = `Close mode: also the full sets of ${ER.later.map((b) => `--build ${b}`).join(" and ")} (tier.js --full …), both views.`;
  } else if (!app) {
    tier = "JEST ONLY (Events round)"; why = ["docs, tests or harness only"];
  } else {
    tier = "EVENTS ROUND — Jest (events off and on) + mapped walks + the Events build set, both views";
    why = [`every app change is Events-gated (${app} src file${app > 1 ? "s" : ""})`];
    add(ER.walks, "the Events build set (events round)");
    roundNote = `Events round: ${ER.later.join(" / ")} sets pending — once per round: before Dan's phone walk of the round or at the end of the day (a green nightly on the same dev head counts).`;
  }
} else if (INCUBATE) {
  // ── INCUBATE (Dan 2026-12-10, prompt b4b0b5d; until the App Store launch) ──
  // Per prompt: Jest (the build's two modes) + the walks walkmap.json maps to the diff, on policy.incubate.build, one view
  // unless the change is layout. Escalates to the full set, saying why, only for data / RLS / grants, auth, the sync /
  // poll / offline queues (policy.incubateEscalate) or anything bound for main. Plain UI or copy in a shared file doesn't.
  // An unmapped file runs the build's smoke set (and says to map it); it never escalates by itself.
  const P = MAP.policy, IN = P.incubate, IE = P.incubateEscalate;
  const escRe = new RegExp(IE.lines), layRe = new RegExp(IN.layoutLines);
  const walkCmds = new Map(Object.entries(MAP.walks).map(([id, w]) => [`tools/harness/${w.cmd}`, id]));
  const esc = [], smokeWhy = [], layoutWhy = flag("--both-views") ? ["--both-views"] : [];
  const offBuild = new Map();   // build → Map(ref → Set(why)): mapped walks that aren't on this build
  let app = 0;
  const addMapped = (refs, why) => {
    add(refs, why);
    const here = new Set(expand(refs).map((r) => r.split(":")[0]));
    for (const b of Object.keys(MAP.full)) {
      if (b === build) continue;
      for (const r of expand(refs, b)) {
        if (here.has(r.split(":")[0]) || [...offBuild.values()].some((m) => m.has(r))) continue;
        if (!offBuild.has(b)) offBuild.set(b, new Map());
        const m = offBuild.get(b); if (!m.has(r)) m.set(r, new Set()); m.get(r).add(why);
      }
    }
  };
  if (flag("--for-main")) esc.push("bound for main (--for-main)");
  if (branch && branch !== "dev" && !/^exp\//.test(branch)) esc.push(`--branch ${branch}: bound for main (incubate is for dev and exp/*)`);
  if (!base) esc.push("no diff given (incubate reads the diff)");
  const changedOf = (f, u = 0) => git("diff", `-U${u}`, `${base}..${head}`, "--", f);
  for (const f of files) {
    if (matches(f, P.tests)) { fileNotes.push(`${f}: tests (Jest)`); continue; }
    if (matches(f, P.docs)) { fileNotes.push(`${f}: docs (Jest)`); continue; }
    if (matches(f, P.harness)) { fileNotes.push(`${f}: harness (Jest)`); continue; }
    app++;
    if (matches(f, IE.files)) { esc.push(`${f} — data / auth / sync path (policy.incubateEscalate.files)`); continue; }
    if (matches(f, IN.layout)) layoutWhy.push(`${f} (a layout file)`);
    if (/^src\//.test(f)) {
      const changed = changedOf(f).split("\n").filter((l) => /^[+-](?![+-]{2} )/.test(l)).map((l) => l.slice(1));
      const code = changed.filter((l) => !/^\s*(\/\/|\/\*|\*)/.test(l));   // comment lines don't escalate
      const hit = code.find((l) => escRe.test(l));
      if (hit) { esc.push(`${f} — a changed line on a data / auth / sync path: "${hit.trim().slice(0, 90)}"`); continue; }
      const lay = changed.find((l) => layRe.test(l));
      if (lay) layoutWhy.push(`${f}: "${lay.trim().slice(0, 60)}"`);
    }
    let covered = false;
    if (MAP.lineRules.files.includes(f)) {
      const hunks = changedOf(f, 6).split(/^@@/m).slice(1).map((h) => {
        const body = h.split("\n").slice(1);
        return { at: (h.match(/\+(\d+)/) || [])[1], text: body.join("\n"), changed: body.filter((l) => /^[+-]/.test(l)).map((l) => l.slice(1)) };
      });
      for (const h of hunks) {
        if (h.changed.length && h.changed.every((l) => /^\s*(import\b|$)|^\s*\} from ['"]/.test(l) || /^\s*[A-Za-z_$][\w$]*,\s*$/.test(l))) { fileNotes.push(`${f}:${h.at} imports only`); continue; }
        let hit = MAP.lineRules.rules.filter((r) => new RegExp(r.lines).test(h.changed.join("\n")));
        let via = "";
        if (!hit.length) { hit = MAP.lineRules.rules.filter((r) => new RegExp(r.lines).test(h.text)); via = " (by its context)"; }
        if (!hit.length) { smokeWhy.push(`${f}:${h.at} — a hunk no line rule matches`); continue; }
        for (const r of hit) addMapped(r.walks, `${f}:${h.at} → ${r.why}${via}`);
      }
      fileNotes.push(`${f}: ${hunks.length} hunk(s) by line rules`);
      covered = true;
    }
    for (const r of MAP.rules) {
      if (!matches(f, r.files)) continue;
      covered = true;
      if (r.walks === "FULL") { smokeWhy.push(`${f} — ${r.why}`); continue; }
      if (r.walks === "SELF") { if (walkCmds.has(f)) addMapped([walkCmds.get(f)], `${f} — ${r.why}`); continue; }
      if (Array.isArray(r.walks) && r.walks.length === 0) { fileNotes.push(`${f}: ${r.why} — no walk`); continue; }
      addMapped(r.walks, `${f} — ${r.why}`);
    }
    for (const s of MAP.smokeIf) if (s.files && matches(f, s.files)) addMapped(s.walks, `${f} — ${s.why} (smoke)`);
    if (MAP.lineRules.files.includes(f)) {
      const d = changedOf(f).split("\n").filter((l) => /^[+-][^+-]/.test(l)).join("\n");
      for (const s of MAP.smokeIf) if (s.lines && new RegExp(s.lines).test(d)) addMapped(s.walks, `${f} — ${s.why} (smoke)`);
    }
    if (!covered) smokeWhy.push(`${f} — not in walkmap.json (map it this round)`);
  }
  const otherBuilds = Object.keys(MAP.full).filter((b) => b !== build);
  if (esc.length) {
    tier = "FULL SET (incubate escalated)"; why = esc; plan.clear(); offBuild.clear(); add(MAP.full[build], "the full set");
    roundNote = `The full set is every build: also ${otherBuilds.map((b) => `tier.js --full --build ${b}`).join(" and ")}, both views, then the preview.`;
  } else if (!app) {
    tier = "JEST ONLY (incubate)"; why = ["docs, tests or harness only"];
  } else {
    if (smokeWhy.length) add(MAP.smoke[build], "the build's smoke set (unmapped or global code)");
    const both = layoutWhy.length > 0;
    if (!both) for (const m of [plan, ...offBuild.values()]) for (const r of [...m.keys()]) {
      const [id, view] = r.split(":");
      if (view && view !== "phone" && MAP.walks[id].views?.phone) m.delete(r);
    }
    tier = `INCUBATE — Jest + mapped walks, ${both ? "both views" : "one view (phone)"}`;
    why = [`incubate mode (policy.mode "${MODE}"): no data, auth or sync change`];
    if (smokeWhy.length) why.push(`smoke set for: ${smokeWhy.join("; ")}`);
    if (both) why.push(`layout: ${layoutWhy.join("; ")}`);
    const extra = [...offBuild.entries()].filter(([, m]) => m.size).map(([b, m]) =>
      `on --build ${b} (not on ${build}): ${[...m.keys()].join(", ")} → node tier.js --incubate --build ${b} --base ${sh(base)} --head ${sh(head)} --only ${[...new Set([...m.keys()].map((r) => r.split(":")[0]))].join(",")} --no-jest --run`);
    roundNote = [...(extra.length ? [`Also mapped, ${extra.join(" · ")}`] : []),
      "The full set (every build, both views, then the preview) runs nightly, before any promotion and on \"full test\"."].join("\n");
  }
} else if (MANUAL_TIER) {
  // ── the manual per-push tier (Phase 1): smoke + the walks walkmap.json maps to the diff ──
  let full = flag("--full") ? ["requested (--full)"] : [];
  const walkCmds = new Map(Object.entries(MAP.walks).map(([id, w]) => [`tools/harness/${w.cmd}`, id]));
  const P0 = MAP.policy;
  if (QUICK && branch && !/^exp\//.test(branch)) full.push(`--quick is for exp/* only; ${branch} runs close mode`);
  for (const f of files) {
    let covered = false;
    if (QUICK && matches(f, P0.shared)) full.push(`${f} — shared code (policy.shared): Quick escalates to close mode`);
    if (/\.test\.js$/.test(f)) { fileNotes.push(`${f}: tests only (Jest covers them) — no walk`); continue; }
    if (MAP.lineRules.files.includes(f)) {
      const diff = git("diff", "-U6", `${base}..${head}`, "--", f);
      const hunks = diff.split(/^@@/m).slice(1).map((h) => {
        const body = h.split("\n").slice(1);
        return { at: (h.match(/\+(\d+)/) || [])[1], text: body.join("\n"), changed: body.filter((l) => /^[+-]/.test(l)).map((l) => l.slice(1)) };
      });
      for (const h of hunks) {
        if (h.changed.length && h.changed.every((l) => /^\s*(import\b|$)|^\s*\} from ['"]/.test(l) || /^\s*[A-Za-z_$][\w$]*,\s*$/.test(l))) { fileNotes.push(`${f}:${h.at} imports only`); continue; }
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
    for (const s of MAP.smokeIf) if (s.files && matches(f, s.files)) add(s.walks, `${f} — ${s.why} (smoke)`);
    if (!covered && !MAP.lineRules.files.includes(f)) full.push(`${f} — not in walkmap.json (fail safe; map it this round)`);
  }
  for (const f of files.filter((x) => MAP.lineRules.files.includes(x))) {
    const d = git("diff", "-U0", `${base}..${head}`, "--", f).split("\n").filter((l) => /^[+-][^+-]/.test(l)).join("\n");
    for (const s of MAP.smokeIf) if (s.lines && new RegExp(s.lines).test(d)) add(s.walks, `${f} — ${s.why} (smoke)`);
  }
  if (full.length) { tier = QUICK ? "FULL SET (Quick escalated to close mode)" : "FULL SET (manual --tier escalated)"; why = full; plan.clear(); add(MAP.full[build], "the full set"); }
  else if (QUICK) {
    tier = "QUICK — Jest + mapped walks (Quick — full set pending)";
  } else {
    tier = "SMOKE + MAPPED (manual --tier)";
    const mapped = new Map(plan); plan.clear();
    add(MAP.smoke[build], "smoke");
    for (const [r, w] of mapped) { if (!plan.has(r)) plan.set(r, new Set()); w.forEach((x) => plan.get(r).add(x)); }
  }
} else {
  // ── THE POLICY ──
  const P = MAP.policy;
  const kind = (f) => matches(f, P.tests) ? "tests" : matches(f, P.harness || []) ? "harness" : matches(f, P.full) ? "full" : matches(f, P.docs) ? "docs" : "unmapped";
  const byKind = { tests: [], harness: [], full: [], docs: [], unmapped: [] };
  for (const f of files) byKind[kind(f)].push(f);
  if (flag("--full") || !base) { tier = "FULL SET"; why = [flag("--full") ? "requested (--full: a promotion, the nightly run or \"full set\")" : "no diff given"]; }
  else if (byKind.full.length || byKind.unmapped.length) {
    tier = "FULL SET";
    if (byKind.full.length) why.push(`code / config / harness changed: ${byKind.full.join(", ")}`);
    if (byKind.unmapped.length) why.push(`not named by the policy (fail safe — name it in walkmap.json's policy): ${byKind.unmapped.join(", ")}`);
  } else { tier = "JEST ONLY"; why = [`docs, tests or harness only: ${[...byKind.docs, ...byKind.tests, ...byKind.harness].join(", ") || "(no files)"}`]; }
  if (tier === "FULL SET") add(MAP.full[build], "the full set");
}
const runJest = !flag("--no-jest") && !BASELINE && (/^FULL SET/.test(tier) || /^JEST ONLY/.test(tier) || /^QUICK/.test(tier) || /^EVENTS ROUND/.test(tier) || /^INCUBATE/.test(tier));
const WORKERS = Number(opt("--workers", BASELINE ? 1 : /^(FULL SET|EVENTS ROUND)/.test(tier) || (/^INCUBATE/.test(tier) && plan.size > 1) ? 4 : 1));
const entries = [...plan.entries()].filter(([r]) => !only || BASELINE || only.has(r.split(":")[0]) || only.has(r));

// ── the plan ──
const lines = [];
lines.push(`**Tier: ${tier}** · build ${build} · target ${target}${baseUrl ? ` (${baseUrl})` : ""} · ${base ? `${sh(base)}..${sh(head)}` : "no diff"}${entries.length ? ` · ${WORKERS} worker${WORKERS > 1 ? "s" : ""}` : ""}${runJest ? " · Jest" : ""}`);
if (why.length) lines.push(`${/escalated/.test(tier) ? "Escalated because" : "Why"}: ${why.join("; ")}`);
if (roundNote) lines.push(roundNote);
if (covers.length) lines.push(`Covers ${covers.length} commit${covers.length > 1 ? "s" : ""} (${branch ? `origin/${branch}, ` : ""}${sh(base)}..${sh(head)}): ${covers.map((c) => c.split(" ")[0]).join(", ")}`);
if ((MANUAL_TIER || EVENTS_ROUND || INCUBATE) && files.length) lines.push(`Changed files (${files.length}): ${files.join(", ")}`);
if (fileNotes.length) lines.push(`Notes: ${fileNotes.join("; ")}`);
if (entries.length) {
  lines.push("", "| # | walk | view | Chrome | why chosen |", "|---|---|---|---|---|");
  entries.forEach(([r, w], i) => {
    const [id, view] = r.split(":"); const wk = MAP.walks[id];
    lines.push(`| ${i + 1} | ${id} | ${view || "—"} | ${view === "desktop" || wk.chrome === "desk" ? "desktop" : "usual"} | ${[...w].join("<br>")} |`);
  });
}
console.log(lines.join("\n"));
if (!flag("--run")) process.exit(0);

// ── Jest: the build's flag off and on (one-add: Ask on, one add off | on; flag-off: Ask off | on) ──
function jest() {
  const at = git("rev-parse", "HEAD");
  const want = head ? git("rev-parse", head) : at;
  // events (2026-12-06): Preview's flags (Ask + one add) with Events off | on
  const modes = build === "one-add"
    ? [["one add off", { REACT_APP_FEATURE_ASK: "on" }], ["one add on", { REACT_APP_FEATURE_ASK: "on", REACT_APP_FEATURE_ONE_ADD: "on" }]]
    : build === "events"
      ? [["events off", { REACT_APP_FEATURE_ASK: "on", REACT_APP_FEATURE_ONE_ADD: "on" }], ["events on", { REACT_APP_FEATURE_ASK: "on", REACT_APP_FEATURE_ONE_ADD: "on", REACT_APP_FEATURE_EVENTS: "on" }]]
      : [["Ask off", {}], ["Ask on", { REACT_APP_FEATURE_ASK: "on" }]];
  const res = [];
  for (const [name, flags] of modes) {
    const env = { ...process.env, CI: "true", ...flags };
    if (!flags.REACT_APP_FEATURE_ASK) delete env.REACT_APP_FEATURE_ASK;
    if (!flags.REACT_APP_FEATURE_ONE_ADD) delete env.REACT_APP_FEATURE_ONE_ADD;
    if (!flags.REACT_APP_FEATURE_EVENTS) delete env.REACT_APP_FEATURE_EVENTS;
    const t = Date.now();
    // node + react-scripts' own bin, no shell: `npx … shell: true` starts cmd.exe on Windows, and Norton's command-line
    // heuristic blocks cmd.exe launched from the nightly's scheduled task (2026-12-02).
    const r = spawnSync(process.execPath, [path.join(ROOT, "node_modules", "react-scripts", "bin", "react-scripts.js"), "test", "--watchAll=false"], { cwd: ROOT, env, encoding: "utf8", maxBuffer: 64 << 20 });
    const txt = (r.stdout || "") + (r.stderr || "");
    const suites = (txt.match(/Test Suites:.*$/m) || ["Test Suites: ?"])[0], tests = (txt.match(/Tests:.*$/m) || ["Tests: ?"])[0];
    res.push({ name, ok: r.status === 0, line: `${suites.trim()} · ${tests.trim()}`, secs: Math.round((Date.now() - t) / 1000) });
    console.log(`Jest (${name}) → ${r.status === 0 ? "PASS" : "FAIL"} · ${suites.trim()} · ${tests.trim()}`);
  }
  return { tree: at === want ? sh(at) : `${sh(at)} — NOT the head tested (${sh(want)}): check out the head to Jest it`, ok: at === want, res };
}

// ── walks ──
const houses = require("./houses.js");
const logDir = path.join(HERE, "out", "tier");
fs.mkdirSync(logDir, { recursive: true });
const REPEAT = BASELINE ? Number(opt("--repeat", 1)) : 1;
const jobs = [];
for (let rep = 1; rep <= REPEAT; rep++) for (const [r] of entries) {
  const [id, view] = r.split(":"); const w = MAP.walks[id];
  const variants = w.variants ? Object.entries(w.variants) : [[null, {}]];
  for (const [vname, venv] of variants) jobs.push({ r, id, view, w, vname, venv, rep, desk: view === "desktop" || w.chrome === "desk", mins: w.mins || 1,
    label: `${id}${view ? ` · ${view}` : ""}${vname ? ` · ${vname}` : ""}${REPEAT > 1 ? ` · #${rep}` : ""}` });
}

function envFor(job, worker) {
  const { w, view, desk, venv } = job;
  const env = { ...process.env, ...(w.env || {}), ...(view ? w.views[view] : {}) };
  for (const k of ["OP_PORT", "OP_PROFILE", "OP_CHROME_FLAGS", "OP_PAIR_PORT", "OP_PAIR_PROFILE", "OP_PAIR_USER"]) delete env[k];
  Object.assign(env, { OP_HOUSE: worker.house, OP_WALK_HOUSE: worker.house, OP_USER: worker.user });
  Object.assign(env, desk ? { OP_PORT: String(worker.deskPort), OP_PROFILE: worker.deskProfile, OP_CHROME_FLAGS: DESK_FLAGS } : { OP_PORT: String(worker.port), OP_PROFILE: worker.profile });
  if (worker.pair) Object.assign(env, { OP_PAIR_PORT: String(worker.pairPort), OP_PAIR_PROFILE: worker.pairProfile, OP_PAIR_USER: worker.pair });
  Object.assign(env, { OP_WALK_ID: job.id, OP_TIMING_VIEW: view || (desk ? "desktop" : "phone"), OP_TIMING_SET: TIMING_SET });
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
    const tag = `w${worker.w} · ${worker.house}`;
    job.wtag = `w${worker.w}`;
    const child = spawn("bash", ["runwalk.sh", `${tag} · ${job.label}`, "bash", "-c", cmdFor(job)], { cwd: HERE, env: envFor(job, worker) });
    let text = "";
    child.stdout.on("data", (d) => { text += d; });
    child.stderr.on("data", (d) => { text += d; });
    child.on("close", () => {
      process.stdout.write(text.split("\n").filter((l) => l && !l.startsWith("RESULT\t") && !l.startsWith("TIMINGS ")).join("\n") + "\n");
      const rl = text.split("\n").reverse().find((l) => l.startsWith("RESULT\t"));
      let [, , status, sum, retry, secs, slow] = rl ? rl.split("\t") : [null, job.label, "FAIL", "(no RESULT line)", "", String(Math.round((Date.now() - t) / 1000)), ""];
      if (job.venv._expect === "PASS on retry") { const ok = status === "PASS" && /^PASS on retry/.test(retry); sum = `expected PASS on retry → ${status} (${retry || "no retry"})`; status = ok ? "PASS" : "FAIL"; }
      if (job.venv._expect === "FAIL, not retried") { const ok = status === "FAIL" && !retry; sum = `expected FAIL, not retried → ${status}, ${retry || "not retried"}`; status = ok ? "PASS" : "FAIL"; }
      const tl = text.split("\n").reverse().find((l) => l.startsWith("TIMINGS "));
      let timings = null; try { timings = tl ? JSON.parse(tl.slice(8)) : null; } catch (e) { timings = null; }
      resolve({ label: job.label, job, worker: tag, chrome: job.desk ? "desktop" : "usual", status, sum, retry, slow: (slow || "").trim(), timings, secs: Number(secs) });
    });
  });
}

let lockToken = null;
(async () => {
  const t0 = Date.now();
  const J = runJest ? jest() : null;
  const results = [];
  const finalLines = [];
  if (jobs.length) {
    if (target === "local") {
      const port = process.env.OP_LOCAL_PORT || "3000";
      const up = spawnSync("bash", ["-c", `curl -s -o /dev/null -w '%{http_code}' http://localhost:${port}/`], { encoding: "utf8" }).stdout;
      if (up !== "200") { console.error(`--target local: nothing on http://localhost:${port}/ (node local/serve.js <build dir> ${port})`); process.exit(2); }
    }
    // THE HOUSE LOCK: claim the harness houses before any reset (a second runner waits, then refuses, naming the holder).
    if (!process.env.OP_HOUSE_LOCK) {
      const houselock = require("./houselock.js");
      try { lockToken = houselock.acquire(opt("--runner", "manual"), { waitS: Number(opt("--lock-wait", 120)) }); }
      catch (e) { console.error(e.message); process.exit(3); }
      process.env.OP_HOUSE_LOCK = lockToken;
      const free = () => { if (lockToken) { try { houselock.release(lockToken); } catch (e) { /* the lease expires */ } lockToken = null; } };
      process.on("exit", free);
      for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => { free(); process.exit(130); });
      console.log(`house lock: held (${opt("--runner", "manual")} on ${require("os").hostname()})`);
    }
    const ws = Array.from({ length: WORKERS }, (_, i) => houses.worker(i + 1));
    for (const w of ws) { const h = houses.load().houses[w.house]; if (!h?.id) throw new Error(`houses.json: ${w.house} has no id (local/make-house.js)`); if (h.retired) throw new Error(`houses.json: ${w.house} is retired`); }
    const queue = BASELINE ? [...jobs] : [...jobs].sort((a, b) => b.mins - a.mins);
    console.log(`\n== ${WORKERS} worker${WORKERS > 1 ? "s" : ""} (${ws.map((w) => `w${w.w} ${w.house}/${w.user}${w.pair ? `+${w.pair}` : ""}`).join(", ")}) · ${queue.length} jobs${BASELINE ? ", one at a time" : ", longest first"}`);
    // needsPair: only a worker whose house has a second member; solo: only a one-member house
    const fits = (j, w) => (!j.w.needsPair || w.pair) && (!j.w.solo || !w.pair);
    const take = (w) => { const i = queue.findIndex((j) => fits(j, w)); return i < 0 ? null : queue.splice(i, 1)[0]; };
    if (BASELINE) {
      // alone: one job at a time, each on the first house that fits it (a solo walk can't have Harness A)
      const all = houses.load().workers.map((_, i) => houses.worker(i + 1));
      while (queue.length) {
        const j = queue[0]; const w = all.find((x) => fits(j, x));
        if (!w) break;
        queue.shift(); results.push(await runJob(j, w));
        if (!ws.includes(w)) ws.push(w);
      }
    } else {
      // UNLOADED walks (walkmap "unloaded": true) assert timings, and 4 workers on one desktop stall a browser for
      // seconds (2026-12-02: meal-auto-add's ✓ 6 s late while the server answered in < 100 ms). They leave the
      // pool and run after it, one at a time, with every pool Chrome stopped.
      const later = [];
      for (let i = queue.length - 1; i >= 0; i--) if (queue[i].w.unloaded) later.unshift(queue.splice(i, 1)[0]);
      await Promise.all(ws.map(async (w) => { for (let job = take(w); job; job = take(w)) results.push(await runJob(job, w)); }));
      if (later.length) {
        for (const w of ws) for (const [port, prof] of [[w.port, w.profile], [w.deskPort, w.deskProfile], [w.pairPort, w.pairProfile]])
          spawnSync("node", ["chrome.js", "stop"], { cwd: HERE, env: { ...process.env, OP_PORT: String(port), OP_PROFILE: prof }, encoding: "utf8" });
        console.log(`\n== unloaded, alone after the pool: ${later.map((j) => j.label).join(", ")}`);
        for (const j of later) { const w = ws.find((x) => fits(j, x)); if (w) results.push(await runJob(j, w)); else queue.push(j); }
      }
    }
    for (const j of queue) results.push({ label: j.label, job: j, worker: "—", chrome: j.desk ? "desktop" : "usual", status: "FAIL", sum: `no worker could take it (${j.w.needsPair ? "needs a pair" : "needs a one-member house"})`, retry: "", slow: "", secs: 0 });
    if (WORKERS > 1 && !flag("--no-final-reset")) {
      // the final read-back on every worker's house: a real reset, the same refuse-to-stray guard
      const resetCmd = target === "local" ? "node -r ./local/use-local.js local/reset-state.js" : "node local/reset-state.js remote";
      for (const w of ws) {
        const env = { ...process.env, OP_HOUSE: w.house, OP_USER: w.user, OP_PORT: String(w.port), OP_PROFILE: w.profile, ...(baseUrl ? { OP_BASE_URL: baseUrl } : {}) };
        delete env.OP_CHROME_FLAGS;
        const r = spawnSync("bash", ["-c", `timeout 60 node chrome.js start >/dev/null 2>&1; timeout 180 ${resetCmd} 2>&1 | grep 'reset:'; timeout 60 node chrome.js stop >/dev/null 2>&1`], { cwd: HERE, env, encoding: "utf8" });
        finalLines.push(`w${w.w} · ${(r.stdout || "").trim().slice(0, 260) || "(no reset line)"}`);
      }
      for (const l of finalLines) console.log(l);
    }
    for (const w of ws) for (const [port, prof] of [[w.port, w.profile], [w.deskPort, w.deskProfile], [w.pairPort, w.pairProfile]])
      spawnSync("node", ["chrome.js", "stop"], { cwd: HERE, env: { ...process.env, OP_PORT: String(port), OP_PROFILE: prof }, encoding: "utf8" });
  }

  // ── baselines: per wait, the median over the runs of each run's max ──
  let baseLines = [];
  if (BASELINE) {
    let all = { about: "", sets: {} };
    try { all = JSON.parse(fs.readFileSync(BASELINE_FILE, "utf8")); } catch (e) { /* first time */ }
    all.about = "Speed baselines per wait (ms), each walk run alone (node tier.js --baseline). lib.js prints SLOW when a run's wait exceeds 2× its baseline and is at least 500 ms over it — a note, never a FAIL. Keyed by '<target> <build>' then '<walk>:<view>'. Re-measure after editing a walk (a poll wait is named by its line).";
    const set = all.sets[TIMING_SET] || (all.sets[TIMING_SET] = { walks: {} });
    const samples = {};
    // a run that failed on other checks still timed its waits (it reached them); the report marks it
    const fromFail = new Set();
    for (const x of results) if (x.timings) { if (x.status !== "PASS") fromFail.add(x.timings.walk); for (const [n, ms] of Object.entries(x.timings.ms)) ((samples[x.timings.walk] ||= {})[n] ||= []).push(ms); }
    for (const [wk, names] of Object.entries(samples)) {
      set.walks[wk] = set.walks[wk] || {};
      for (const [n, arr] of Object.entries(names)) { const s = [...arr].sort((a, b) => a - b); set.walks[wk][n] = s[Math.floor((s.length - 1) / 2)]; baseLines.push(`${wk} · ${n}: ${s.map((v) => (v / 1000).toFixed(1)).join(", ")} s → baseline ${(set.walks[wk][n] / 1000).toFixed(1)} s${fromFail.has(wk) ? " (from a run that FAILED other checks)" : ""}`); }
    }
    set.measured = new Date().toISOString().slice(0, 16).replace("T", " ") + " UTC";
    set.sha = sh("HEAD");
    if (baseUrl) set.url = baseUrl;
    fs.writeFileSync(BASELINE_FILE, JSON.stringify(all, null, 2) + "\n");
  }

  const mins = ((Date.now() - t0) / 60000).toFixed(1);
  const failed = results.filter((x) => x.status !== "PASS");
  const slowed = results.filter((x) => x.slow);
  const serial = (results.reduce((s, x) => s + x.secs, 0) / 60).toFixed(1);
  const order = new Map(jobs.map((j, i) => [j.label, i]));
  results.sort((a, b) => (order.get(a.label) ?? 999) - (order.get(b.label) ?? 999));
  const baseSet = (() => { try { return JSON.parse(fs.readFileSync(BASELINE_FILE, "utf8")).sets[TIMING_SET]?.walks || {}; } catch (e) { return {}; } })();
  const unbased = results.filter((x) => x.timings).flatMap((x) => Object.keys(x.timings.ms).filter((n) => (baseSet[x.timings.walk] || {})[n] == null).map((n) => `${x.timings.walk} ${n}`));
  const rep = [lines.join("\n"), ""];
  if (J) rep.push(`**Jest on ${J.tree}:** ${J.res.map((r) => `${r.name} ${r.ok ? "PASS" : "FAIL"} (${r.line})`).join(" · ")}`, "");
  if (jobs.length) rep.push(
    `**Ran ${results.length} walks in ${mins} min on ${WORKERS} worker${WORKERS > 1 ? "s" : ""}${WORKERS > 1 ? ` (their summed walk time ${serial} min)` : ""} — ${results.length - failed.length} PASS, ${failed.length} FAIL${results.some((x) => x.retry && !/^expected/.test(x.sum)) ? `, ${results.filter((x) => x.retry && !/^expected/.test(x.sum)).length} with an infra retry` : ""}${slowed.length ? `, ${slowed.length} SLOW (a note, not a FAIL)` : ""}.**`, "",
    `| walk | worker · house | Chrome | result | summary | retry | speed | time |`, `|---|---|---|---|---|---|---|---|`,
    ...results.map((x) => `| ${x.label} | ${x.worker} | ${x.chrome} | ${x.status} | ${x.sum} | ${x.retry || ""} | ${x.slow ? `SLOW: ${x.slow}` : x.timings ? "ok" : ""} | ${Math.round(x.secs / 6) / 10} min |`));
  if (unbased.length && !BASELINE) rep.push("", `Waits with no baseline for ${TIMING_SET} (not judged for speed; \`--baseline\`): ${[...new Set(unbased)].join(", ")}`);
  if (baseLines.length) rep.push("", `**Baselines written (${TIMING_SET}, timings-baseline.json):**`, "", ...baseLines.map((l) => `- ${l}`));
  if (finalLines.length) rep.push("", "**Final read-back (a reset per house):**", "", ...finalLines.map((l) => `- ${l}`));
  const ok = !failed.length && !finalLines.some((l) => !/reset: PASS/.test(l)) && (!J || (J.ok && J.res.every((r) => r.ok)));
  console.log("\n" + rep.join("\n"));
  if (out) fs.writeFileSync(out, rep.join("\n") + "\n");
  if (branch && !BASELINE) {
    tested[`${branch} · ${build} · ${target}`] = { head, at: new Date().toISOString(), result: ok ? "PASS" : "FAIL", covers: covers.map((c) => c.split(" ")[0]) };
    fs.writeFileSync(TESTED_FILE, JSON.stringify(tested, null, 2) + "\n");
  }
  process.exit(ok ? 0 : 1);
})();
