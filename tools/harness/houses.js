// houses.js — the harness's test houses (SPEC_parallel_testing Phase 2). houses.json lists every household a walk or a
// reset may touch, by name AND id; anything else is refused before any write. OP_HOUSE (a name) picks the house:
// unset → Cody Test House (the legacy single house, kept until Dan retires it). Workers: one house + one Chrome pair
// each (tier.js --workers).
const fs = require("fs");
const path = require("path");
const FILE = path.join(__dirname, "houses.json");
const DEFAULT = "Cody Test House";

const load = () => JSON.parse(fs.readFileSync(FILE, "utf8"));
const save = (data) => fs.writeFileSync(FILE, JSON.stringify(data, null, 2) + "\n");
// the house this process works on: { name, id, user, pair? } — or null when OP_HOUSE names no harness house
function current() {
  const name = process.env.OP_HOUSE || DEFAULT;
  const h = load().houses[name];
  return h ? { name, ...h } : null;
}
// record a house's id (make-house.js); refuses to move an existing name to another id
function record(name, entry) {
  const data = load();
  const had = data.houses[name];
  if (had && had.id && entry.id && had.id !== entry.id) throw new Error(`houses.json: ${name} is ${had.id}, not ${entry.id} — refusing to overwrite`);
  data.houses[name] = { ...(had || {}), ...entry };
  save(data);
}
// worker w (1-based) → its house, user and Chrome ports / profiles
function worker(w) {
  const data = load();
  const spec = data.workers[w - 1];
  if (!spec) throw new Error(`houses.json: no worker ${w}`);
  return { w, ...spec, port: 9340 + w, profile: `profile-w${w}`, deskPort: 9350 + w, deskProfile: `profile-desk-w${w}`, pairPort: 9360 + w, pairProfile: `profile-pair-w${w}` };
}
module.exports = { FILE, DEFAULT, load, save, current, record, worker };
