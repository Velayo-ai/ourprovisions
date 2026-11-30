// retry-probe.js — proves runwalk.sh's ONE infra retry (SPEC_parallel_testing Phase 1.4 / Verify 3). No browser.
//   OP_INJECT=net    attempt 1 dies with net::ERR_CONNECTION_RESET BEFORE any check → runwalk retries once; attempt 2
//                    passes → "PASS on retry (infra: net::ERR_CONNECTION_RESET)"
//   OP_INJECT=check  a check FAILS (its detail even carries net::ERR_… text) → never retried: one attempt, FAIL
//   OP_INJECT=none   one passing check
//   bash runwalk.sh "retry-probe · net" env OP_INJECT=net node local/retry-probe.js
const { log } = require("../lib.js");
const mode = process.env.OP_INJECT || "none";
const attempt = Number(process.env.OP_ATTEMPT || 1);
log(`retry-probe: inject ${mode}, attempt ${attempt}`);
if (mode === "net" && attempt === 1) {
  console.log("RETRY-PROBE ERROR: net::ERR_CONNECTION_RESET at https://dev.ourprovisions.velayo.ai/ (injected, before the first check)");
  process.exit(1);
}
if (mode === "check") {
  log("FAIL  injected check  — the page said net::ERR_CONNECTION_RESET after a check had run (injected)");
  log("0/1 FAIL");
  process.exit(1);
}
log(`PASS  probe check (attempt ${attempt})`);
log("1/1 ALL PASS");
