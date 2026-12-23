// events-walk.js — Events slice 1 (SPEC_events rev 5 §7.1, prompt c6fa2ac): the parts a harness can drive, on a build
// with REACT_APP_FEATURE_EVENTS=on (flag-on only: the walk refuses a page without data-op-events="op-events:on").
//   The creator is the worker's pool user (OP_HOUSE / OP_USER, the worker's harness Chrome). The guest is a FRESH
//   account, made for this run in an isolated browser context of the same Chrome (no cookies, no storage): it opens
//   the event invite link first (the durable hold keeps the code), signs up through Clerk (dev: +clerk_test, code
//   424242), and the app's own bootstrap joins the event. Its address and password are generated and never printed.
//   Checks: Places (Your places, then Your events in date order with dates, + New event, Ended (n) folds and unfolds);
//   Create event (slice 2: two options, both enabled, the household one chosen by default; this walk picks "Just the
//   people I invite"; Create and invite lands in the event with Invite
//   aboard ready); the header's name and dates; the invite's share text (occasion + dates) and its link's `until`;
//   the guest lands in the event with ONE membership and no place of its own; the guest reads zero rows of the
//   creator's home (list, catalog, meals, staples, contributors, the household row), with the creator's own counts
//   non-zero so the zeros mean something; an ended event (update_event_dates into the past) shows "Ended …" and none
//   of the add / check / quantity / plan controls; RUM spans carry household.kind (event in the event, home at home).
//   Clean-up, always (also after a failure): the guest's membership removed (remove_member), both events deleted
//   (delete_household), the fresh Clerk user deleted where Clerk allows it; read back: the creator's places are its
//   home alone, the guest has no membership. The seeded home rows go with the next reset (runwalk / tier.js).
//   Joining (Dan's walk 2026-12-06: an existing member saw an explanation card, then the event): both guests, the fresh
//   account and an EXISTING user with a home (the worker's pair, harness-a2, where the worker has one; otherwise an
//   account made for the run that first names its own place), are sampled every 250 ms from opening the invite until
//   they land: a screenshot (out/ev-join-<path>-NNN.jpg) and what shows (header, cards, banner, Joining…, first-run
//   surfaces), printed as a timeline. Checked on both: no other place's content and no first-run surface at any signed-in
//   sample, "You're aboard <event>." (no emoji), and they end in the event with their own places untouched.
//   OP_RESET=remote OP_HOUSE="Harness B" OP_WALK_HOUSE="Harness B" OP_USER=B OP_PORT=9342 OP_PROFILE=profile-w2 \
//     OP_BASE_URL=<a flag-on preview> bash runwalk.sh events-walk node walks/events-walk.js
//   (tier.js --build events runs it on the events build: a local build on :3000 with node -r ./local/use-local.js.)
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const lib = require("../lib");
const houses = require("../houses");
const { restFor } = require("../local/rest");
const { log, sleep, connect, firstPage, applyView, shot } = lib;
const { spawnSync } = require("child_process");
const puppeteer = require("puppeteer-core");

const BASE = lib.DEV_URL;   // read after use-local.js (a local build) has set it
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
// the app's own formatting (src/lib/events.js), restated so the walk checks the words, not the function
const day = (s) => { const [y, m, d] = s.split("-").map(Number); return { y, m, d }; };
const fmtDates = (a, b) => {
  const x = day(a), y = day(b);
  if (x.y !== y.y) return `${MONTHS[x.m - 1]} ${x.d}, ${x.y} – ${MONTHS[y.m - 1]} ${y.d}, ${y.y}`;
  if (x.m !== y.m) return `${MONTHS[x.m - 1]} ${x.d} – ${MONTHS[y.m - 1]} ${y.d}`;
  if (x.d === y.d) return `${MONTHS[x.m - 1]} ${x.d}`;
  return `${MONTHS[x.m - 1]} ${x.d}–${y.d}`;
};
const fmtDay = (s) => { const x = day(s); return `${MONTHS[x.m - 1]} ${x.d}`; };
// The header's dates (prompt 81d72ec): the years only when a date isn't in this year or the next (the invite keeps them).
const hdrDates = (a, b) => {
  const x = day(a), y = day(b), ty = new Date().getFullYear(), near = (v) => v.y === ty || v.y === ty + 1;
  if (near(x) && near(y)) return x.y !== y.y ? `${MONTHS[x.m - 1]} ${x.d} – ${MONTHS[y.m - 1]} ${y.d}` : fmtDates(a, b);
  if (x.y !== y.y) return fmtDates(a, b);
  return `${fmtDates(a, b)}, ${x.y}`;
};
const iso = (dt) => `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
const plus = (n) => { const t = new Date(); t.setHours(12, 0, 0, 0); t.setDate(t.getDate() + n); return iso(t); };

let pass = 0, total = 0;
const check = (name, ok, detail = "") => {
  total++; if (ok) pass++;
  log(`${ok ? "PASS" : "FAIL"} ${name}${!ok && detail ? "  " + String(detail).slice(0, 300) : ""}`);
  return ok;
};
const waitFor = async (fn, ms = 15000, step = 300) => { const t0 = Date.now(); let v; while (Date.now() - t0 < ms) { v = await fn().catch(() => null); if (v) return v; await sleep(step); } return v; };

// visible text of a page / of the open sheet; a button by its leading text
const text = (p) => p.evaluate(() => document.body.innerText.replace(/\s+/g, " "));
const clickButton = (p, re, within = "body") => p.evaluate((src, within) => {
  const re = new RegExp(src);
  const root = document.querySelector(within) || document.body;
  const b = [...root.querySelectorAll("button")].find((x) => x.offsetParent && re.test(x.innerText.replace(/\s+/g, " ").trim()));
  if (b) b.click();
  return !!b;
}, re.source, within);
const openPlaces = async (p) => {
  await p.waitForSelector('button[aria-label="Manage place"]', { visible: true, timeout: 30000 });
  await p.evaluate(() => document.querySelector('button[aria-label="Manage place"]').click());
  return waitFor(() => p.evaluate(() => /YOUR PLACES/i.test(document.body.innerText)), 8000);
};
const home = async (p, hash = "#/home") => {
  await p.goto(`${BASE}?ev=${Date.now()}${hash}`, { waitUntil: "networkidle2" });
  await p.waitForFunction(() => window.Clerk && window.Clerk.user, { timeout: 30000 });
  await p.waitForSelector('button[aria-label="Manage place"]', { visible: true, timeout: 30000 });
  await sleep(1500);
};
// the header is upper-cased by CSS: compare its text case-blind (has / is)
const headerLabel = (p) => p.evaluate(() => (document.querySelector('button[aria-label="Manage place"]')?.innerText || "").replace(/\s+/g, " ").trim());
const has = (a, b) => String(a).toLowerCase().includes(String(b).toLowerCase());
const headerDates = (p) => p.evaluate(() => (document.querySelector(".op-event-header-dates")?.innerText || "").replace(/\s+/g, " ").trim());
// the controls an ended event hides (App.js: .app-root[data-op-event-ended] …), counted where visible
const HIDDEN_WHEN_ENDED = [".hdr-action", ".helm-plus", ".shop-check", ".add-btn", ".qty-controls", ".rv-plan", ".plan-welcome-add", ".deck-actions", ".board-actions", ".plan-addall"];
// Home's List card, empty: who can add (one add's card; an event says "aboard")
// Calm Home (on dev since 2026-12-23): the list is a section, its line .calm-sub (not "Shopped …", the All set state's)
const deckStatus = (p) => p.evaluate(() => (document.querySelector(".home-list-card .deck-status, .home.calm .calm-list .calm-sub:not(.calm-shopped)")?.innerText || "").replace(/\s+/g, " ").trim());
// the Edit place / Edit event sheet, read by its words (textContent: the labels are upper-cased by CSS)
const editSheet = (p) => p.evaluate(() => {
  const words = (re) => [...document.querySelectorAll("div, button, span")].some((e) => e.offsetParent && re.test((e.textContent || "").replace(/\s+/g, " ").trim()));
  return {
    editEvent: words(/^Edit event$/), editPlace: words(/^Edit place$/),
    eventName: words(/^Event$/), placeName: words(/^Place$/),   // the field headings (no "name" since 2026-12-20: iOS AutoFill)
    footEvent: words(/^Anyone aboard can change the photo, the name, the dates and the wordmark\.$/),
    footPlace: words(/^Anyone in the place can change the photo, the name, and the wordmark\.$/),
    deleteEvent: words(/^Delete event$/), deletePlace: words(/^Delete place$/),
    deletes: [...document.querySelectorAll("div")].map((e) => (e.textContent || "").replace(/\s+/g, " ").trim()).find((t) => /^Deletes .+ for everyone aboard\. This can't be undone\.$/.test(t)) || null,
    photo: words(/^(Choose a photo|Replace photo)$/),
    dates: [...document.querySelectorAll(".op-edit-event-dates input[type=date]")].map((i) => i.value),
  };
});
const visibleControls = (p) => p.evaluate((sels) => {
  const out = {};
  for (const s of sels) { const n = [...document.querySelectorAll(s)].filter((e) => e.offsetParent || e.getClientRects().length).length; if (n) out[s] = n; }
  return out;
}, HIDDEN_WHEN_ENDED);
// Create event's button and the line under it (Dan 2026-12-07: they follow "Who's it for?")
const createFoot = (p) => p.evaluate(() => {
  const d = document.querySelector('[role="dialog"][aria-label="New event"]');
  if (!d) return null;
  const btn = [...d.querySelectorAll("button")].filter((b) => !b.getAttribute("role") && b.offsetParent).pop();
  const foot = d.querySelector(".op-create-foot");
  return { button: btn ? btn.innerText.trim() : "", line: foot ? foot.innerText.trim() : "" };
});
// Starts / Ends layout (SPEC_events E21; Dan's iPhone walk 2026-12-06): inside the sheet's content box, side by side,
// a gap between them, equal widths, left-aligned, and nothing scrolls sideways. Read at the current text size.
const datesLayout = (p, pairSel) => p.evaluate((pairSel) => {
  const pair = document.querySelector(pairSel);
  if (!pair) return null;
  // the sheet's content box: the nearest ancestor with horizontal padding
  let pad = pair.parentElement;
  while (pad && !(parseFloat(getComputedStyle(pad).paddingLeft) > 0 && parseFloat(getComputedStyle(pad).paddingRight) > 0)) pad = pad.parentElement;
  const cs = getComputedStyle(pad), r = pad.getBoundingClientRect();
  const box = { left: r.left + parseFloat(cs.paddingLeft) + parseFloat(cs.borderLeftWidth), right: r.right - parseFloat(cs.paddingRight) - parseFloat(cs.borderRightWidth) };
  // nothing on the way up scrolls sideways
  const wide = [];
  for (let e = pair; e && e !== document.documentElement; e = e.parentElement) if (e.scrollWidth > e.clientWidth + 0.5 && getComputedStyle(e).overflowX !== "visible") wide.push(`${e.tagName}.${e.className}`.slice(0, 60));
  const ins = [...pair.querySelectorAll('input[type="date"]')];
  const rs = ins.map((i) => i.getBoundingClientRect());
  const r1 = (x) => Math.round(x * 10) / 10;
  return {
    n: ins.length, vw: innerWidth, docScrollW: document.documentElement.scrollWidth, wide,
    box: { left: r1(box.left), right: r1(box.right) }, inputs: rs.map((x) => ({ left: r1(x.left), right: r1(x.right), top: r1(x.top), w: r1(x.width) })),
    gap: rs.length === 2 ? r1(rs[1].left - rs[0].right) : null, align: ins.map((i) => getComputedStyle(i).textAlign),
    // the calendar icon inside each field (Dan's iPhone 2026-12-07): on the right, inside the input, decoration only, and
    // clear of the text — the input's content box (where the date is drawn) ends before the icon starts
    icons: ins.map((i) => {
      const ico = i.parentElement && i.parentElement.querySelector(".op-date-ico");
      if (!ico) return null;
      const a = ico.getBoundingClientRect(), b = i.getBoundingClientRect(), c = getComputedStyle(i);
      const textRight = b.right - parseFloat(c.paddingRight) - parseFloat(c.borderRightWidth);
      return { inside: a.left >= b.left + b.width / 2 && a.right <= b.right + 0.5 && a.top >= b.top - 0.5 && a.bottom <= b.bottom + 0.5,
        clear: r1(a.left - textRight), hidden: ico.getAttribute("aria-hidden") === "true", passThrough: getComputedStyle(ico).pointerEvents === "none",
        textFits: i.scrollWidth <= i.clientWidth + 1 };
    }),
  };
}, pairSel);
const datesFit = (L) => !!L && L.n === 2 && L.wide.length === 0 && L.docScrollW <= L.vw
  && L.inputs.every((x) => x.left >= L.box.left - 0.5 && x.right <= L.box.right + 0.5)
  && Math.abs(L.inputs[0].top - L.inputs[1].top) < 1 && L.gap >= 8 && Math.abs(L.inputs[0].w - L.inputs[1].w) <= 1
  && L.align.every((a) => a === "left" || a === "start")
  && L.icons.length === 2 && L.icons.every((x) => x && x.inside && x.clear >= 0 && x.hidden && x.passThrough && x.textFits);
// The layout at today's text size and at the largest step (XXL, 1.75); the scale is put back after.
const datesFitBoth = async (p, pairSel) => {
  const base = await datesLayout(p, pairSel);
  const prev = await p.evaluate(() => { const st = document.documentElement.style, v = st.getPropertyValue("--op-text-scale"); st.setProperty("--op-text-scale", "1.75"); return v; });
  await sleep(150);
  const xxl = await datesLayout(p, pairSel);
  await p.evaluate((v) => { document.documentElement.style.setProperty("--op-text-scale", v || "1"); }, prev);
  return { ok: datesFit(base) && datesFit(xxl), base, xxl };
};
const dateVals = (p, sel) => p.evaluate((sel) => [...document.querySelectorAll(sel)].map((i) => ({ v: i.value, min: i.min })), sel);
const setInput = (p, sel, v) => p.evaluate((sel, v) => {
  const el = document.querySelector(sel);
  if (!el) return false;
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(el, v);
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
  return true;
}, sel, v);

// ── Joining, sampled (Dan's walk 2026-12-06) ──
// What shows, read once: the header's place, the event dates, the join banner, the calm "Joining …" state, Home's
// cards (section.deck, by their labels), the greeting, the first-run surfaces (the welcome sheet, the landscape tip),
// the signed-out door, and whether Clerk has a user. Only what is rendered and visible counts.
const joinSample = (p) => p.evaluate(() => {
  const vis = (el) => !!el && (el.offsetParent !== null || getComputedStyle(el).position === "fixed") && el.getClientRects().length > 0;
  const txt = (el) => (el ? el.innerText.replace(/\s+/g, " ").trim() : "");
  const hdr = document.querySelector('button[aria-label="Manage place"]');
  const banner = [...document.querySelectorAll(".op-join-banner, div")].find((d) => vis(d) && /^(🎉 )?You joined |^You're aboard /.test(txt(d)) && d.children.length <= 3);
  const joining = document.querySelector(".op-joining");
  const body = txt(document.body);
  return {
    signedIn: !!(window.Clerk && window.Clerk.user),
    door: vis(document.querySelector(".home-welcome-actions")),
    header: vis(hdr) ? txt(hdr) : "",
    dates: txt(document.querySelector(".op-event-header-dates")),
    banner: banner ? txt(banner).replace(/\s*×$/, "") : "",
    joining: vis(joining) ? txt(joining) : "",
    decks: [...document.querySelectorAll("section.deck")].filter(vis).map((d) => d.getAttribute("aria-label") || d.className),
    greeting: vis(document.querySelector(".home-greeting")) ? txt(document.querySelector(".home-greeting")) : "",
    welcomeSheet: /What should we call your first place\?/.test(body),
    tip: vis(document.querySelector(".home-list-tip")),
    head: body.slice(0, 90),
  };
});
// Samples every 250 ms (each with a screenshot) until the page has sat in the event for 1.5 s, or maxMs.
async function sampleJoin(p, label, eventName, maxMs = 45000) {
  const out = [], t0 = Date.now();
  let settled = 0;
  for (let n = 0; Date.now() - t0 < maxMs; n++) {
    const tick = Date.now();
    const s = await joinSample(p).catch((e) => ({ err: e.message.split("\n")[0] }));
    s.t = Math.round((tick - t0) / 100) / 10;
    await p.screenshot({ path: path.join(lib.OUT, `ev-join-${label}-${String(n).padStart(3, "0")}.jpg`), type: "jpeg", quality: 40 }).catch(() => {});
    s.landed = !!s.header && has(s.header, eventName) && !s.joining;
    out.push(s);
    settled = s.landed ? settled + 1 : 0;
    if (settled >= 6) break;
    const wait = 250 - (Date.now() - tick);
    if (wait > 0) await sleep(wait);
  }
  return out;
}
// One line per stretch of identical samples: "0.0–1.2 s  header … · cards … · banner …".
function joinTimeline(samples) {
  const key = (s) => s.err ? `error ${s.err}` : [
    !s.signedIn ? "signed out" : null, s.door ? "the sign-in door" : null,
    s.joining ? `"${s.joining}"` : null, s.header ? `header "${s.header}"${s.dates ? ` (${s.dates})` : ""}` : null,
    s.greeting ? `greeting` : null, s.decks.length ? `cards [${s.decks.join(", ")}]` : null,
    s.banner ? `banner "${s.banner}"` : null, s.welcomeSheet ? "WELCOME SHEET" : null, s.tip ? "landscape tip" : null,
  ].filter(Boolean).join(" · ") || `blank / splash ("${s.head.slice(0, 40)}")`;
  const lines = [];
  for (const s of samples) {
    const k = key(s), last = lines[lines.length - 1];
    if (last && last.k === k) { last.to = s.t; last.n++; } else lines.push({ k, from: s.t, to: s.t, n: 1 });
  }
  return lines.map((l) => `${l.from.toFixed(1)}–${l.to.toFixed(1)} s (${l.n})  ${l.k}`);
}
// The rule, per sample: once signed in (and past the sign-in door), nothing but the calm state, a blank / splash, or
// the event itself. Another place's header, Home's cards or greeting before landing, a first-run surface: a breach.
function joinBreaches(samples, eventName) {
  return samples.filter((s) => !s.err && s.signedIn && !s.door).filter((s) =>
    s.welcomeSheet || (!s.landed && (s.decks.length || s.greeting || s.tip || (s.header && !has(s.header, eventName)))) || (s.header && !has(s.header, eventName)))
    .map((s) => `${s.t}s ${s.header || "-"} [${s.decks.join(",")}]${s.welcomeSheet ? " WELCOME" : ""}${s.tip ? " TIP" : ""}${s.greeting ? " greeting" : ""}`);
}
const ABOARD_BANNER = (name) => `You're aboard ${name}.`;

// Clerk testing token (the @clerk/testing method): the dev instance's bot protection (a CAPTCHA) never resolves headless,
// so the guest's Frontend API calls carry __clerk_testing_token, minted per run from the DEV secret key
// (CLERK_DEV_SECRET_KEY in .env.test.local; never printed; anything but sk_test_ is refused).
function fapiHost() {
  const raw = fs.readFileSync(path.join(lib.ROOT, ".env.local"), "utf8");
  const pk = (raw.match(/^REACT_APP_CLERK_PUBLISHABLE_KEY=(.*)$/m) || [])[1]?.trim() || "";
  if (!/^pk_test_/.test(pk)) throw new Error("the Clerk publishable key in .env.local is not a dev (pk_test_) key");
  return Buffer.from(pk.slice("pk_test_".length), "base64").toString("utf8").replace(/\$$/, "");
}
async function testingToken() {
  const sk = lib.env("CLERK_DEV_SECRET_KEY");
  if (!/^sk_test_/.test(sk)) throw new Error("CLERK_DEV_SECRET_KEY is not a dev (sk_test_) key — refusing");
  const r = await fetch("https://api.clerk.com/v1/testing_tokens", { method: "POST", headers: { Authorization: `Bearer ${sk}` } });
  if (!r.ok) throw new Error(`Clerk testing token: HTTP ${r.status}`);
  const j = await r.json();
  if (!j.token) throw new Error("Clerk testing token: no token in the answer");
  return j.token;
}

// The existing user: the worker's pair (harness-a2, in its own harness Chrome) when the worker has one — a pool user
// already in a place — else an account made for the run that first gets and names its own place ("Evie's Place").
async function existingUser(browser, h) {
  if (process.env.OP_PAIR_PORT && process.env.OP_PAIR_USER) {
    const dir = path.join(__dirname, "..");
    const env = { ...process.env, OP_PORT: process.env.OP_PAIR_PORT, OP_PROFILE: process.env.OP_PAIR_PROFILE };
    spawnSync("node", ["chrome.js", "start"], { cwd: dir, env, timeout: 60000 });
    let pb = await puppeteer.connect({ browserURL: `http://127.0.0.1:${process.env.OP_PAIR_PORT}`, defaultViewport: lib.VIEWPORT });
    let pg = await firstPage(pb);
    await applyView(pg);
    await pg.goto(`${BASE}#/home`, { waitUntil: "networkidle2" });
    const signedIn = await waitFor(() => pg.evaluate(() => !!(window.Clerk && window.Clerk.loaded && window.Clerk.user)), 15000);
    if (!signedIn) {
      pb.disconnect();
      spawnSync("node", ["signin.js"], { cwd: dir, env: { ...env, OP_USER: process.env.OP_PAIR_USER, OP_HOUSE: h.name, OP_BASE_URL: BASE }, timeout: 180000 });
      pb = await puppeteer.connect({ browserURL: `http://127.0.0.1:${process.env.OP_PAIR_PORT}`, defaultViewport: lib.VIEWPORT });
      pg = await firstPage(pb);
      await applyView(pg);
      await pg.goto(`${BASE}#/home`, { waitUntil: "networkidle2" });
    }
    await waitFor(async () => (await headerLabel(pg)) || null, 30000);
    const r = restFor(pg);
    const clerk = await pg.evaluate(() => window.Clerk.user.id);
    const me = (await r.rest("GET", `users?select=id&clerk_id=eq.${encodeURIComponent(clerk)}`))[0].id;
    return { kind: "pair", label: `the pair ${process.env.OP_PAIR_USER}`, page: pg, rest: r.rest, rpc: r.rpc, me,
      close: async () => { await pg.goto("about:blank").catch(() => {}); pb.disconnect(); spawnSync("node", ["chrome.js", "stop"], { cwd: dir, env, timeout: 60000 }); } };
  }
  // no pair: an account for the run, with its own named place first
  const ctx = await browser.createBrowserContext();
  const pg = await ctx.newPage();
  await applyView(pg);
  const fapi = fapiHost(), ttok = await testingToken();
  await pg.setRequestInterception(true);
  pg.on("request", (req) => {
    if (req.isInterceptResolutionHandled()) return;
    let u; try { u = new URL(req.url()); } catch (e) { req.continue(); return; }
    if (u.host === fapi) { u.searchParams.set("__clerk_testing_token", ttok); req.continue({ url: u.toString() }); } else req.continue();
  });
  await pg.goto(`${BASE}#/home`, { waitUntil: "networkidle2" });
  await pg.waitForFunction(() => window.Clerk && window.Clerk.loaded, { timeout: 30000 });
  const domain = lib.env(`OP_USER_${process.env.OP_USER.toUpperCase()}_EMAIL`).split("@")[1];
  const email = `opev-${Date.now().toString(36)}x+clerk_test@${domain}`;
  const password = `${crypto.randomBytes(12).toString("base64url")}Aa1!`;
  const ok = await pg.evaluate(async (email, password) => {
    try {
      if (!document.getElementById("clerk-captcha")) { const d = document.createElement("div"); d.id = "clerk-captcha"; document.body.appendChild(d); }
      window.Clerk.client.captchaBypass = true;
      let su = await window.Clerk.client.signUp.create({ emailAddress: email, password });
      if (su.status === "missing_requirements" && (su.missingFields || []).includes("first_name")) su = await su.update({ firstName: "Evie" });
      await su.prepareEmailAddressVerification({ strategy: "email_code" });
      su = await su.attemptEmailAddressVerification({ code: "424242" });
      if (su.status !== "complete") return false;
      await window.Clerk.setActive({ session: su.createdSessionId });
      return true;
    } catch (e) { return false; }
  }, email, password);
  if (!ok) throw new Error("the existing user's sign-up failed");
  const r = restFor(pg);
  const clerk = await waitFor(() => pg.evaluate(() => window.Clerk.user && window.Clerk.user.id), 20000);
  const me = await waitFor(async () => (await r.rest("GET", `users?select=id&clerk_id=eq.${encodeURIComponent(clerk)}`))[0]?.id, 20000, 500);
  const own = await waitFor(async () => (await r.rest("GET", `household_members?select=household_id&user_id=eq.${me}&deleted_at=is.null`))[0]?.household_id, 20000, 500);
  await r.rest("PATCH", `households?id=eq.${own}`, { name: "Evie's Place" });
  await pg.evaluate(() => sessionStorage.clear());
  await pg.goto(`${BASE}?r=${Date.now()}#/home`, { waitUntil: "networkidle2" });
  await waitFor(async () => has(await headerLabel(pg), "Evie's Place") || null, 30000, 500);
  return { kind: "made", label: "an account made for the run, with its own place (Evie's Place)", page: pg, rest: r.rest, rpc: r.rpc, me, own, ctx,
    close: async () => {
      await r.rpc("delete_household", { p_household_id: own }).catch(() => {});
      await pg.evaluate(async () => { try { await window.Clerk.user.delete(); } catch (e) { /* kept */ } }).catch(() => {});
      await ctx.close().catch(() => {});
    } };
}

(async () => {
  const h = houses.current();
  if (!h || !h.id || !process.env.OP_USER) throw new Error(`OP_HOUSE / OP_USER must name a pool house and its user (got ${process.env.OP_HOUSE} / ${process.env.OP_USER})`);
  const tag = `EV ${Date.now().toString(36)}`;
  const browser = await connect();
  const A = await firstPage(browser);
  await applyView(A);

  // spans off the wire (one-list-walk's way: the RUM agent POSTs OTLP JSON to /v1/rumotlp; its URL is never logged)
  const spans = [];
  const attrVal = (v) => (v ? (v.stringValue ?? v.intValue ?? v.boolValue ?? v.doubleValue ?? null) : null);
  A.on("request", (req) => {
    if (!/\/v1\/rumotlp/.test(req.url()) || req.method() !== "POST") return;
    try {
      const body = JSON.parse(req.postData() || "{}");
      for (const rs of body.resourceSpans || []) for (const ss of rs.scopeSpans || []) for (const sp of ss.spans || []) {
        spans.push({ name: sp.name, at: Date.now(), attrs: Object.fromEntries((sp.attributes || []).map((a) => [a.key, attrVal(a.value)])) });
      }
    } catch (e) { /* not JSON */ }
  });
  // the share sheet, captured: navigator.share records its payload (the walk reads the text and the link)
  await A.evaluateOnNewDocument(() => {
    window.__opShared = [];
    Object.defineProperty(navigator, "share", { configurable: true, value: (d) => { window.__opShared.push(d); return Promise.resolve(); } });
  });
  // create_event's answer (the new event's id)
  let createdId = null;
  A.on("response", async (r) => {
    if (r.request().method() === "POST" && /\/rest\/v1\/rpc\/create_event/.test(r.url()) && r.ok()) { try { createdId = JSON.parse(await r.text()); } catch (e) { /* ignore */ } }
  });

  await home(A);
  const marker = await A.evaluate(() => document.querySelector(".app-root")?.getAttribute("data-op-events"));
  if (marker !== "op-events:on") throw new Error(`not an events build (data-op-events = ${marker}) — events-walk is flag-on only`);
  const { rest, rpc } = restFor(A);
  const clerkA = await A.evaluate(() => window.Clerk.user.id);
  const meA = (await rest("GET", `users?select=id&clerk_id=eq.${encodeURIComponent(clerkA)}`))[0].id;
  if ((await headerLabel(A)).toLowerCase() !== h.name.toLowerCase()) throw new Error(`the app is on "${await headerLabel(A)}", not ${h.name}`);

  // leftovers from a crashed run (2026-12-12: "EV mxjwitcn Weekend" outlived a walk whose Chrome went away mid-run, and
  // every later run failed its clean-up check on that house): events this user owns, named by an events walk's tag
  // ("EV <base36> …" / "HEV <base36> …"), are deleted before the walk starts. Never anything else.
  const leftovers = ((await rpc("get_my_households", {})) || []).filter((x) => x.kind === "event" && x.role === "owner" && /^H?EV [0-9a-z]{6,} /.test(x.name || ""));
  for (const x of leftovers) {
    await rpc("delete_household", { p_household_id: x.household_id }).then(() => log(`NOTE  a leftover walk event deleted before the walk: ${x.name}`), (e) => log(`NOTE  leftover ${x.name} not deleted: ${e.message.split("\n")[0]}`));
  }
  if (leftovers.length) await home(A);   // the Places list as it is now

  const events = [];   // ids to delete, whatever happens
  let guest = null;    // { ctx, page, rest, me }
  let existing = null; // the existing user (existingUser)
  try {
    // ── Home's List card on the empty home (after the reset): today's line ──
    // (a house with 8+ staples may show the landscape tip in the line's place, as the card intends: either is today's card)
    // (calm Home: a house that shopped in the last 7 days reads "All set." in place of the empty line — Amendment 3 D)
    const homeCard = await waitFor(() => A.evaluate(() => (document.querySelector(".home-list-card, .home.calm .calm-list:not([data-state=\"unknown\"])")?.innerText || "").replace(/\s+/g, " ").trim() || null), 8000);
    const homeLine = await deckStatus(A);
    const allSet = await A.evaluate(() => document.querySelector(".home.calm .calm-list")?.getAttribute("data-state") === "shopped");
    check("Home's List card on a home: \"Everyone in the house can add to it.\" (or the landscape tip; calm: or \"All set.\"), never \"aboard\"",
      !!homeCard && !/aboard/i.test(homeCard) && (homeLine === "Everyone in the house can add to it." || (homeLine === "" && /sideways/i.test(homeCard)) || (allSet && /^Shopping list All set\./.test(homeCard))), homeCard);

    // ── seed the home so the guest's zeros mean something: a global and a custom item on the list, a meal ──
    const g = (await rest("GET", "catalog_items?select=id&is_global=eq.true&deleted_at=is.null&order=name&limit=2"));
    const custom = (await rest("POST", "catalog_items", { name: `${tag} custom`, category: "Other", is_global: false, household_id: h.id, created_by: meA }))[0];
    await rpc("adjust_list_item_quantity", { p_household_id: h.id, p_catalog_item_id: g[0].id, p_delta: 1 });
    await rpc("adjust_list_item_quantity", { p_household_id: h.id, p_catalog_item_id: custom.id, p_delta: 1 });
    await rest("POST", "meals", { household_id: h.id, name: `${tag} meal`, created_by: meA });

    // ── Places: Your places, then Your events (+ New event) ──
    check("Places opens", await openPlaces(A));
    let t = await text(A);
    const iPlaces = t.search(/YOUR PLACES/i), iEvents = t.search(/YOUR EVENTS/i), iNew = t.indexOf("+ New event");
    check("Places: \"Your places\" first, then \"Your events\" with + New event", iPlaces >= 0 && iEvents > iPlaces && iNew > iEvents, JSON.stringify({ iPlaces, iEvents, iNew }));
    check(`Places: ${h.name} is under Your places`, t.slice(iPlaces, iEvents).toLowerCase().includes(h.name.toLowerCase()));

    // ── Create event: the sheet, the disabled household option, Create and invite ──
    check("+ New event opens the New event sheet", await clickButton(A, /^\+ New event$/) && !!(await waitFor(() => A.$('[role="dialog"][aria-label="New event"]'), 5000)));
    const opt = await A.evaluate(() => {
      const d = document.querySelector('[role="dialog"][aria-label="New event"]');
      return [...d.querySelectorAll('[role="radio"]')].map((b) => ({ text: b.innerText.replace(/\s+/g, " ").trim(), disabled: b.disabled, checked: b.getAttribute("aria-checked") }));
    });
    const hhOpt = opt.find((o) => /household \+ anyone I invite/.test(o.text));
    // slice 2 (E20): two options, both enabled; the household one names the open place and is chosen by default.
    // This walk's events are standalone, so it picks "Just the people I invite" (household-events-walk covers hosting).
    check("Create: \"<place> household + anyone I invite\" is enabled, names the open place, chosen by default (E20)", !!hhOpt && !hhOpt.disabled && hhOpt.checked === "true" && hhOpt.text.toLowerCase().includes(h.name.toLowerCase()), JSON.stringify(opt));
    check("Create: \"Just the people I invite\" is enabled", opt.some((o) => /^Just the people I invite/.test(o.text) && !o.disabled), JSON.stringify(opt));
    const footHh = await createFoot(A);
    check(`Create, the household option: the button reads "Create event", the line "${h.name} is aboard. Guests join free."`,
      !!footHh && footHh.button === "Create event" && footHh.line === `${h.name} is aboard. Guests join free.`, JSON.stringify(footHh));
    await clickButton(A, /^Just the people I invite/, '[role="dialog"][aria-label="New event"]');
    await sleep(100);
    const footInv = await createFoot(A);
    check('Create, "Just the people I invite": the button reads "Create and invite", the line "Friends join free." (live on the change)',
      !!footInv && footInv.button === "Create and invite" && footInv.line === "Friends join free.", JSON.stringify(footInv));
    check("Create: choosing \"Just the people I invite\" checks it", await A.evaluate(() => [...document.querySelectorAll('[role="dialog"][aria-label="New event"] [role="radio"]')].some((b) => /^Just the people I invite/.test(b.innerText.trim()) && b.getAttribute("aria-checked") === "true")));
    const name1 = `${tag} Weekend`, s1 = plus(30);
    let e1 = plus(32);   // Edit event moves it to plus(33)
    await A.type('[role="dialog"][aria-label="New event"] input:not([type])', name1, { delay: 10 });
    const dates = await A.$$('[role="dialog"][aria-label="New event"] input[type="date"]');
    const NEW = '[role="dialog"][aria-label="New event"]', NEWD = `${NEW} input[type="date"]`;
    const fitNew = await datesFitBoth(A, `${NEW} .op-date-pair`);
    check("Create: Starts / Ends side by side inside the sheet, a gap, left-aligned, no sideways overflow, the calendar icon on the right inside each, clear of the text (today's text size and XXL)", fitNew.ok, JSON.stringify(fitNew.ok ? { vw: fitNew.base.vw, gap: fitNew.base.gap, w: fitNew.base.inputs.map((x) => x.w), clear: fitNew.xxl.icons.map((x) => x.clear) } : fitNew));
    const setEnds = (v) => dates[1].evaluate((el, v) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(el, v); el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true })); }, v);
    await setInput(A, NEWD, s1); await sleep(100);
    const f1 = await dateVals(A, NEWD);                                   // Ends empty: follows Starts
    await setEnds(e1); await sleep(100);
    await setInput(A, NEWD, plus(40)); await sleep(100);
    const f2 = await dateVals(A, NEWD);                                   // Ends earlier: follows Starts
    const fitNewVal = await datesFitBoth(A, `${NEW} .op-date-pair`);     // the same, with dates in both fields
    check("Create: with dates in both, the date text stays clear of the icon, no overflow (today's text size and XXL)", fitNewVal.ok, JSON.stringify(fitNewVal.ok ? { clear: fitNewVal.xxl.icons.map((x) => x.clear) } : fitNewVal));
    await setInput(A, NEWD, s1); await sleep(100);
    const f3 = await dateVals(A, NEWD);                                   // Ends later: stays
    check("Create: Ends follows Starts when empty or earlier, stays when later; Ends' min is Starts (E21)",
      f1[1].v === s1 && f1[1].min === s1 && f2[1].v === plus(40) && f3[1].v === plus(40) && f3[1].min === s1, JSON.stringify({ f1, f2, f3 }));
    await setEnds(e1);
    await clickButton(A, /^Create and invite$/, '[role="dialog"][aria-label="New event"]');
    await waitFor(async () => createdId, 15000);
    if (createdId) events.push(createdId);
    check("Create and invite: create_event answered with the new event's id", typeof createdId === "string" && createdId.length === 36, JSON.stringify(createdId));
    const landed = await waitFor(async () => (has(await headerLabel(A), name1) && /Invite aboard/i.test(await text(A))) || null, 15000);
    check("Create and invite lands in the event, Places open with Invite aboard ready", !!landed, `${await headerLabel(A)} · ${(await text(A)).slice(0, 160)}`);
    await shot(A, "ev-created");

    // ── Home's List card in the new (empty) event: "Everyone aboard can add to it." ──
    await home(A);
    const evLine = await waitFor(async () => (await deckStatus(A)) || null, 8000);
    check("Home's List card in an event: \"Everyone aboard can add to it.\"", evLine === "Everyone aboard can add to it.", evLine);

    // ── the header: name and dates ──
    check(`header: the event's name and dates ("${hdrDates(s1, e1)}"), no "aboard" (prompt 81d72ec)`, has(await headerLabel(A), name1) && (await headerDates(A)).startsWith(hdrDates(s1, e1)) && !/aboard/i.test(await headerDates(A)), `${await headerLabel(A)} | ${await headerDates(A)}`);

    // ── the invite: share text names the occasion and dates; the link carries until = ends_on + 2 ──
    await openPlaces(A);   // the Home check reloaded the page: Places (the event selected) holds Invite aboard
    await clickButton(A, /^Invite aboard/);   // the card's title; its sub-line follows in the same button
    const shared = await waitFor(() => A.evaluate(() => (window.__opShared || [])[0] || null), 10000);
    let code = null, until = null;
    try { const u = new URL(shared.url); code = u.searchParams.get("invite"); until = u.searchParams.get("until"); } catch (e) { /* none */ }
    check("invite: the share text names the occasion and its dates", !!shared && shared.text.includes(`${name1} · ${fmtDates(s1, e1)}`) && /^.+ invited you to plan |^You're invited to plan /.test(shared.text), shared && shared.text);
    check("invite: the share title is the occasion · dates", !!shared && shared.title === `${name1} · ${fmtDates(s1, e1)}`, shared && shared.title);
    check(`invite: the link carries until = ends_on + 2 (${plus(34)})`, until === plus(34) && !!code, JSON.stringify({ until, code: code ? "present" : null }));
    if (code) {
      const inv = (await rest("GET", `household_invites?select=expires_at&household_id=eq.${createdId}&code=eq.${encodeURIComponent(code)}`))[0];
      check("invite: the server's expiry is (ends_on + 3) 00:00 UTC (E18)", !!inv && new Date(inv.expires_at).toISOString() === `${plus(35)}T00:00:00.000Z`, inv && inv.expires_at);
    }

    // ── Edit event: the sheet's words, the dates (update_event_dates), the open invite follows the new end ──
    await openPlaces(A);
    await clickButton(A, new RegExp(`^${name1.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`), ".op-events-places");   // the active row: Edit
    const es = await waitFor(async () => { const v = await editSheet(A); return v.editEvent || v.editPlace ? v : null; }, 8000);
    check("Edit event: the title, \"Event\", the photo control, the aboard footnote", !!es && es.editEvent && !es.editPlace && es.eventName && !es.placeName && es.photo && es.footEvent && !es.footPlace, JSON.stringify(es));
    check(`Edit event: "Delete event" — "Deletes ${name1} for everyone aboard. This can't be undone."`, !!es && es.deleteEvent && !es.deletePlace && es.deletes === `Deletes ${name1} for everyone aboard. This can't be undone.`, JSON.stringify(es && { del: es.deleteEvent, deletes: es.deletes }));
    check("Edit event: Starts / Ends under the name, holding the event's dates", !!es && es.dates.length === 2 && es.dates[0] === s1 && es.dates[1] === e1, JSON.stringify(es && es.dates));
    const fitEd = await datesFitBoth(A, ".op-edit-event-dates");
    check("Edit event: Starts / Ends side by side inside the sheet, a gap, left-aligned, no sideways overflow, the calendar icon on the right inside each, clear of the text (today's text size and XXL)", fitEd.ok, JSON.stringify(fitEd.ok ? { gap: fitEd.base.gap, w: fitEd.base.inputs.map((x) => x.w) } : fitEd));
    const ends = await A.$$(".op-edit-event-dates input[type=date]");
    if (ends[1]) await ends[1].evaluate((el, v) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(el, v); el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true })); }, plus(33));
    await clickButton(A, /^Save$/);
    const closed = await waitFor(async () => { const v = await editSheet(A); return !v.editEvent || null; }, 10000);
    e1 = plus(33);
    const row1 = (await rest("GET", `households?select=starts_on,ends_on&id=eq.${createdId}`))[0];
    check(`Edit event: Save moves the end (update_event_dates): ${e1}`, !!closed && row1 && row1.starts_on === s1 && row1.ends_on === e1, JSON.stringify(row1));
    await home(A);
    check(`Edit event: the header reads the new dates ("${hdrDates(s1, e1)}")`, (await headerDates(A)).startsWith(hdrDates(s1, e1)), await headerDates(A));
    if (code) {
      const inv2 = (await rest("GET", `household_invites?select=expires_at&household_id=eq.${createdId}&code=eq.${encodeURIComponent(code)}`))[0];
      check(`Edit event: the open invite follows the new end ((ends_on + 3) 00:00 UTC = ${plus(36)})`, !!inv2 && new Date(inv2.expires_at).toISOString() === `${plus(36)}T00:00:00.000Z`, inv2 && inv2.expires_at);
    }

    // ── a second, sooner event (create_event, as the app calls it): Your events in date order, with dates ──
    const name2 = `${tag} Dinner`, s2 = plus(10), e2 = plus(10);
    const id2 = await rpc("create_event", { p_name: name2, p_starts_on: s2, p_ends_on: e2 });
    events.push(id2);
    await home(A);
    await openPlaces(A);
    const rows = await A.evaluate(() => [...document.querySelectorAll(".op-events-places button")].map((b) => b.innerText.replace(/\s+/g, " ").trim()));
    const i1 = rows.findIndex((r) => r.startsWith(name1)), i2 = rows.findIndex((r) => r.startsWith(name2));
    check("Your events: date order (the sooner first), each with its dates", i2 >= 0 && i1 > i2 && rows[i2].includes(fmtDates(s2, e2)) && rows[i1].includes(fmtDates(s1, e1)), JSON.stringify(rows));

    // ── the guest: a fresh account signs up through the event invite and lands in the event ──
    const ctx = await browser.createBrowserContext();
    const G = await ctx.newPage();
    await applyView(G);
    const fapi = fapiHost(), ttok = await testingToken();
    let tokened = 0;
    await G.setRequestInterception(true);
    G.on("request", (req) => {
      if (req.isInterceptResolutionHandled()) return;
      let u; try { u = new URL(req.url()); } catch (e) { req.continue(); return; }
      if (u.host === fapi) { tokened++; u.searchParams.set("__clerk_testing_token", ttok); req.continue({ url: u.toString() }); } else req.continue();
    });
    await G.goto(`${BASE}?invite=${encodeURIComponent(code || "")}&until=${until || ""}`, { waitUntil: "networkidle2" });
    await G.waitForFunction(() => window.Clerk && window.Clerk.loaded, { timeout: 30000 });
    const held = await G.evaluate(() => Object.keys(localStorage).some((k) => /invite/i.test(k)) && !/invite=/.test(location.href));
    check("guest: the invite link is held and cleared from the address bar", held);
    const domain = lib.env(`OP_USER_${process.env.OP_USER.toUpperCase()}_EMAIL`).split("@")[1];
    const email = `opev-${Date.now().toString(36)}+clerk_test@${domain}`;
    const password = `${crypto.randomBytes(12).toString("base64url")}Aa1!`;
    // bounded: a CAPTCHA that never resolves (headless) is a FAIL in 60 s, not a protocol timeout
    const freshSampling = sampleJoin(G, "fresh", name1, 75000);
    const signed = await Promise.race([new Promise((r) => setTimeout(() => r({ ok: false, err: "sign-up did not finish in 60 s (Clerk's bot check?)" }), 60000)), G.evaluate(async (email, password) => {
      try {
        // Clerk's bot protection mounts its CAPTCHA in #clerk-captcha (a custom sign-up flow must provide it)
        if (!document.getElementById("clerk-captcha")) { const d = document.createElement("div"); d.id = "clerk-captcha"; document.body.appendChild(d); }
        // what @clerk/testing does to the client it reads back: captcha_bypass on, so clerk-js skips the CAPTCHA and the
        // testing token (on every Frontend API call) lets the sign-up through
        window.Clerk.client.captchaBypass = true;
        let su = await window.Clerk.client.signUp.create({ emailAddress: email, password });
        if (su.status === "missing_requirements" && (su.missingFields || []).includes("first_name")) su = await su.update({ firstName: "Evie" });
        await su.prepareEmailAddressVerification({ strategy: "email_code" });
        su = await su.attemptEmailAddressVerification({ code: "424242" });
        if (su.status !== "complete") return { ok: false, status: su.status, missing: su.missingFields };
        await window.Clerk.setActive({ session: su.createdSessionId });
        return { ok: true };
      } catch (e) { return { ok: false, err: (e.errors && e.errors[0] && (e.errors[0].code + ": " + e.errors[0].message)) || e.message }; }
    }, email, password)]);
    check("guest: a fresh account signs up (Clerk, dev test code)", signed.ok, JSON.stringify({ ...signed, fapiCallsWithToken: tokened }));
    const freshSamples = await freshSampling;
    const freshLines = joinTimeline(freshSamples);
    log(`joining, fresh account (${freshSamples.length} samples, every 250 ms):`);
    for (const l of freshLines) log(`  ${l}`);
    const freshBad = joinBreaches(freshSamples, name1);
    check("joining (fresh): no other place's content and no first-run surface at any signed-in sample", freshBad.length === 0, freshBad.slice(0, 6).join(" | "));
    const freshBanner = freshSamples.map((x) => x.banner).filter(Boolean);
    check(`joining (fresh): the banner reads "${ABOARD_BANNER(name1)}" (no emoji)`, freshBanner.length > 0 && freshBanner.every((b) => b === ABOARD_BANNER(name1)), JSON.stringify([...new Set(freshBanner)]));
    const gIn = await waitFor(async () => has(await headerLabel(G), name1) || null, 30000, 500);
    check("guest: lands straight in the event (the header names it)", !!gIn, `${await headerLabel(G)} · ${(await text(G)).slice(0, 160)}`);
    await shot(G, "ev-guest-landed");
    const gr = restFor(G);
    const clerkG = await G.evaluate(() => window.Clerk.user && window.Clerk.user.id);
    const meG = clerkG ? (await gr.rest("GET", `users?select=id&clerk_id=eq.${encodeURIComponent(clerkG)}`))[0]?.id : null;
    guest = { ctx, page: G, rest: gr.rest, me: meG };
    const mine = meG ? await gr.rest("GET", `household_members?select=household_id,households(name,kind)&user_id=eq.${meG}&deleted_at=is.null`) : [];
    const gh = await gr.rpc("get_my_households", {});
    check("guest: ONE membership, the event; no place of its own (no \"My Household\")", mine.length === 1 && mine[0].household_id === createdId && gh.length === 1 && gh[0].kind === "event" && !gh.some((x) => /my household/i.test(x.name)),
      JSON.stringify({ mine: mine.map((m) => m.households && m.households.kind), gh: gh.map((x) => x.kind) }));

    // ── the guest reads zero rows of the creator's home; the creator's own counts are the control ──
    const homeItems = await rest("GET", `list_items?select=id&household_id=eq.${h.id}&deleted_at=is.null`);
    const ids = homeItems.map((r) => r.id).join(",");
    const reads = {
      list: `list_items?select=id&household_id=eq.${h.id}`,
      catalog: `catalog_items?select=id&household_id=eq.${h.id}`,
      meals: `meals?select=id&household_id=eq.${h.id}`,
      staples: `household_staples?select=id&household_id=eq.${h.id}`,
      contributors: `list_item_contributors?select=list_item_id&list_item_id=in.(${ids || "00000000-0000-0000-0000-000000000000"})`,
      household: `households?select=id&id=eq.${h.id}`,
    };
    const asA = {}, asG = {};
    for (const [k, q] of Object.entries(reads)) { asA[k] = (await rest("GET", q)).length; asG[k] = (await gr.rest("GET", q)).length; }
    const gList = await gr.rpc("get_list_items_for_household", { p_household_id: h.id }).then((r) => r.length).catch((e) => `refused (${e.message.split(" ").slice(2, 4).join(" ")})`);
    check("guest: zero rows of the creator's home (list, catalog, meals, staples, contributors, the household)", Object.values(asG).every((n) => n === 0) && Object.values(asA).every((n) => n > 0) && gList !== undefined && (gList === 0 || /refused/.test(String(gList))),
      JSON.stringify({ creator: asA, guest: asG, rpc: gList }));

    // ── an EXISTING user with a home redeems an event invite (a fresh code: an invite is single-use) ──
    await home(A);
    await openPlaces(A);
    const nShared = await A.evaluate(() => (window.__opShared || []).length);
    await clickButton(A, /^Invite aboard/);
    const shared2 = await waitFor(() => A.evaluate((n) => (window.__opShared || [])[n] || null, nShared), 10000);
    let code2 = null, until2 = null;
    try { const u = new URL(shared2.url); code2 = u.searchParams.get("invite"); until2 = u.searchParams.get("until"); } catch (e) { /* none */ }
    if (!code2) throw new Error("no second invite code");
    const ex = await existingUser(browser, h);
    existing = ex;
    const exBefore = (await ex.rest("GET", `household_members?select=household_id,households(name,kind)&user_id=eq.${ex.me}&deleted_at=is.null`))
      .map((m) => ({ id: m.household_id, name: m.households && m.households.name })).sort((a, b) => a.id.localeCompare(b.id));
    log(`existing user: ${ex.label} — in ${exBefore.length} place(s) before (${exBefore.map((x) => x.name).join(", ")})`);
    const exGo = ex.page.goto(`${BASE}?invite=${encodeURIComponent(code2)}&until=${until2 || ""}`, { waitUntil: "domcontentloaded" }).catch((e) => e);
    const exSamples = await sampleJoin(ex.page, "existing", name1, 45000);
    await exGo;
    const exLines = joinTimeline(exSamples);
    log(`joining, existing user (${exSamples.length} samples, every 250 ms):`);
    for (const l of exLines) log(`  ${l}`);
    const exBad = joinBreaches(exSamples, name1);
    check("joining (existing user): no other place's content and no first-run surface at any sample", exBad.length === 0, exBad.slice(0, 6).join(" | "));
    const exBanner = exSamples.map((x) => x.banner).filter(Boolean);
    check(`joining (existing user): the banner reads "${ABOARD_BANNER(name1)}" (no emoji)`, exBanner.length > 0 && exBanner.every((b) => b === ABOARD_BANNER(name1)), JSON.stringify([...new Set(exBanner)]));
    const exAfter = (await ex.rest("GET", `household_members?select=household_id,households(name,kind)&user_id=eq.${ex.me}&deleted_at=is.null`))
      .map((m) => ({ id: m.household_id, name: m.households && m.households.name })).sort((a, b) => a.id.localeCompare(b.id));
    const kept = exBefore.every((b) => exAfter.some((a) => a.id === b.id && a.name === b.name));
    const added = exAfter.filter((a) => !exBefore.some((b) => b.id === a.id));
    const exLast = exSamples[exSamples.length - 1] || {};
    check("joining (existing user): ends in the event; their own places untouched, the event the one place added",
      !!exLast.landed && kept && added.length === 1 && added[0].id === createdId, JSON.stringify({ last: exLast.header, before: exBefore.map((x) => x.name), after: exAfter.map((x) => x.name) }));

    // ── switching home ↔ event: the header's name, dates and "aboard" are ONE place's at every sample ──
    // (Dan 2026-12-06: a switch showed "EVIE'S PLACE Jan 5–8 · 1 aboard" — the old name with the event's dates.)
    {
      const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const evCount = (await rest("GET", `household_members?select=user_id&household_id=eq.${createdId}&deleted_at=is.null`)).length;
      await home(A);   // the members list as it is now (the existing user joined after this page loaded it)
      await waitFor(async () => (await headerDates(A)).startsWith(hdrDates(s1, e1)) || null, 15000);   // the header no longer counts aboard (81d72ec)
      const hdr = [];
      const sampleHeader = async (ms) => {
        const t0 = Date.now();
        while (Date.now() - t0 < ms) {
          const v = await A.evaluate(() => {
            const b = document.querySelector('button[aria-label="Manage place"]');
            const t = (el) => (el ? el.innerText.replace(/\s+/g, " ").trim() : "");
            return { label: t(b), dates: t(document.querySelector(".op-event-header-dates")) };
          });
          hdr.push(v);
          await sleep(80);
        }
      };
      const evDates = hdrDates(s1, e1);
      const kindOf = (v) => {
        const name = v.dates ? v.label.slice(0, v.label.length - v.dates.length).trim() : v.label;
        if (!v.label) return "none";
        if (has(name, h.name) && !has(name, name1) && !v.dates) return "home";
        if (has(name, name1) && !has(name, h.name) && v.dates.startsWith(evDates) && (!/aboard/.test(v.dates) || v.dates.endsWith(`· ${evCount} aboard`))) return "event";
        return "MIXED";
      };
      for (let i = 0; i < 2; i++) {
        await openPlaces(A); await clickButton(A, new RegExp(`^${esc(h.name)}`, "i")); await sampleHeader(2500);
        await openPlaces(A); await clickButton(A, new RegExp(`^${esc(name1)}`), ".op-events-places"); await sampleHeader(2500);
      }
      const kinds = hdr.map(kindOf);
      const mixed = hdr.filter((v, i) => kinds[i] === "MIXED").map((v) => `${v.label}${v.dates ? ` [${v.dates}]` : ""}`);
      const seq = kinds.filter((k, i) => k !== kinds[i - 1]);
      log(`header while switching (${hdr.length} samples, ~80 ms): ${seq.join(" → ")}`);
      check(`switching home ↔ event (2 round trips): the header's name, dates and "aboard" are one place's at every sample (event: ${evCount} aboard)`,
        mixed.length === 0 && seq.filter((k) => k === "home").length >= 2 && seq.filter((k) => k === "event").length >= 2, mixed.length ? [...new Set(mixed)].slice(0, 4).join(" | ") : seq.join(" → "));
    }

    // ── an ended event: read-only (E11) ──
    await rpc("adjust_list_item_quantity", { p_household_id: createdId, p_catalog_item_id: g[1].id, p_delta: 1 });
    await openPlaces(A);
    await clickButton(A, new RegExp(`^${name1.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`), ".op-events-places");
    await home(A, "#/shop");
    await waitFor(async () => has(await headerLabel(A), name1) || null, 10000);
    const before = await waitFor(async () => { const v = await visibleControls(A); return Object.keys(v).length ? v : null; }, 10000);
    check("live event: the add / check / quantity controls show (the control for the ended check)", !!before && Object.keys(before).length > 0, JSON.stringify(before));
    await sleep(9000);   // one RUM export interval inside the event
    const sEvent = spans.filter((x) => x.attrs["household.kind"] === "event").length;
    await rpc("update_event_dates", { p_household_id: createdId, p_starts_on: plus(-10), p_ends_on: plus(-6) });
    await home(A, "#/shop");
    const endedAttr = await A.evaluate(() => document.querySelector(".app-root")?.getAttribute("data-op-event-ended"));
    const after = await visibleControls(A);
    check(`ended: the header reads "Ended ${fmtDay(plus(-6))}"`, (await headerDates(A)).startsWith(`Ended ${fmtDay(plus(-6))}`), await headerDates(A));
    check("ended: none of the add / check / quantity / plan controls (List)", endedAttr === "1" && Object.keys(after).length === 0, JSON.stringify({ endedAttr, after }));
    await home(A, "#/plan");
    const afterPlan = await visibleControls(A);
    check("ended: none of the controls on Plan either", Object.keys(afterPlan).length === 0, JSON.stringify(afterPlan));
    // ── Home in the ended event (Dan 2026-12-23: calm Home still offered "Add items →" and "+ Add a meal"): no add action
    //    in either Home; calm keeps "Open list →" while the list has items. Then the list emptied: calm's "+ Add items"
    //    (Let's build our list.) hides too. Today's Home hides its card rows whole (.deck-actions), Open list included. ──
    const homeAdds = (p) => p.evaluate(() => {
      const vis = (e) => !!(e.offsetParent || e.getClientRects().length);
      const btns = [...document.querySelectorAll(".home button, .home [role=button]")].filter(vis).map((b) => (b.innerText || "").replace(/\s+/g, " ").trim());
      const calm = !!document.querySelector(".home.calm");
      return { calm, state: document.querySelector(".home.calm .calm-list")?.getAttribute("data-state") || null, ready: !!document.querySelector(".home .calm-list, .home .home-list-card, .home .deck"),
        adds: btns.filter((t) => /\badd\b/i.test(t)), open: btns.filter((t) => /^Open list/.test(t)) };
    });
    await home(A);
    const hLive = await waitFor(async () => { const v = await homeAdds(A); return v.ready && (!v.calm || (v.state && v.state !== "unknown")) ? v : null; }, 12000);
    check(`ended, Home with items: no add action${hLive?.calm ? "; calm keeps \"Open list →\"" : ""}`, !!hLive && hLive.adds.length === 0 && (!hLive.calm || (hLive.state === "live" && hLive.open.length === 1)), JSON.stringify(hLive));
    const evRows = await rpc("get_list_items_for_households", { p_household_ids: [createdId] }).catch(() => []);
    for (const r of evRows || []) await rpc("remove_list_item", { p_household_id: createdId, p_catalog_item_id: r.catalog_item_id }).catch((e) => log(`NOTE  remove ${r.name}: ${e.message}`));
    await home(A);
    const hEmpty = await waitFor(async () => { const v = await homeAdds(A); return v.ready && (!v.calm || v.state === "build" || v.state === "shopped") ? v : null; }, 12000);
    check(`ended, Home with the list emptied: no add action${hEmpty?.calm ? ` (calm: ${hEmpty.state}, its + Add items hidden)` : ""}`, !!hEmpty && hEmpty.adds.length === 0, JSON.stringify(hEmpty));
    await shot(A, "ev-ended");

    // ── Ended (n) folds and unfolds; back at home ──
    await openPlaces(A);
    await clickButton(A, new RegExp(`^${h.name}`, "i"));
    await home(A);
    await openPlaces(A);
    const rowsNow = () => A.evaluate(() => [...document.querySelectorAll(".op-events-places button")].map((b) => b.innerText.replace(/\s+/g, " ").trim()));
    let r0 = await rowsNow();
    const folded = r0.some((r) => /^Ended \(1\) ›$/.test(r)) && !r0.some((r) => r.startsWith(name1));
    await clickButton(A, /^Ended \(1\)/, ".op-events-places");
    const r1 = await rowsNow();
    const open = r1.some((r) => r.startsWith(name1) && r.includes(`Ended ${fmtDay(plus(-6))}`));
    await clickButton(A, /^Ended \(1\)/, ".op-events-places");
    const r2 = await rowsNow();
    check("Ended (1) › folds the ended event away, and unfolds it (\"Ended <day>\")", folded && open && !r2.some((x) => x.startsWith(name1)), JSON.stringify({ r0, r1, r2 }));
    check("Your events still lists the live one", r0.some((r) => r.startsWith(name2)), JSON.stringify(r0));
    check(`header back at ${h.name}: no event dates`, (await headerLabel(A)).toLowerCase() === h.name.toLowerCase() && (await headerDates(A)) === "", await headerLabel(A));
    // ── a home's Edit sheet is today's: Edit place, Place, no dates, the place footnote ──
    await openPlaces(A);
    await clickButton(A, new RegExp(`^(Edit )?${h.name}`, "i"));   // the active place row opens Edit
    const ps = await waitFor(async () => { const v = await editSheet(A); return v.editEvent || v.editPlace ? v : null; }, 8000);
    check("a home's Edit sheet is unchanged: Edit place, Place, no dates, the place footnote", !!ps && ps.editPlace && !ps.editEvent && ps.placeName && !ps.eventName && ps.dates.length === 0 && ps.footPlace && !ps.footEvent, JSON.stringify(ps));
    await clickButton(A, /^Cancel$/);

    // ── spans: household.kind ──
    await sleep(9000);   // one RUM export interval at home
    const sHome = spans.filter((x) => x.attrs["household.kind"] === "home" && x.at > 0).length;
    check("spans: household.kind = event inside the event, home at home", sEvent > 0 && sHome > 0, JSON.stringify({ event: sEvent, home: sHome, spans: spans.length }));

    // ── Delete event through the sheet: the toast says "Event deleted", never "Place deleted" (prompt 6c07180; Dan's
    //    iPhone: deleting the event Test2 said "Place deleted") ──
    const rx2 = new RegExp(`^${name2.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`);
    await openPlaces(A);
    await clickButton(A, rx2, ".op-events-places");   // switch to it
    await home(A);
    await waitFor(async () => has(await headerLabel(A), name2) || null, 10000);
    await openPlaces(A);
    await clickButton(A, rx2, ".op-events-places");   // the active row: Edit
    await waitFor(async () => (await editSheet(A)).editEvent || null, 8000);
    const asked = (await clickButton(A, /^Delete event$/)) && (await sleep(400), await clickButton(A, /^Yes, delete event$/));
    const said = await waitFor(() => A.evaluate(() => { const d = document.querySelector(".op-toast"); const t = d ? d.textContent.replace(/\s+/g, " ").trim() : ""; return /deleted/i.test(t) ? t : null; }), 8000);
    const goneRow = (await rest("GET", `households?select=id&id=eq.${id2}`)).length;
    check(`Delete event: the toast says "Event deleted" (not "Place deleted"), the event is gone`, asked && !!said && /Event deleted/.test(said) && !/Place deleted/.test(said) && goneRow === 0, JSON.stringify({ asked, toast: said, rows: goneRow }));
  } catch (e) {
    check(`the walk ran to its end`, false, e.message.split("\n")[0]);
  } finally {
    // ── clean-up: the guest's membership, both events, the fresh Clerk user; read back ──
    try {
      if (guest && guest.me && events[0]) await rpc("remove_member", { p_household_id: events[0], p_user_id: guest.me });
      let exLeft = null;
      if (existing && events[0]) {
        await rpc("remove_member", { p_household_id: events[0], p_user_id: existing.me }).catch((e) => log(`NOTE  remove_member (existing): ${e.message.split("\n")[0]}`));
        exLeft = (await rest("GET", `household_members?select=household_id&user_id=eq.${existing.me}&household_id=eq.${events[0]}&deleted_at=is.null`)).length;
      }
      for (const id of events) await rpc("delete_household", { p_household_id: id }).catch((e) => log(`NOTE  delete_household: ${e.message.split("\n")[0]}`));
      let clerkGone = "no guest";
      if (guest) {
        clerkGone = await guest.page.evaluate(async () => { try { await window.Clerk.user.delete(); return "deleted"; } catch (e) { return "kept (" + ((e.errors && e.errors[0] && e.errors[0].code) || e.message).slice(0, 60) + ")"; } });
      }
      const placesA = await rpc("get_my_households", {});
      const gMembers = guest && guest.me ? (await rest("GET", `household_members?select=household_id&user_id=eq.${guest.me}&deleted_at=is.null`)).length : 0;
      check("clean-up: the events deleted, the guest's membership removed; the creator's places are its home alone",
        placesA.length === 1 && placesA[0].household_id === h.id && gMembers === 0, JSON.stringify({ places: placesA.map((x) => x.name), guestMemberships: gMembers }));
      if (existing) check("clean-up: the existing user is out of the event", exLeft === 0, JSON.stringify({ exLeft }));
      log(`clean-up: ${events.length} event(s) deleted · the fresh Clerk user ${clerkGone}`);
      if (existing) await existing.close().catch(() => {});
      if (guest) await guest.ctx.close().catch(() => {});
    } catch (e) {
      check("clean-up", false, e.message.split("\n")[0]);
    }
    await A.goto("about:blank").catch(() => {});
    browser.disconnect();
    log(`${pass}/${total} ${pass === total ? "PASS" : "FAIL"}`);
    process.exitCode = pass === total ? 0 : 1;
  }
})().catch((e) => { log(`FAIL events-walk: ${e.message.split("\n")[0]}`); log(`${pass}/${total + 1} FAIL`); process.exit(1); });
