// serve-sweep.js — stop leftover build servers (local/serve.js) that a runner started and never stopped.
//   node local/serve-sweep.js            stops every node process running serve.js on a build under out/nightly/build-*
// Only the nightly's own servers match (their command line carries serve.js AND an out/nightly/build-<b> folder), so a
// person's `npm start`, a manual `node local/serve.js` on another build, or any other node is never touched.
// Why (2026-12-12): before the one-server-per-build fix, each night's servers outlived their build. The 12-12 nightly
// found :3000 taken, moved to :3005, and walked a build that wasn't the one it had just made.
const { execFileSync } = require("child_process");

if (process.platform === "win32") {
  // -like treats \ literally and the slash direction varies: match on the parts, not the path
  const ps = "$p = Get-CimInstance Win32_Process | Where-Object { $_.Name -eq 'node.exe' -and $_.CommandLine -like '*serve.js*' -and $_.CommandLine -like '*nightly*build-*' }; ($p | Measure-Object).Count; $p | ForEach-Object { try { Stop-Process -Id $_.ProcessId -Force -ErrorAction Stop } catch {} }";
  const n = execFileSync("powershell", ["-NoProfile", "-Command", ps], { encoding: "utf8" }).trim().split(/\r?\n/)[0];
  console.log(`serve-sweep: stopped ${n} leftover build server(s)`);
} else {
  const lines = execFileSync("ps", ["-axww", "-o", "pid=,command="], { encoding: "utf8", maxBuffer: 16 << 20 }).split("\n");
  const ours = lines.map((l) => l.trim().match(/^(\d+)\s+(.*)$/)).filter(Boolean)
    .filter(([, pid, c]) => Number(pid) !== process.pid && /^\S*\/?node\s/.test(c) && /\sserve\.js\s|\/serve\.js\s/.test(c) && /out\/nightly\/build-/.test(c));   // the program itself is node (not a shell whose script mentions it)
  for (const [, pid] of ours) { try { process.kill(Number(pid), "SIGKILL"); } catch (e) { /* already gone */ } }
  console.log(`serve-sweep: stopped ${ours.length} leftover build server(s)`);
}
