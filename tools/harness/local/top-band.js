// Portrait header + status-bar area must be pixel-identical before and after a rotation cycle, on every tab.
// Also: what is actually drawn at the top in portrait, and does the JS-measured top inset survive a rotation
// (installed-app geometry emulated). LOCAL build, dev test account. node local/top-band.js
const { LOCAL_URL } = require("./use-local");
const { sleep, log, connect, firstPage, OUT } = require("../lib");
const path = require("path"), fs = require("fs"), crypto = require("crypto");
const vp = (width, height, isLandscape) => ({ width, height, deviceScaleFactor: 2, isMobile: true, hasTouch: true, isLandscape });
const UP = vp(390, 844, false), SIDE = vp(844, 390, true);
const MID = [vp(600, 600, false), vp(844, 600, true), vp(500, 390, true), vp(390, 500, false), vp(700, 700, true)];
const TOP = { x: 0, y: 0, width: 390, height: 220 };
let fails = 0, checks = 0;
const check = (name, ok, detail = "") => { checks++; if (!ok) fails++; log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`); };
const sha = (buf) => crypto.createHash("sha1").update(buf).digest("hex").slice(0, 12);

(async () => {
  const browser = await connect();
  const page = await firstPage(browser);
  const go = async (hash) => { await page.evaluate((h) => { window.location.hash = h; }, hash); await sleep(1500); };
  // count the pixels that differ between two PNG captures, decoded in the page
  // decoded here in Node (a PNG: zlib-inflated IDAT, per-row filters undone) — a second tab would push the app's tab into
  // the background, where screenshots hang, and the app's page won't load a data: image
  const decodePng = (buf) => {
    const zlib = require("zlib");
    let p = 8, w = 0, h = 0, ct = 0; const idat = [];
    while (p < buf.length) {
      const len = buf.readUInt32BE(p), type = buf.toString("ascii", p + 4, p + 8), data = buf.subarray(p + 8, p + 8 + len);
      if (type === "IHDR") { w = data.readUInt32BE(0); h = data.readUInt32BE(4); ct = data[9]; }
      else if (type === "IDAT") idat.push(data);
      else if (type === "IEND") break;
      p += 12 + len;
    }
    const bpp = ct === 6 ? 4 : ct === 2 ? 3 : ct === 4 ? 2 : 1;
    const raw = zlib.inflateSync(Buffer.concat(idat)), stride = w * bpp, out = Buffer.alloc(h * stride);
    for (let y = 0; y < h; y++) {
      const f = raw[y * (stride + 1)], row = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
      for (let x = 0; x < stride; x++) {
        const A = x >= bpp ? out[y * stride + x - bpp] : 0, B = y > 0 ? out[(y - 1) * stride + x] : 0, C = x >= bpp && y > 0 ? out[(y - 1) * stride + x - bpp] : 0;
        let v = row[x];
        if (f === 1) v += A; else if (f === 2) v += B; else if (f === 3) v += (A + B) >> 1;
        else if (f === 4) { const pp = A + B - C, pa = Math.abs(pp - A), pb = Math.abs(pp - B), pc = Math.abs(pp - C); v += pa <= pb && pa <= pc ? A : pb <= pc ? B : C; }
        out[y * stride + x] = v & 255;
      }
    }
    return { w, h, bpp, px: out };
  };
  // Same = the 8×8-pixel block averages match: no block off by more than 48 in any channel (the small dots' antialiased edges reach ~42 after a rotation; a 1 px move or an overlay is far past it). Text edges re-rasterised after
  // a rotation (headless compositing switches antialiasing) differ pixel by pixel but not in block averages; a header that
  // moved, a fade or blur layer, or anything newly painted changes whole blocks.
  const pixelDiff = async (a, b) => {
    const A = decodePng(Buffer.from(a)), B = decodePng(Buffer.from(b));
    if (A.w !== B.w || A.h !== B.h || A.bpp !== B.bpp) return { same: false, note: "size differs" };
    const S = 8; let blocks = 0, off = 0, worst = 0, px = 0;
    for (let i = 0; i < A.w * A.h; i++) { const o = i * A.bpp; if (Math.abs(A.px[o] - B.px[o]) > 24 || Math.abs(A.px[o + 1] - B.px[o + 1]) > 24 || Math.abs(A.px[o + 2] - B.px[o + 2]) > 24) px++; }
    for (let by = 0; by + S <= A.h; by += S) for (let bx = 0; bx + S <= A.w; bx += S) {
      blocks++; let d = 0;
      for (let c = 0; c < 3; c++) { let sa = 0, sb = 0; for (let y = by; y < by + S; y++) for (let x = bx; x < bx + S; x++) { const o = (y * A.w + x) * A.bpp + c; sa += A.px[o]; sb += B.px[o]; } d = Math.max(d, Math.abs(sa - sb) / (S * S)); }
      worst = Math.max(worst, d); if (d > 48) off++;
    }
    return { same: off === 0, note: `${off} of ${blocks} 8×8 blocks off by > 48 (worst ${Math.round(worst)}); ${px} edge pixels differ` };
  };
  const shotTop = async () => { await page.evaluate(() => window.scrollTo(0, 0)); await sleep(350); return page.screenshot({ clip: TOP }); };
  // everything that paints in the top band, front to back, at three x positions
  const topStack = () => page.evaluate(() => {
    const seen = new Map();
    for (const x of [20, 195, 370]) for (const y of [2, 30, 60, 100]) {
      for (const el of document.elementsFromPoint(x, y)) {
        const cs = getComputedStyle(el);
        const key = (el.className && typeof el.className === "string" ? "." + el.className.trim().split(/\s+/)[0] : el.tagName.toLowerCase());
        if (!seen.has(key)) seen.set(key, `${key}[${cs.position}${cs.backgroundImage !== "none" ? " gradient" : ""}${(cs.backdropFilter && cs.backdropFilter !== "none") || (cs.filter && cs.filter !== "none") ? " blur/filter" : ""} bg ${cs.backgroundColor}]`);
      }
    }
    const ls = document.querySelector(".ls-root"), head = document.querySelector(".ls-head");
    const safe = document.querySelector(".safe-top");
    return {
      stack: [...seen.values()],
      lsRoot: ls ? getComputedStyle(ls).display : "absent",
      lsFadeBox: head ? `${head.getBoundingClientRect().width}x${head.getBoundingClientRect().height}` : "absent",
      safeTop: safe ? (() => { const r = safe.getBoundingClientRect(); return `top ${r.top} h ${r.height}`; })() : "absent",
      insetTop: getComputedStyle(document.documentElement).getPropertyValue("--op-inset-top").trim(),
      bodyClass: document.body.className,
      fixedCreamOnBody: [...document.body.children].filter((el) => getComputedStyle(el).position === "fixed" && getComputedStyle(el).display !== "none").map((el) => el.className),
    };
  });
  const cycle = async (kind) => {
    if (kind === "plain") { await page.setViewport(SIDE); await sleep(700); await page.setViewport(UP); }
    else if (kind === "add") { await page.setViewport(SIDE); await sleep(500); await page.evaluate(() => { const g = document.querySelector(".ls-grid"); if (g) g.scrollTop = 60; }); await sleep(300); await page.setViewport(UP); }
    else { for (let i = 0; i < 6; i++) { await page.setViewport(MID[i % MID.length]); await sleep(30); await page.setViewport(SIDE); await sleep(40 + i * 30); await page.setViewport(MID[(i + 2) % MID.length]); await sleep(20); await page.setViewport(UP); await sleep(60); } }
    await sleep(900);
  };

  await page.setViewport(UP);
  await page.goto(LOCAL_URL + "#/home", { waitUntil: "networkidle2", timeout: 60000 });
  await sleep(2500);
  await page.evaluate(() => localStorage.setItem("op_landscape_hint_visits", "3"));

  // ── A. browser tab: pixel-identical top band, every tab, three kinds of rotation cycle ──
  for (const [hash, name] of (process.argv[2] === "B" ? [] : [["#/home", "Home"], ["#/plan", "Plan"], ["#/browse", "Browse"], ["#/shop", "Shop"]])) {
    await go(hash);
    const before = await shotTop();
    fs.writeFileSync(path.join(OUT, `top-${name}-before.png`), before);
    const s0 = await topStack();
    if (name === "Shop") log("Shop top band, portrait, before: " + JSON.stringify(s0));
    for (const kind of ["plain", "add", "rapid"]) {
      await cycle(kind);
      const after = await shotTop();
      // Not PNG bytes (2026-12-01): byte-equality failed 12/12 on bands that look identical — text edges re-rasterise.
      const diff = await pixelDiff(before, after);
      const same = diff.same;
      fs.writeFileSync(path.join(OUT, `top-${name}-after-${kind}.png`), after);
      check(`${name}: header + status-bar area unchanged after a ${kind} rotation cycle (block averages)`, same, `${diff.note}${same ? "" : ` · ${sha(before)} → ${sha(after)}`}`);
    }
    const s1 = await topStack();
    check(`${name}: nothing new paints in the top band after rotating (same layers, landscape view display:none, inset unchanged)`,
      JSON.stringify(s1) === JSON.stringify(s0) && s1.lsRoot === "none" && s1.lsFadeBox === "0x0", s1.lsRoot + " / fade box " + s1.lsFadeBox + " / inset " + s1.insetTop);
  }

  // ── B. installed-app geometry: navigator.standalone + a 47px status-bar gap → the JS-measured inset through rotations ──
  const cdp = await page.createCDPSession();
  const metrics = (w, h, sw, sh, land) => cdp.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, screenWidth: sw, screenHeight: sh, deviceScaleFactor: 2, mobile: true, screenOrientation: { type: land ? "landscapePrimary" : "portraitPrimary", angle: land ? 90 : 0 } });
  const sid = await page.evaluateOnNewDocument(() => { try { Object.defineProperty(navigator, "standalone", { get: () => true }); } catch (e) {} });
  await metrics(390, 797, 390, 844, false);
  await page.goto(LOCAL_URL + "#/shop", { waitUntil: "networkidle2" });
  await page.reload({ waitUntil: "networkidle2" }); await sleep(3000);   // a hash change is not a new document
  const inset = () => page.evaluate(() => ({ v: getComputedStyle(document.documentElement).getPropertyValue("--op-inset-top").trim(), safe: (() => { const r = document.querySelector(".safe-top").getBoundingClientRect(); return `${r.top}/${r.height}`; })(), standalone: navigator.standalone, gap: screen.height - innerHeight }));
  const i0 = await inset();
  log("installed-app emulation, portrait: " + JSON.stringify(i0));
  check("emulation took: standalone, 47px gap → --op-inset-top 47px", i0.v === "47px", JSON.stringify(i0));
  const seenInsets = [];
  for (let i = 0; i < 6; i++) {
    // sideways (iOS hides the bar: full height), with a half-turned size on the way out and back
    if (i % 2) { await metrics(600, 600, 844, 390, true); await sleep(30); }
    await metrics(844, 390, 844, 390, true); await sleep([60, 200, 500][i % 3]);
    const side = (await inset()).v;
    if (i % 3 === 0) { await metrics(390, 500, 390, 844, false); await sleep(40); }
    await metrics(390, 797, 390, 844, false); await sleep(900);
    seenInsets.push(`${side}→${(await inset()).v}`);
  }
  check("the measured top inset comes back after every rotation (0 sideways → 47px upright)", seenInsets.every((s) => s === "0px→47px"), seenInsets.join(" "));
  // the stale case this guards: upright again but the first readings are mid-rotation numbers
  await metrics(844, 390, 844, 390, true); await sleep(400);
  await metrics(390, 600, 390, 844, false); await sleep(100);       // not a bar height: must not be latched as "no bar"
  const mid = (await inset()).v;
  await metrics(390, 797, 390, 844, false); await sleep(900);
  check("a mid-rotation reading does not stick: settled upright → 47px", (await inset()).v === "47px", `mid ${mid} → settled ${(await inset()).v}`);
  await page.removeScriptToEvaluateOnNewDocument(sid.identifier);
  await cdp.send("Emulation.clearDeviceMetricsOverride").catch(() => {});
  await cdp.detach();
  await page.setViewport(UP);
  await page.goto(LOCAL_URL + "#/home", { waitUntil: "networkidle2" });
  log(`DONE ${checks - fails}/${checks} passed`);
  await browser.disconnect();
})().catch((e) => { console.log("TOPBAND ERROR:", e.message.split("\n")[0]); process.exit(1); });
