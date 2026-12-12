// Static server for the CRA production build, with the SPA fallback. No dependencies.
//   node local/serve.js [buildDir] [port]      defaults: <repo>/build, OP_LOCAL_PORT or 3000
// Nothing is cached, so a rebuild is picked up on the next page load.
const http = require("http"), fs = require("fs"), path = require("path");
const root = path.resolve(process.argv[2] || path.join(__dirname, "..", "..", "..", "build"));
const port = Number(process.argv[3] || process.env.OP_LOCAL_PORT || 3000);
const types = { ".html": "text/html", ".js": "application/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml", ".ico": "image/x-icon", ".map": "application/json", ".txt": "text/plain", ".woff2": "font/woff2" };
if (!fs.existsSync(path.join(root, "index.html"))) { console.log(`no build at ${root} — run: CI=true npx react-scripts build`); process.exit(1); }
http.createServer((req, res) => {
  let p = path.join(root, decodeURIComponent(req.url.split("?")[0]));
  if (!p.startsWith(root) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) p = path.join(root, "index.html");
  res.writeHead(200, { "Content-Type": types[path.extname(p)] || "application/octet-stream", "Cache-Control": "no-store" });
  fs.createReadStream(p).pipe(res);
}).on("error", (e) => {
  // a port already taken is fatal: never let a run walk whatever else is serving there (2026-12-12: a leftover server)
  console.log(`serve.js: cannot listen on ${port}: ${e.code || e.message}`); process.exit(2);
}).listen(port, "127.0.0.1", () => {
  // OP_SERVE_PIDFILE: this process's own pid, written once listening, so a runner stops exactly this server (a
  // backgrounded "(cd … && node …) &" gives $! of the subshell, and killing that left node serving: 2026-12-11/12)
  if (process.env.OP_SERVE_PIDFILE) fs.writeFileSync(process.env.OP_SERVE_PIDFILE, String(process.pid));
  console.log(`serving ${root} on http://localhost:${port}/`);
});
