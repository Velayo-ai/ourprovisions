// household-events-walk.js — Events slice 2 (SPEC_events rev 6: E5, E14, E16, E17, E19, E20; prompt 46f03fb): household
// events, the parts a harness can drive, on a build with REACT_APP_FEATURE_EVENTS=on (it refuses any other build) and a
// database with 094. A new walk, not an extension of events-walk: it needs the worker's pair (a second member of the
// pool house: harness-a2 on worker 1, walkmap needsPair), and events-walk runs on every worker.
//   A = the worker's pool user (OP_HOUSE / OP_USER) in the harness Chrome; A2 = the pair, in its own harness Chrome
//   (OP_PAIR_PORT); the guest = a FRESH account made for the run (an isolated context, Clerk dev sign-up, code 424242;
//   address and password generated, never printed).
//   Create: A's New event, "<house> household + anyone I invite" (chosen by default, the house picked); the button reads
//     "Create event" with "<house> is aboard. Guests join free." ("Create and invite" · "Friends join free." for the
//     other choice, live) → create_event with p_host_household_id, landing in the event with Places NOT opened; A2 sees
//     the event in Places with no invite (the app's own households read).
//   Places: the house marked Hosting while the event is selected; members "From <house> · aboard automatically" (A, A2;
//     no remove) and "Guests"; Invite aboard reads "Add a guest to <event> only"; the header "at <house>", "2 aboard".
//   Guest: through the event's invite; sees the event, host members as first name + place only, no host email in the DOM
//     or in any response the page received; 0 rows of the house by query.
//   Combined view (A's list at the house): All · Home · <event>, All by default (E24, 2026-12-07); Home = the house's
//     rows, All = both (event rows tagged), <event> = the event's; a tapped pill holds across a Plan ↔ List tab switch,
//     and a place switch away and back starts on All again; a check-off in All lands on the row's own household_id; the trip is one
//     session (the house's) on both rows' events; Wrap up from All closes the house's cycle and the event's when both
//     were checked (an All trip checking only the house's item leaves the event's list as it was); (its bought
//     rows archived).
//   Staples: the landscape Staples follow the Places selection (the house's at the house in All, the event's in the event).
//   E19: a standalone event; Hosted by → the house (the confirmation's words; A2 aboard via the host), → No one (the
//     words; A2 gone on the next poll); a host member who was invited as a guest stays through attach + detach.
//   A host member removed from the house loses the event on the next poll (resting on a place it keeps; then rejoins the
//   house by invite).
//   Clean-up, always: the guest and A2 out of the events, A2 back in the house, every event deleted, the fresh Clerk user
//   deleted where Clerk allows; read back.
//   (tier.js --build events runs it: a local events build on :3000, worker 1, under the house lock.)
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const lib = require("../lib");
const houses = require("../houses");
const { restFor } = require("../local/rest");
const { log, sleep, connect, firstPage, applyView, shot } = lib;
const { spawnSync } = require("child_process");
const puppeteer = require("puppeteer-core");

const BASE = lib.DEV_URL;
const iso = (dt) => `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
const plus = (n) => { const t = new Date(); t.setHours(12, 0, 0, 0); t.setDate(t.getDate() + n); return iso(t); };

let pass = 0, total = 0;
const check = (name, ok, detail = "") => {
  total++; if (ok) pass++;
  log(`${ok ? "PASS" : "FAIL"} ${name}${!ok && detail ? "  " + String(detail).slice(0, 400) : ""}`);
  return ok;
};
const waitFor = async (fn, ms = 15000, step = 300) => { const t0 = Date.now(); let v; while (Date.now() - t0 < ms) { v = await fn().catch(() => null); if (v) return v; await sleep(step); } return v; };
const text = (p) => p.evaluate(() => document.body.innerText.replace(/\s+/g, " "));
const has = (a, b) => String(a).toLowerCase().includes(String(b).toLowerCase());
const clickButton = (p, re, within = "body") => p.evaluate((src, within) => {
  const re = new RegExp(src);
  const root = document.querySelector(within) || document.body;
  const b = [...root.querySelectorAll("button, [role=radio]")].find((x) => x.offsetParent && re.test(x.innerText.replace(/\s+/g, " ").trim()));
  if (b) b.click();
  return !!b;
}, re.source, within);
const headerLabel = (p) => p.evaluate(() => (document.querySelector('button[aria-label="Manage place"]')?.innerText || "").replace(/\s+/g, " ").trim());
const headerDates = (p) => p.evaluate(() => (document.querySelector(".op-event-header-dates")?.innerText || "").replace(/\s+/g, " ").trim());
// Create event's button and the line under it (Dan 2026-12-07: they follow "Who's it for?")
const createFoot = (p) => p.evaluate(() => {
  const d = document.querySelector('[role="dialog"][aria-label="New event"]');
  if (!d) return null;
  const btn = [...d.querySelectorAll("button")].filter((b) => !b.getAttribute("role") && b.offsetParent).pop();
  const foot = d.querySelector(".op-create-foot");
  return { button: btn ? btn.innerText.trim() : "", line: foot ? foot.innerText.trim() : "" };
});
const openPlaces = async (p) => {
  await p.waitForSelector('button[aria-label="Manage place"]', { visible: true, timeout: 30000 });
  await p.evaluate(() => document.querySelector('button[aria-label="Manage place"]').click());
  return waitFor(() => p.evaluate(() => /YOUR PLACES/i.test(document.body.innerText)), 8000);
};
const closePlaces = (p) => p.keyboard.press("Escape").catch(() => {});
const go = async (p, hash = "#/home") => {
  await p.goto(`${BASE}?hev=${Date.now()}${hash}`, { waitUntil: "networkidle2" });
  await p.waitForFunction(() => window.Clerk && window.Clerk.user, { timeout: 30000 });
  await p.waitForSelector('button[aria-label="Manage place"]', { visible: true, timeout: 30000 });
  await sleep(1500);
};
// the Places sheet, read: the hosting row, the member groups, the invite card's sub-line
const placesState = (p) => p.evaluate(() => {
  const t = (el) => (el ? el.innerText.replace(/\s+/g, " ").trim() : "");
  const hosting = document.querySelector(".op-place-hosting");
  const from = document.querySelector(".op-members-from-host"), guests = document.querySelector(".op-members-guests");
  // the member rows between the two group labels, and after Guests
  const rowsAfter = (label, stop) => {
    const out = []; if (!label) return out;
    for (let e = label.nextElementSibling; e && e !== stop; e = e.nextElementSibling) {
      const name = t(e.querySelector("span")); if (name) out.push({ name: name, remove: !!e.querySelector('button[title="Remove member"]') });
    }
    return out;
  };
  const invite = [...document.querySelectorAll("button")].find((b) => /^Invite aboard/.test(t(b)));
  return {
    hosting: hosting ? t(hosting) : null,
    hostingStyle: hosting ? { border: getComputedStyle(hosting).borderTopColor, bg: getComputedStyle(hosting).backgroundColor } : null,
    from: t(from), guests: t(guests), fromRows: rowsAfter(from, guests), guestRows: rowsAfter(guests, null),
    invite: invite ? t(invite) : null,
  };
});
// the List: the filter pills and the aisle rows (name, event tag)
const listState = (p) => p.evaluate(() => {
  const t = (el) => (el ? el.innerText.replace(/\s+/g, " ").trim() : "");
  const pills = [...document.querySelectorAll(".op-list-filter button")].map((b) => ({ text: t(b), on: b.getAttribute("aria-pressed") === "true" }));
  const rows = [...document.querySelectorAll(".list-item")].filter((r) => !r.closest(".tray-body") && r.offsetParent)
    .map((r) => { const n = r.querySelector(".li-name"); const tag = n && n.querySelector(".op-event-tag"); return { name: n ? (n.childNodes[0]?.textContent || "").trim() : "", tag: tag ? tag.textContent.trim() : null }; });
  return { pills, rows, allDone: !!document.querySelector(".all-done") };
});
const pick = (p, label) => p.evaluate((label) => {
  const b = [...document.querySelectorAll(".op-list-filter button")].find((x) => x.innerText.trim() === label);
  if (b) b.click(); return !!b;
}, label);
const tapRow = (p, name, tag) => p.evaluate((name, tag) => {
  const row = [...document.querySelectorAll(".list-item")].find((r) => !r.closest(".tray-body") && r.offsetParent
    && (r.querySelector(".li-name")?.childNodes[0]?.textContent || "").trim() === name
    && ((r.querySelector(".op-event-tag")?.textContent.trim() || null) === (tag || null)));
  const b = row && row.querySelector("button.shop-check");
  if (b) { b.scrollIntoView({ block: "center" }); b.click(); }
  return !!b;
}, name, tag);
// E23 / E25: the List's rows in full — the name, every event flag, the ×n, the line(s) under the name (E25 revised,
// prompt 81d72ec: "Added by …" from the house's part, or none on a lone event row), the row's whole text
const rowsFull = (p) => p.evaluate(() => {
  const t = (el) => (el ? el.innerText.replace(/\s+/g, " ").trim() : "");
  return [...document.querySelectorAll(".list-item")].filter((r) => !r.closest(".tray-body") && r.offsetParent).map((r) => {
    const n = r.querySelector(".li-name");
    const q = [...r.querySelectorAll(".li-qty")].map(t).find((x) => /^×\d+$/.test(x));
    return { name: n ? (n.childNodes[0]?.textContent || "").trim() : "", tags: [...r.querySelectorAll(".op-event-tag")].map((x) => x.textContent.trim()),
      qty: q || "×1", line: (n && n.parentElement !== r ? [...n.parentElement.children].filter((c) => c !== n).map(t).filter(Boolean).join(" | ") : "") || null, text: t(r), details: r.querySelector("[data-row-details]")?.getAttribute("data-row-details") || null };
  });
});
const trayTap = (p, name) => p.evaluate((name) => new Promise((res) => {
  const head = document.querySelector(".tray-head");
  if (head && head.getAttribute("aria-expanded") !== "true") head.click();
  setTimeout(() => {
    const row = [...document.querySelectorAll(".tray-body .list-item")].find((r) => (r.querySelector(".li-name")?.childNodes[0]?.textContent || "").trim() === name);
    const b = row && row.querySelector("button.shop-check");
    if (b) b.click();
    res(!!b);
  }, 500);
}), name);
const openDetails = (p, name) => p.evaluate((name) => {
  const row = [...document.querySelectorAll(".list-item")].find((r) => !r.closest(".tray-body") && r.offsetParent && (r.querySelector(".li-name")?.childNodes[0]?.textContent || "").trim() === name);
  const tap = row && row.querySelector("[data-row-details]");
  if (tap) { tap.scrollIntoView({ block: "center" }); tap.click(); }
  return !!tap;
}, name);
// The remove gesture on a List row: a drag left past SwipeToRemove's threshold (a mouse drag, desktop's swipe; the
// phone view takes the same events). §2b of prompt 81d72ec: on a merged / event row it opens the details WITH Remove.
const swipeRow = async (p, name) => {
  const at = await p.evaluate((name) => {
    const row = [...document.querySelectorAll(".list-item")].find((r) => !r.closest(".tray-body") && r.offsetParent && (r.querySelector(".li-name")?.childNodes[0]?.textContent || "").trim() === name);
    if (!row) return null;
    row.scrollIntoView({ block: "center" });
    return true;
  }, name);
  if (!at) return false;
  await sleep(400);
  const box = await p.evaluate((name) => {
    const row = [...document.querySelectorAll(".list-item")].find((r) => !r.closest(".tray-body") && r.offsetParent && (r.querySelector(".li-name")?.childNodes[0]?.textContent || "").trim() === name);
    const r = row && row.getBoundingClientRect();
    return r ? { x: r.left + r.width * 0.7, y: r.top + r.height / 2 } : null;
  }, name);
  if (!box) return false;
  await p.mouse.move(box.x, box.y); await p.mouse.down();
  await p.mouse.move(box.x - 160, box.y, { steps: 12 }); await p.mouse.up();
  return true;
};
const detailsState = (p) => p.evaluate(() => {
  const d = document.querySelector('[role="dialog"][aria-label="Item details"]');
  if (!d) return null;
  const t = (el) => (el ? el.innerText.replace(/\s+/g, " ").trim() : "");
  const pk = (x) => x.querySelector("[data-op-qty-picker]");
  const rm = d.querySelector(".op-details-remove");
  const rmCs = rm && getComputedStyle(rm);
  return { title: t(d.querySelector("h2")), remove: !!rm,
    // The app's standard remove style (.modal-remove: red text, light-red outline, no fill), full width
    removeStyle: rm ? { std: rm.classList.contains("modal-remove"), bg: rmCs.backgroundColor, color: rmCs.color, border: rmCs.borderTopColor,
      full: Math.round(rm.getBoundingClientRect().width) >= Math.round(rm.parentElement.clientWidth - parseFloat(getComputedStyle(rm.parentElement).paddingLeft) - parseFloat(getComputedStyle(rm.parentElement).paddingRight)) - 1 } : null,
    parts: [...d.querySelectorAll(".op-split")].map((x) => ({ list: t(x.querySelector(".op-split-list")), by: t(x.querySelector(".op-split-by")),
      kind: x.getAttribute("data-list"), zero: x.getAttribute("data-zero") === "1", picker: !!pk(x),
      qty: pk(x) ? Number(t(pk(x).querySelector(".pick-qty"))) : null,
      shape: pk(x) ? [pk(x).className, ...[...pk(x).children].map((c) => `${c.tagName}.${c.className}${c.getAttribute("aria-label") ? "[" + c.getAttribute("aria-label") + "]" : ""}`)].join(" ") : null })) };
});
// A line's picker: "One more" / "One fewer" (the + Add picker's own labels).
const stepDetails = (p, kind, label) => p.evaluate((kind, label) => {
  const b = document.querySelector(`[role="dialog"][aria-label="Item details"] .op-split[data-list="${kind}"] [data-op-qty-picker] button[aria-label="${label}"]`);
  if (b && !b.disabled) b.click();
  return !!b && !b.disabled;
}, kind, label);
const closeDetails = (p) => p.evaluate(() => { document.querySelector('[role="dialog"][aria-label="Item details"] button[aria-label="Close"]')?.click(); });
const scrimCloseDetails = (p) => p.evaluate(() => { const d = document.querySelector('[role="dialog"][aria-label="Item details"]'); const scrim = d && d.parentElement; if (scrim) scrim.click(); return !!scrim; });
const removeInDetails = (p) => p.evaluate(() => { const b = document.querySelector('[role="dialog"][aria-label="Item details"] .op-details-remove'); if (b) b.click(); return !!b; });
// The toast's Undo (showToast's action button), within its window.
const toastUndo = (p) => p.evaluate(() => { const b = [...document.querySelectorAll("button")].find((x) => x.offsetParent && x.textContent.trim() === "Undo" && !x.closest(".check-undo")); if (b) b.click(); return !!b; });
const toastText = (p) => p.evaluate(() => { const b = [...document.querySelectorAll("button")].find((x) => x.offsetParent && x.textContent.trim() === "Undo" && !x.closest(".check-undo")); return b ? b.parentElement.innerText.replace(/\s+/g, " ").replace(/\s*undo$/i, "").trim() : ""; });
const staplesShown = (p) => p.evaluate(() => [...document.querySelectorAll(".ls-root .ls-name")].map((e) => e.textContent.trim()));
// Edit event: Hosted by
const hostedBy = (p) => p.evaluate(() => {
  const sel = document.querySelector(".op-hosted-by select");
  return sel ? { value: sel.value, shown: sel.options[sel.selectedIndex]?.text, options: [...sel.options].map((o) => o.text) } : null;
});
const setHostedBy = (p, value) => p.evaluate((value) => {
  const sel = document.querySelector(".op-hosted-by select");
  if (!sel) return false;
  Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set.call(sel, value);
  sel.dispatchEvent(new Event("change", { bubbles: true }));
  return true;
}, value);
const confirmLine = (p) => p.evaluate(() => (document.querySelector(".op-host-confirm span")?.innerText || "").trim());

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
// the pair (harness-a2) in its own harness Chrome
async function pairPage(h) {
  if (!process.env.OP_PAIR_PORT || !process.env.OP_PAIR_USER) throw new Error("household-events-walk needs the worker's pair (OP_PAIR_PORT / OP_PAIR_USER): run it on worker 1");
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
  return { page: pg, rest: r.rest, rpc: r.rpc, me,
    close: async () => { await pg.goto("about:blank").catch(() => {}); pb.disconnect(); spawnSync("node", ["chrome.js", "stop"], { cwd: dir, env, timeout: 60000 }); } };
}
// an invite row, as the app mints one (household_invites; a code of 6)
const mintInvite = async (rest, householdId, me) => {
  const code = crypto.randomBytes(4).toString("hex").slice(0, 6).toUpperCase();
  await rest("POST", "household_invites", { household_id: householdId, created_by: me, code, expires_at: new Date(Date.now() + 86400000).toISOString() });
  return code;
};
// A2's Places, read from its own app (no reload: the app's households poll must bring the change)
const a2Places = async (p) => {
  await p.bringToFront().catch(() => {});   // a hidden page's timers are throttled (the 30 s households poll with them)
  await openPlaces(p);
  const t = await text(p);
  await closePlaces(p);
  return t;
};

(async () => {
  const h = houses.current();
  if (!h || !h.id || !process.env.OP_USER) throw new Error(`OP_HOUSE / OP_USER must name a pool house and its user (got ${process.env.OP_HOUSE} / ${process.env.OP_USER})`);
  const tag = `HEV ${Date.now().toString(36)}`;
  const browser = await connect();
  const A = await firstPage(browser);
  await applyView(A);
  await A.evaluateOnNewDocument(() => {
    window.__opShared = [];
    Object.defineProperty(navigator, "share", { configurable: true, value: (d) => { window.__opShared.push(d); return Promise.resolve(); } });
  });
  const answers = {};   // rpc name → last JSON answer (A's page)
  A.on("response", async (r) => {
    const m = /\/rest\/v1\/rpc\/(create_event|set_event_host)/.exec(r.url());
    if (m && r.request().method() === "POST") { try { answers[m[1]] = { ok: r.ok(), body: await r.text(), args: JSON.parse(r.request().postData() || "{}") }; } catch (e) { /* ignore */ } }
  });

  await go(A);
  const marker = await A.evaluate(() => document.querySelector(".app-root")?.getAttribute("data-op-events"));
  if (marker !== "op-events:on") throw new Error(`not an events build (data-op-events = ${marker}) — household-events-walk is flag-on only`);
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
  if (leftovers.length) await go(A);   // the Places list as it is now

  const events = [];
  let A2 = null, guest = null, a2RemovedFromHouse = false;
  try {
    A2 = await pairPage(h);
    // diagnostics: the pair app's refusals and its households reads (a 401 / 403 holds every poll)
    const a2Net = [];
    A2.page.on("response", (r) => { const u = r.url(); if (/rum-ingest|observability/.test(u)) return; if (r.status() === 401 || r.status() === 403 || /get_my_households/.test(u)) a2Net.push(`${new Date().toISOString().slice(11, 19)} ${r.status()} ${u.replace(/^.*\/rest\/v1\//, "").slice(0, 70)}`); });
    A2.net = a2Net;
    const hostProfiles = await rpc("get_household_member_profiles", { p_household_id: h.id });
    const hostEmails = hostProfiles.map((x) => x.email).filter(Boolean);
    const firstOf = (uid) => ((hostProfiles.find((x) => x.user_id === uid)?.full_name || "").trim().split(/\s+/)[0]) || null;
    check("setup: the house has A and the pair A2, both with emails (the E17 control)", hostProfiles.length === 2 && hostEmails.length === 2 && hostProfiles.some((x) => x.user_id === A2.me), JSON.stringify(hostProfiles.map((x) => !!x.email)));

    // ── Create: a household event hosted by the house ──
    const name1 = `${tag} Feast`, s1 = plus(3), e1 = plus(4);
    check("Places opens", await openPlaces(A));
    await clickButton(A, /^\+ New event$/);
    const NEW = '[role="dialog"][aria-label="New event"]';
    await A.waitForSelector(NEW, { visible: true, timeout: 8000 });
    const opts = await A.evaluate((NEW) => [...document.querySelectorAll(`${NEW} [role="radio"]`)].map((b) => ({ text: b.innerText.replace(/\s+/g, " ").trim(), checked: b.getAttribute("aria-checked") })), NEW);
    check(`Create (E20): "The ${h.name} household + anyone I invite" chosen by default, "Just the people I invite" beside it`,
      opts.length === 2 && opts[0].checked === "true" && has(opts[0].text, h.name) && /household \+ anyone I invite/.test(opts[0].text) && /aboard automatically/.test(opts[0].text) && /^Just the people I invite/.test(opts[1].text) && opts[1].checked === "false", JSON.stringify(opts));
    await A.type(`${NEW} input:not([type])`, name1, { delay: 10 });
    await A.evaluate((NEW, a, b) => {
      const ins = document.querySelectorAll(`${NEW} input[type="date"]`);
      const set = (el, v) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(el, v); el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true })); };
      set(ins[0], a); set(ins[1], b);
    }, NEW, s1, e1);
    await sleep(200);
    // the button and its line follow the choice, live: household → "Create event"; invite-only → "Create and invite"; back
    const fHh = await createFoot(A);
    await clickButton(A, /^Just the people I invite/, NEW); await sleep(100);
    const fInv = await createFoot(A);
    await A.evaluate((NEW) => document.querySelector(`${NEW} .op-who-hosted`)?.click(), NEW); await sleep(100);
    const fBack = await createFoot(A);
    check(`Create: the household option reads "Create event" · "${h.name} is aboard. Guests join free."; "Just the people I invite" reads "Create and invite" · "Friends join free."; back again, live`,
      !!fHh && fHh.button === "Create event" && fHh.line === `${h.name} is aboard. Guests join free.` && !!fInv && fInv.button === "Create and invite" && fInv.line === "Friends join free."
      && !!fBack && fBack.button === "Create event" && fBack.line === fHh.line, JSON.stringify({ fHh, fInv, fBack }));
    await clickButton(A, /^Create event$/, NEW);
    const cr = await waitFor(async () => answers.create_event, 15000);
    const id1 = cr && cr.ok ? JSON.parse(cr.body) : null;
    if (id1) events.push(id1);
    check("Create: create_event carried p_host_household_id = the house and answered an id", !!id1 && cr.args.p_host_household_id === h.id, JSON.stringify(cr && { ok: cr.ok, host: cr.args.p_host_household_id }));
    const evRow = id1 ? (await rest("GET", `households?select=kind,host_household_id&id=eq.${id1}`))[0] : null;
    const evMembers = id1 ? await rest("GET", `household_members?select=user_id&household_id=eq.${id1}&deleted_at=is.null`) : [];
    check("Create: the event is hosted by the house, with no member rows of its own (aboard through the host)", !!evRow && evRow.kind === "event" && evRow.host_household_id === h.id && evMembers.length === 0, JSON.stringify({ evRow, evMembers: evMembers.length }));
    await waitFor(async () => has(await headerLabel(A), name1) || null, 15000);
    await sleep(1200);
    // what "Create and invite" opens: Places with Invite aboard (other sheets stay mounted closed, so they aren't counted)
    const landHh = await A.evaluate(() => ({ places: /YOUR PLACES/i.test(document.body.innerText),
      invite: [...document.querySelectorAll("button, div")].some((e) => e.offsetParent && /^Invite aboard/i.test((e.innerText || "").trim()) && e.getBoundingClientRect().top < innerHeight) }));
    check("Create event (household): lands in the event, Places / Invite aboard not opened (the house is aboard already)", has(await headerLabel(A), name1) && !landHh.places && !landHh.invite, JSON.stringify(landHh));

    // ── A2 sees it with no invite ──
    const a2gh = await A2.rpc("get_my_households", {});
    const a2Row = a2gh.find((x) => x.household_id === id1);
    check("A2: get_my_households lists the event, role via_host, with no invite", !!a2Row && a2Row.role === "via_host", JSON.stringify(a2gh.map((x) => [x.name, x.role])));
    await go(A2.page);
    const a2t = await a2Places(A2.page);
    check("A2: the event shows in Places (Your events) with no invite", has(a2t, name1), a2t.slice(0, 200));

    // ── Places on A: Hosting, members grouped, the invite's words; the header ──
    check("Places opens on the event (Invite aboard stays there as usual)", await openPlaces(A));
    const ps = await waitFor(async () => { const s = await placesState(A); return s.from ? s : null; }, 10000);
    check(`Places (E14): ${h.name} marked Hosting (gold outline) while the event is selected`, !!ps && has(ps.hosting || "", h.name) && /hosting/i.test(ps.hosting || "") && /200, 151, 58|c8973a/i.test(ps.hostingStyle?.border || ""), JSON.stringify(ps && { hosting: ps.hosting, style: ps.hostingStyle }));
    check(`Places: "From ${h.name} · aboard automatically" lists A and A2 with no remove; "Guests" none yet`,
      !!ps && ps.from === `From ${h.name} · aboard automatically` && ps.fromRows.length === 2 && ps.fromRows.every((r) => !r.remove) && ps.guests === "Guests" && ps.guestRows.length === 0, JSON.stringify(ps));
    check(`Places: Invite aboard reads "Add a guest to ${name1} only"`, !!ps && (ps.invite || "").endsWith(`Add a guest to ${name1} only`), ps && ps.invite);
    const membersHead = await A.evaluate(() => (document.querySelector(".op-members-head")?.innerText || "").replace(/\s+/g, " ").trim());
    check(`Places: the members heading carries the count — "${name1} · 2 aboard" (prompt 81d72ec: the header dropped it)`, /· 2 aboard$/i.test(membersHead) && has(membersHead, name1), membersHead);
    await closePlaces(A);
    const hd = await headerDates(A);
    check(`header: one line, "<dates> · at ${h.name}" — no "aboard", no year (this year or the next)`, hd.endsWith(` · at ${h.name}`) && !/aboard/i.test(hd) && !/\b20\d\d\b/.test(hd), hd);
    // §3 of prompt 81d72ec (Dan's screenshot: "c 31, 2026 – Jan 2, 2027 · at Madbury_Dev · 3 abo"): across New Year the
    // line reads "Dec 31 – Jan 2 · at <house>"; on the narrowest phone (375 px) and in the desktop column it sits inside
    // the anchors, and a line too long ends in one "…" on the right, never clipped at its start
    const headerFit = (p) => p.evaluate(() => {
      const el = document.querySelector(".op-event-header-dates");
      if (!el) return null;
      const btn = el.closest("button"); const svgs = btn ? [...btn.children].filter((c) => c.tagName.toLowerCase() === "svg") : [];
      const r = el.getBoundingClientRect(), l = svgs[0] && svgs[0].getBoundingClientRect(), rr = svgs[1] && svgs[1].getBoundingClientRect();
      const cs = getComputedStyle(el);
      return { text: el.innerText.replace(/\s+/g, " ").trim(), w: Math.round(innerWidth), inside: !!l && !!rr && r.left >= l.right - 1 && r.right <= rr.left + 1,
        oneLine: r.height < parseFloat(cs.fontSize) * 2, ellipsis: cs.textOverflow === "ellipsis" && cs.whiteSpace === "nowrap", overflows: el.scrollWidth > el.clientWidth + 1 };
    });
    const Y = new Date().getFullYear();
    const fitCases = [[`${Y}-12-31`, `${Y + 1}-01-02`, `Dec 31 – Jan 2 · at ${h.name}`], [`${Y + 3}-12-30`, `${Y + 4}-01-02`, `Dec 30, ${Y + 3} – Jan 2, ${Y + 4} · at ${h.name}`]];
    if (!lib.DESKTOP) await A.setViewport({ ...lib.VIEWPORT, width: 375 });
    for (const [fs1, fe1, want] of fitCases) {
      await rpc("update_event_dates", { p_household_id: id1, p_starts_on: fs1, p_ends_on: fe1 });
      await go(A, "#/home");
      const fit = await waitFor(async () => { const f = await headerFit(A); return f && f.text === want ? f : null; }, 12000, 500) || await headerFit(A);
      check(`header (${lib.DESKTOP ? "desktop column" : "375 px"}): "${want}" on one line, inside the anchors${fit && fit.overflows ? ", ending in one … on the right" : ""}`,
        !!fit && fit.text === want && fit.oneLine && fit.inside && fit.ellipsis, JSON.stringify(fit));
    }
    if (!lib.DESKTOP) await A.setViewport(lib.VIEWPORT);
    await rpc("update_event_dates", { p_household_id: id1, p_starts_on: s1, p_ends_on: e1 });
    await go(A, "#/home");
    await shot(A, "hev-places");

    // ── the guest: a fresh account through the event's invite ──
    await go(A);
    await openPlaces(A);
    const nShared = await A.evaluate(() => (window.__opShared || []).length);
    await clickButton(A, /^Invite aboard/);
    const shared = await waitFor(() => A.evaluate((n) => (window.__opShared || [])[n] || null, nShared), 10000);
    let code = null, until = null;
    try { const u = new URL(shared.url); code = u.searchParams.get("invite"); until = u.searchParams.get("until"); } catch (e) { /* none */ }
    if (!code) throw new Error("no invite code for the guest");
    await closePlaces(A);
    const ctx = await browser.createBrowserContext();
    const G = await ctx.newPage();
    await applyView(G);
    const fapi = fapiHost(), ttok = await testingToken();
    await G.setRequestInterception(true);
    G.on("request", (req) => {
      if (req.isInterceptResolutionHandled()) return;
      let u; try { u = new URL(req.url()); } catch (e) { req.continue(); return; }
      if (u.host === fapi) { u.searchParams.set("__clerk_testing_token", ttok); req.continue({ url: u.toString() }); } else req.continue();
    });
    const bodies = [];   // every Supabase answer the guest's page received
    G.on("response", async (r) => { if (/\/rest\/v1\//.test(r.url())) { try { bodies.push(await r.text()); } catch (e) { /* streamed / redirected */ } } });
    await G.goto(`${BASE}?invite=${encodeURIComponent(code)}&until=${until || ""}`, { waitUntil: "networkidle2" });
    await G.waitForFunction(() => window.Clerk && window.Clerk.loaded, { timeout: 30000 });
    const domain = lib.env(`OP_USER_${process.env.OP_USER.toUpperCase()}_EMAIL`).split("@")[1];
    const email = `ophev-${Date.now().toString(36)}+clerk_test@${domain}`;
    const password = `${crypto.randomBytes(12).toString("base64url")}Aa1!`;
    const signed = await Promise.race([new Promise((r) => setTimeout(() => r({ ok: false, err: "sign-up did not finish in 60 s" }), 60000)), G.evaluate(async (email, password) => {
      try {
        if (!document.getElementById("clerk-captcha")) { const d = document.createElement("div"); d.id = "clerk-captcha"; document.body.appendChild(d); }
        window.Clerk.client.captchaBypass = true;
        let su = await window.Clerk.client.signUp.create({ emailAddress: email, password });
        if (su.status === "missing_requirements" && (su.missingFields || []).includes("first_name")) su = await su.update({ firstName: "Gwen" });
        await su.prepareEmailAddressVerification({ strategy: "email_code" });
        su = await su.attemptEmailAddressVerification({ code: "424242" });
        if (su.status !== "complete") return { ok: false, status: su.status };
        await window.Clerk.setActive({ session: su.createdSessionId });
        // A person signs up with a name; dev Clerk doesn't require one, so give the guest "Gwen Guest" (E25 names it).
        // The app writes users.full_name from Clerk's name each session (useProvisions Effect 1b).
        let named = !!(window.Clerk.user && window.Clerk.user.firstName);
        if (!named) { try { await window.Clerk.user.update({ firstName: "Gwen", lastName: "Guest" }); named = true; } catch (e) { named = false; } }
        return { ok: true, named };
      } catch (e) { return { ok: false, err: (e.errors && e.errors[0] && e.errors[0].code) || e.message }; }
    }, email, password)]);
    check("guest: a fresh account signs up through the invite", signed.ok, JSON.stringify(signed));
    const gIn = await waitFor(async () => has(await headerLabel(G), name1) || null, 40000, 500);
    check("guest: lands in the event", !!gIn, await headerLabel(G));
    const gr = restFor(G);
    const clerkG = await G.evaluate(() => window.Clerk.user && window.Clerk.user.id);
    const meG = clerkG ? (await gr.rest("GET", `users?select=id&clerk_id=eq.${encodeURIComponent(clerkG)}`))[0]?.id : null;
    guest = { ctx, page: G, rest: gr.rest, rpc: gr.rpc, me: meG };
    // The guest's name reaches users.full_name (the app's reconcile from Clerk; else the Account name editor's write).
    const nameOf = async () => meG ? ((await gr.rest("GET", `users?select=full_name&id=eq.${meG}`))[0] || {}).full_name || "" : "";
    let gName = await waitFor(async () => (await nameOf()) || null, signed.named ? 10000 : 1, 500);
    if (!gName && meG) { await gr.rest("PATCH", `users?id=eq.${meG}`, { full_name: "Gwen Guest" }).catch((e) => log(`NOTE  guest name write: ${e.message}`)); gName = await nameOf(); }
    log(`NOTE  the guest's name: ${gName ? `"${gName.split(/\s+/)[0]} …"` : "none"} (${signed.named ? "from Clerk" : "written directly"})`);
    await sleep(2500);
    await openPlaces(G);
    const gps = await waitFor(async () => { const s = await placesState(G); return s.fromRows.length ? s : null; }, 12000);
    const gDom = await G.evaluate(() => document.body.innerText);
    const gProf = await gr.rpc("get_household_member_profiles", { p_household_id: id1 });
    const via = gProf.filter((x) => x.via_host);
    check(`guest (E17): host members as first name + place only ("From ${h.name}"), the guest under Guests`,
      !!gps && gps.from === `From ${h.name} · aboard automatically` && gps.fromRows.length === 2 && gps.fromRows.every((r) => !/\s/.test(r.name) && !r.remove)
      && gps.fromRows.map((r) => r.name).sort().join() === [firstOf(meA), firstOf(A2.me)].filter(Boolean).sort().join() && gps.guestRows.length === 1,
      JSON.stringify(gps && { from: gps.fromRows, guests: gps.guestRows.length }));
    check("guest (E17): the profiles answer gives host members no email, no clerk id, a first name and the place", via.length === 2 && via.every((x) => !x.email && !x.clerk_id && x.place_name === h.name && !/\s/.test(x.full_name || "")), JSON.stringify(via.map((x) => ({ e: !!x.email, c: !!x.clerk_id, p: x.place_name }))));
    const leaked = hostEmails.filter((e) => gDom.includes(e) || bodies.some((b) => b.includes(e)));
    check(`guest (E17): no host email in the DOM or in any of the ${bodies.length} responses the page received`, leaked.length === 0 && bodies.length > 0, `${leaked.length} leaked`);
    const hostHeader = await headerDates(G);
    const gHead = await G.evaluate(() => (document.querySelector(".op-members-head")?.innerText || "").replace(/\s+/g, " ").trim());
    check(`guest: the header reads "at ${h.name}" (no "aboard"), and the members heading counts 3 aboard (2 host members + the guest)`,
      hostHeader.endsWith(`at ${h.name}`) && !/aboard/i.test(hostHeader) && /· 3 aboard$/i.test(gHead), JSON.stringify({ hostHeader, gHead }));
    await closePlaces(G);
    // 0 rows of the house by query (the creator's own counts are the control)
    await rpc("adjust_list_item_quantity", { p_household_id: h.id, p_catalog_item_id: (await rest("GET", "catalog_items?select=id&is_global=eq.true&deleted_at=is.null&order=name&limit=1"))[0].id, p_delta: 1 });
    const reads = {
      list: `list_items?select=id&household_id=eq.${h.id}`, catalog: `catalog_items?select=id&household_id=eq.${h.id}`,
      meals: `meals?select=id&household_id=eq.${h.id}`, staples: `household_staples?select=catalog_item_id&household_id=eq.${h.id}`,
      household: `households?select=id&id=eq.${h.id}`, members: `household_members?select=id&household_id=eq.${h.id}`,
    };
    const asA = {}, asG = {};
    for (const [k, q] of Object.entries(reads)) { asA[k] = (await rest("GET", q)).length; asG[k] = (await gr.rest("GET", q)).length; }
    const gList = await gr.rpc("get_list_items_for_households", { p_household_ids: [h.id] }).then((r) => r.length).catch(() => "refused");
    check("guest: 0 rows of the house (list, catalog, meals, staples, household, members; the plural list RPC refuses)",
      Object.values(asG).every((n) => n === 0) && asA.list > 0 && asA.household === 1 && gList === "refused", JSON.stringify({ host: asA, guest: asG, rpc: gList }));

    // ── the combined view, on A's list at the house ──
    const g = await rest("GET", "catalog_items?select=id,name&is_global=eq.true&deleted_at=is.null&order=name&offset=3&limit=3");
    const [hItem, eItem1, eItem2] = g;
    // the staples: custom items of each list's own catalog (the pool's globals are mostly the reset's staples already)
    const hStaple = (await rest("POST", "catalog_items", { name: `${tag} house staple`, category: "Other", is_global: false, household_id: h.id, created_by: meA }))[0];
    const eStaple = (await rest("POST", "catalog_items", { name: `${tag} event staple`, category: "Other", is_global: false, household_id: id1, created_by: meA }))[0];
    // the house list: hItem only (the reset's list plus the guest-check row: clear to a known set)
    for (const r of await rest("GET", `list_items?select=catalog_item_id,quantity&household_id=eq.${h.id}&deleted_at=is.null`)) {
      if (r.quantity > 0) await rpc("adjust_list_item_quantity", { p_household_id: h.id, p_catalog_item_id: r.catalog_item_id, p_delta: -r.quantity });
    }
    await rpc("adjust_list_item_quantity", { p_household_id: h.id, p_catalog_item_id: hItem.id, p_delta: 1 });
    await rpc("adjust_list_item_quantity", { p_household_id: id1, p_catalog_item_id: eItem1.id, p_delta: 2 });
    await rpc("adjust_list_item_quantity", { p_household_id: id1, p_catalog_item_id: eItem2.id, p_delta: 1 });
    await go(A);
    await openPlaces(A);
    await clickButton(A, new RegExp(`^${h.name}`, "i"));
    await waitFor(async () => (await headerLabel(A)).toLowerCase() === h.name.toLowerCase() || null, 15000);
    await go(A, "#/shop");
    const l0 = await waitFor(async () => { const s = await listState(A); return s.pills.length && s.rows.length ? s : null; }, 15000);
    const names = (s) => s.rows.map((r) => `${r.name}${r.tag ? "@" + r.tag : ""}`).sort().join(" | ");
    const ALL = [hItem.name, `${eItem1.name}@${name1}`, `${eItem2.name}@${name1}`].sort().join(" | ");
    const EV = [eItem1.name, eItem2.name].sort().join(" | ");   // E25 (2026-12-09): no teal tag on the event's own pill
    const onPill = (s) => (s.pills.find((x) => x.on) || {}).text || null;
    check(`combined (E24): pills All · Home · ${name1}, All chosen by default`, !!l0 && l0.pills.map((x) => x.text).join(" · ") === `All · Home · ${name1}` && onPill(l0) === "All", JSON.stringify(l0 && l0.pills));
    check("combined: All (the default) shows both lists, the event's rows tagged with the event", !!l0 && names(l0) === ALL, l0 && names(l0));
    await pick(A, "Home"); await sleep(600);
    const lHome = await listState(A);
    check("combined: Home shows the house's rows only (today's list exactly)", onPill(lHome) === "Home" && names(lHome) === hItem.name, names(lHome));
    await pick(A, name1); await sleep(600);
    const lEv = await listState(A);
    check("combined: the event's pill shows the event's rows only, with no teal tag (E25: every row is the event's)", names(lEv) === EV, names(lEv));
    // a tapped pill holds across a tab switch (Plan ↔ List, no reload)
    await A.evaluate(() => { window.location.hash = "#/plan"; }); await sleep(1200);
    await A.evaluate(() => { window.location.hash = "#/shop"; }); await sleep(1200);
    const lTab = await waitFor(async () => { const s = await listState(A); return s.pills.length ? s : null; }, 8000);
    check(`combined (E24): ${name1}'s pill holds across a Plan ↔ List tab switch`, !!lTab && onPill(lTab) === name1 && names(lTab) === EV, JSON.stringify(lTab && { on: onPill(lTab), rows: names(lTab) }));
    // a place switch to the event and back to the host starts on All again
    await openPlaces(A); await clickButton(A, new RegExp(`^${name1.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "i"));
    await waitFor(async () => has(await headerLabel(A), name1) || null, 15000); await sleep(800);
    await openPlaces(A); await clickButton(A, new RegExp(`^${h.name}`, "i"));
    await waitFor(async () => (await headerLabel(A)).toLowerCase() === h.name.toLowerCase() || null, 15000);
    await A.evaluate(() => { window.location.hash = "#/shop"; }); await sleep(800);
    // read once the switch has settled (the event's own rows can show for a moment while the host's list loads)
    let lBack = null;
    await waitFor(async () => { const s = await listState(A); if (s.pills.length && s.rows.length) lBack = s; return lBack && names(lBack) === ALL ? true : null; }, 10000);
    check("combined (E24): a place switch away and back to the host starts on All again", !!lBack && onPill(lBack) === "All" && names(lBack) === ALL, JSON.stringify(lBack && { on: onPill(lBack), rows: names(lBack) }));
    await pick(A, "All"); await sleep(600);
    // the poll: one plural call carries both
    const polls = [];
    const onReq = (req) => { const m = /\/rest\/v1\/rpc\/(get_list_items_for_households?)\b/.exec(req.url()); if (m) polls.push(m[1]); };
    A.on("request", onReq);
    await sleep(4500);
    A.off("request", onReq);
    check("combined: one poll, get_list_items_for_households (no single-id read beside it)", polls.length > 0 && polls.every((x) => x === "get_list_items_for_households"), JSON.stringify(polls));
    // check-offs in All, OFFLINE (Part 2, 2026-12-06): an event row and the house row wait on the phone, keep their
    // intent (no flip back), then land on their own lists with the house's trip when the signal comes back
    const checkedFrom = new Date(Date.now() - 2000).toISOString();
    const sessBefore = (await rest("GET", `shopping_sessions?select=id&household_id=eq.${h.id}&ended_at=is.null`)).map((x) => x.id);
    await A.setOfflineMode(true);
    await sleep(800);
    const tapped = (await tapRow(A, eItem1.name, name1)) && (await sleep(900), await tapRow(A, hItem.name, null));
    // watch both rows while offline and through the reconnect: neither may read unchecked again
    const flips = [];
    const watchRows = async (label) => {
      if (await A.evaluate(() => { const t = document.querySelector(".tray-head"); if (t && t.getAttribute("aria-expanded") !== "true") { t.click(); return true; } return false; })) await sleep(400);
      const st = await A.evaluate((names) => {
        // checked rows move to In cart: the walk reads it open (as offline-walk does)
        const tray = document.querySelector(".tray-head");
        if (tray && tray.getAttribute("aria-expanded") !== "true") tray.click();
        return names.map(([n, t]) => {
        const r = [...document.querySelectorAll(".list-item")].find((x) => x.offsetParent && (x.querySelector(".li-name")?.childNodes[0]?.textContent || "").trim() === n
          && ((x.querySelector(".op-event-tag")?.textContent.trim() || null) === (t || null)));
        const b = r && r.querySelector("button.shop-check");
        return { n, checked: b ? b.getAttribute("aria-checked") === "true" : null, dot: !!(r && r.querySelector(".sync-dot")) };
        });
      }, [[eItem1.name, name1], [hItem.name, null]]);
      st.forEach((x) => { if (x.checked === false) flips.push(`${label}:${x.n}`); });
      return st;
    };
    await sleep(4500);   // the hold, then In cart (a dot shows on the In cart row)
    const off1 = await watchRows("offline");
    const queuedNow = await A.evaluate(() => Object.keys(localStorage).filter((k) => /^op_(check_queue|event_checks):/.test(k)).map((k) => [k.split(":")[0], Object.keys(JSON.parse(localStorage.getItem(k) || "{}")).length]));
    const srvOff = await rest("GET", `list_items?select=status&or=(and(household_id.eq.${id1},catalog_item_id.eq.${eItem1.id}),and(household_id.eq.${h.id},catalog_item_id.eq.${hItem.id}))&deleted_at=is.null`);
    check(`combined offline: check off ${eItem1.name} (event) and ${hItem.name} (house) in All — both held checked, both queued on the phone, neither on the server yet`,
      tapped && off1.every((x) => x.checked === true) && queuedNow.some(([k, n]) => k === "op_event_checks" && n === 1) && queuedNow.some(([k, n]) => k === "op_check_queue" && n === 1) && srvOff.every((x) => x.status === "pending"),
      JSON.stringify({ tapped, off1, queuedNow, srvOff: srvOff.map((x) => x.status) }));
    check("combined offline: the calm rules — a small dot on each, the event row's like the house row's", off1.every((x) => x.dot), JSON.stringify(off1));
    for (let k = 0; k < 4; k++) { await sleep(1500); await watchRows("offline"); }
    await A.setOfflineMode(false);
    let liE = null, liH = null;
    await waitFor(async () => {
      await watchRows("online");
      liE = (await rest("GET", `list_items?select=id,household_id,status&household_id=eq.${id1}&catalog_item_id=eq.${eItem1.id}&deleted_at=is.null`))[0];
      liH = (await rest("GET", `list_items?select=id,household_id,status&household_id=eq.${h.id}&catalog_item_id=eq.${hItem.id}&deleted_at=is.null`))[0];
      return liE && liH && liE.status === "bought" && liH.status === "bought" ? true : null;
    }, 30000, 1000);
    for (let k = 0; k < 4; k++) { await sleep(1500); await watchRows("after"); }
    const after = await watchRows("after");
    check("combined back online: each check-off lands on its own list (household_id = the event / the house), bought", liE && liE.status === "bought" && liE.household_id === id1 && liH && liH.status === "bought" && liH.household_id === h.id, JSON.stringify({ liE, liH }));
    const evs = liE && liH ? await rest("GET", `list_item_events?select=household_id,session_id,event_type,created_at&list_item_id=in.(${liE.id},${liH.id})&event_type=eq.checked&created_at=gte.${encodeURIComponent(checkedFrom)}`) : [];
    const sids = [...new Set(evs.map((x) => x.session_id))];
    const sess = sids[0] ? (await rest("GET", `shopping_sessions?select=id,household_id,started_at&id=eq.${sids[0]}`))[0] : null;
    check("combined back online: one trip — both list_item_events rows carry the same session, the house's", evs.length === 2 && sids.length === 1 && !!sids[0] && sess && sess.household_id === h.id && evs.some((x) => x.household_id === id1) && evs.some((x) => x.household_id === h.id),
      JSON.stringify({ evs: evs.map((x) => x.household_id === id1 ? "event" : "house"), sids: sids.length, sess, sessBefore: sessBefore.length }));
    check("combined: no row flipped back (offline, through the reconnect, after), and the dots cleared", flips.length === 0 && after.every((x) => x.checked === true && !x.dot), JSON.stringify({ flips, after }));
    // Wrap up from All
    const cycBefore = {
      house: (await rest("GET", `provision_cycles?select=id&household_id=eq.${h.id}&closed_at=is.null`)).map((x) => x.id),
      event: (await rest("GET", `provision_cycles?select=id&household_id=eq.${id1}&closed_at=is.null`)).map((x) => x.id),
    };
    await tapRow(A, eItem2.name, name1);
    const done = await waitFor(async () => (await listState(A)).allDone || null, 12000, 400);
    check("combined: all three checked → the All done card", !!done);
    await A.evaluate(() => document.querySelector(".all-done-btn")?.click());
    await sleep(1200);
    await clickButton(A, /^Wrap up/, '[role="dialog"][aria-label="Wrap up this trip"]');   // only if the sheet asks
    await sleep(5000);
    const closedQ = async (ids) => (ids.length ? (await rest("GET", `provision_cycles?select=id,closed_at&id=in.(${ids.join(",")})`)).every((x) => !!x.closed_at) : null);
    const evBought = await rest("GET", `list_items?select=id&household_id=eq.${id1}&status=eq.bought&deleted_at=is.null`);
    const hClosed = await closedQ(cycBefore.house), eClosed = await closedQ(cycBefore.event);
    check("combined: Wrap up from All closes both cycles (house and event) and archives the event's bought rows",
      hClosed === true && (eClosed === true || (eClosed === null && evBought.length === 0)) && evBought.length === 0,
      JSON.stringify({ cycBefore: { house: cycBefore.house.length, event: cycBefore.event.length }, hClosed, eClosed, evBoughtLeft: evBought.length }));
    log(`NOTE  the event's open cycle before Wrap up: ${cycBefore.event.length ? "one (closed by Wrap up: " + eClosed + ")" : "none (archive only)"}`);
    await shot(A, "hev-wrapped");

    // ── Wrap up closes only the lists shopped on this trip (Dan 2026-12-07): an All trip that checks only the house's
    // item leaves the event's list exactly as it was — its cycle open, its item unchecked and in place ──
    await rpc("adjust_list_item_quantity", { p_household_id: h.id, p_catalog_item_id: hItem.id, p_delta: 1 });
    await rpc("adjust_list_item_quantity", { p_household_id: id1, p_catalog_item_id: eItem1.id, p_delta: 1 });
    const evCycBefore2 = (await rest("GET", `provision_cycles?select=id&household_id=eq.${id1}&closed_at=is.null`)).map((x) => x.id);
    const hCycBefore2 = (await rest("GET", `provision_cycles?select=id&household_id=eq.${h.id}&closed_at=is.null`)).map((x) => x.id);
    await go(A, "#/shop");
    const lw = await waitFor(async () => { const x = await listState(A); return x.rows.length >= 2 ? x : null; }, 15000, 400);
    const homeTapped = await tapRow(A, hItem.name, null);
    await sleep(4500);   // the hold, then In cart
    const wb = await A.evaluate(() => { const b = document.querySelector("button.wrapbar"); if (b) b.click(); return !!b; });
    await sleep(1200);
    // the sheet asks here (the event's item is pending on the screen): its confirm reads "Close & clear" / "Roll N forward"
    const sheetAsked = await A.evaluate(() => { const b = document.querySelector('[role="dialog"][aria-label="Wrap up this trip"] .modal-confirm'); if (b) b.click(); return !!b; });
    await sleep(5000);
    const evCycAfter2 = evCycBefore2.length ? await rest("GET", `provision_cycles?select=id,closed_at&id=in.(${evCycBefore2.join(",")})`) : [];
    const evItemW = (await rest("GET", `list_items?select=status,quantity,deleted_at&household_id=eq.${id1}&catalog_item_id=eq.${eItem1.id}&deleted_at=is.null`))[0];
    const hClosed2 = await closedQ(hCycBefore2);
    check("Wrap up from All with only the house's item checked: the house's trip closes; the event's list is left exactly as it was (its cycle open, its item unchecked and in place)",
      !!lw && homeTapped && wb && hClosed2 === true && evCycAfter2.every((x) => !x.closed_at) && !!evItemW && evItemW.status === "pending" && evItemW.quantity > 0,
      JSON.stringify({ rows: lw && lw.rows.length, homeTapped, wrapbar: wb, sheetAsked, hClosed2, evCycles: evCycAfter2.map((x) => !!x.closed_at), evItemW }));
    if (evItemW) await rpc("adjust_list_item_quantity", { p_household_id: id1, p_catalog_item_id: eItem1.id, p_delta: -evItemW.quantity }).catch(() => {});

    // ── E22 (096): "Show on <host>'s list" — the combined view follows the event's own setting ──
    const pillsShown = async () => {
      await go(A, "#/shop");
      await waitFor(async () => { const x = await listState(A); return x.pills.length || x.rows.length ? x : null; }, 6000, 400);
      await sleep(800);
      return (await listState(A)).pills.map((p) => p.text).includes(name1);
    };
    const setCv = (value) => rpc("set_event_combined_view", { p_event: id1, p_value: value });
    const evItem = (d) => rpc("adjust_list_item_quantity", { p_household_id: id1, p_catalog_item_id: eItem1.id, p_delta: d });
    for (const r of await rest("GET", `list_items?select=catalog_item_id,quantity&household_id=eq.${id1}&deleted_at=is.null&quantity=gt.0`)) {
      await rpc("adjust_list_item_quantity", { p_household_id: id1, p_catalog_item_id: r.catalog_item_id, p_delta: -r.quantity });
    }
    await rpc("update_event_dates", { p_household_id: id1, p_starts_on: plus(30), p_ends_on: plus(31) });
    await evItem(1);
    check("E22: auto, items on the event's list, 30 days out → All · Home · event shown", await pillsShown());
    await evItem(-1);
    check("E22: auto, the event's list empty, 30 days out → no pills", !(await pillsShown()));
    await rpc("update_event_dates", { p_household_id: id1, p_starts_on: plus(10), p_ends_on: plus(11) });
    check("E22: auto, empty, 10 days out → shown", await pillsShown());
    await rpc("update_event_dates", { p_household_id: id1, p_starts_on: plus(30), p_ends_on: plus(31) });
    // Always, set in Edit event by a host member (A): the control, its three choices, the tap
    await openPlaces(A);
    await clickButton(A, new RegExp(`^${name1}`));
    await waitFor(async () => has(await headerLabel(A), name1) || null, 15000);
    await clickButton(A, new RegExp(`^${name1}`));   // the open event's row opens Edit event
    const cv0 = await waitFor(() => A.evaluate(() => {
      const g = document.querySelector(".op-combined-view");
      return g ? { label: g.getAttribute("aria-label"), choices: [...g.querySelectorAll('[role="radio"]')].map((b) => ({ v: b.dataset.value, on: b.getAttribute("aria-checked") === "true", text: b.innerText.replace(/\s+/g, " ").trim() })) } : null;
    }), 8000);
    check(`E22: Edit event (host member) shows "Show on ${h.name}'s list": Automatically (When it has items, or 2 weeks before it starts) · Always · Never, Automatically chosen`,
      !!cv0 && cv0.label === `Show on ${h.name}'s list` && cv0.choices.map((c) => c.v).join() === "auto,always,never" && cv0.choices[0].on
      && cv0.choices[0].text === "Automatically When it has items, or 2 weeks before it starts" && cv0.choices[1].text === "Always" && cv0.choices[2].text === "Never",
      JSON.stringify(cv0));
    await A.evaluate(() => document.querySelector('.op-combined-view [data-value="always"]')?.click());
    const cvSaved = await waitFor(async () => ((await rest("GET", `households?select=combined_view&id=eq.${id1}`))[0]?.combined_view === "always") || null, 8000, 400);
    check("E22: the tap on Always saves through set_event_combined_view (households.combined_view = always)", !!cvSaved);
    await closePlaces(A).catch(() => {});
    await openPlaces(A);
    await clickButton(A, new RegExp(`^${h.name}`, "i"));
    await waitFor(async () => (await headerLabel(A)).toLowerCase() === h.name.toLowerCase() || null, 15000);
    await closePlaces(A).catch(() => {});
    check("E22: always, the event's list empty, 30 days out → shown", await pillsShown());
    await setCv("never");
    await evItem(1);
    check("E22: never, with items → no pills", !(await pillsShown()));
    await evItem(-1);
    // the guest: the control isn't shown, and the RPC refuses
    if (guest) {
      const gRefused = await guest.rpc("set_event_combined_view", { p_event: id1, p_value: "always" }).then(() => "answered").catch((e) => String(e.message || e));
      const G = guest.page;
      await go(G);
      await openPlaces(G);
      await clickButton(G, new RegExp(`^${name1}`));
      await waitFor(async () => has(await headerLabel(G), name1) || null, 15000);
      await clickButton(G, new RegExp(`^${name1}`));
      const gEdit = await waitFor(() => G.evaluate(() => (document.querySelector(".op-hosted-by") ? { cv: !!document.querySelector(".op-combined-view") } : null)), 8000);
      await closePlaces(G).catch(() => {});
      check("E22: a guest can't change it — set_event_combined_view refused, and Edit event shows no control", gRefused !== "answered" && /42501|not a member of the host|403/i.test(gRefused) && !!gEdit && !gEdit.cv,
        JSON.stringify({ gRefused: gRefused.slice(0, 120), gEdit }));
    }
    await setCv("auto");
    await rpc("update_event_dates", { p_household_id: id1, p_starts_on: s1, p_ends_on: e1 });

    // ── E23 + E25 (SPEC_events rev 10, Dan 2026-12-09; prompt 712506b): merged rows in All, and who added it ──
    // A (a host member) adds "<tag> Apples" ×1 at the house; the guest (Gwen, its own session) adds Apples ×2 on the
    // event from the event's own catalog (another catalog row, its name in another case: the name rule) and "<tag>
    // Apple" ×1 (never merges); A2 (a host member aboard via the house, a third session) adds a global item on the
    // event that A has at the house too (the same catalog item).
    if (guest) {
      const clearList = async (hid) => {
        for (const r of await rest("GET", `list_items?select=catalog_item_id,quantity&household_id=eq.${hid}&deleted_at=is.null&quantity=gt.0`)) {
          await rpc("adjust_list_item_quantity", { p_household_id: hid, p_catalog_item_id: r.catalog_item_id, p_delta: -r.quantity });
        }
      };
      await clearList(h.id); await clearList(id1);
      const apH = (await rest("POST", "catalog_items", { name: `${tag} Apples`, category: "Produce", is_global: false, household_id: h.id, created_by: meA }))[0];
      const apE = (await guest.rest("POST", "catalog_items", { name: `${tag.toLowerCase()} apples`, category: "Produce", is_global: false, household_id: id1, created_by: guest.me }))[0];
      const apS = (await guest.rest("POST", "catalog_items", { name: `${tag} Apple`, category: "Produce", is_global: false, household_id: id1, created_by: guest.me }))[0];
      await rpc("adjust_list_item_quantity", { p_household_id: h.id, p_catalog_item_id: apH.id, p_delta: 1 });
      await guest.rpc("adjust_list_item_quantity", { p_household_id: id1, p_catalog_item_id: apE.id, p_delta: 2 });
      await guest.rpc("adjust_list_item_quantity", { p_household_id: id1, p_catalog_item_id: apS.id, p_delta: 1 });
      await rpc("adjust_list_item_quantity", { p_household_id: h.id, p_catalog_item_id: hItem.id, p_delta: 1 });
      await A2.rpc("adjust_list_item_quantity", { p_household_id: id1, p_catalog_item_id: hItem.id, p_delta: 1 });
      const both = async (hc, ec) => ({
        h: (await rest("GET", `list_items?select=id,status,household_id,quantity&household_id=eq.${h.id}&catalog_item_id=eq.${hc}&deleted_at=is.null`))[0] || null,
        e: (await rest("GET", `list_items?select=id,status,household_id,quantity&household_id=eq.${id1}&catalog_item_id=eq.${ec}&deleted_at=is.null`))[0] || null,
      });
      await go(A, "#/shop");
      await pick(A, "All");
      const L = await waitFor(async () => { const r = await rowsFull(A); return r.some((x) => x.name === apH.name && x.qty === "×3") ? r : null; }, 20000, 500);
      const all = L || await rowsFull(A);
      const mAp = all.find((x) => x.name === apH.name);
      check(`E23/E25: All shows ONE Apples row "${apH.name}" ×3 (house 1 + the guest's 2, another catalog row, another case), flagged ${name1}, no second line: the house's own part is A's (SPEC_calm_list L6; no lists line)`,
        !!mAp && all.filter((x) => x.name.toLowerCase() === apH.name.toLowerCase()).length === 1 && mAp.qty === "×3" && mAp.tags.join() === name1 && !mAp.line && !/Added by/.test(mAp.text) && !mAp.text.includes(" + ") && mAp.details === "merged",
        JSON.stringify(all.map((x) => ({ n: x.name, q: x.qty, t: x.tags, l: x.line }))));
      const mG = all.find((x) => x.name === hItem.name);
      check(`E23: the same catalog item on both lists (${hItem.name}, A at the house, A2 on the event) is one row ×2`,
        !!mG && all.filter((x) => x.name === hItem.name).length === 1 && mG.qty === "×2" && mG.tags.join() === name1, JSON.stringify(mG));
      const sAp = all.find((x) => x.name === apS.name);
      check(`E23: "Apple" never merges with "Apples" — its own row, flagged ${name1}; E25 revised: a lone event row has no second line`,
        !!sAp && sAp.tags.join() === name1 && sAp.qty === "×1" && !sAp.line && !/Added by/.test(sAp.text), JSON.stringify(sAp));
      await pick(A, "Home"); await sleep(700);
      const lh = await rowsFull(A);
      check("E23: Home keeps its own rows, unchanged (Apples ×1, no flag, no \"Added by\": A added it)",
        lh.some((x) => x.name === apH.name && x.qty === "×1" && !x.tags.length && !x.line) && !lh.some((x) => x.name === apS.name), JSON.stringify(lh.map((x) => [x.name, x.qty, x.tags, x.line])));
      await pick(A, name1); await sleep(700);
      const le = await rowsFull(A);
      check(`E23/E25: ${name1}'s pill keeps its own rows (Apples ×2, Apple, ${hItem.name}), no teal tag and no second line on any`,
        le.length === 3 && le.every((x) => !x.tags.length && !x.line) && le.some((x) => x.name === apE.name && x.qty === "×2"), JSON.stringify(le.map((x) => [x.name, x.qty, x.tags, x.line])));
      await pick(A, "All"); await sleep(700);
      // the check: one tap, both rows, each on its own household_id
      const tapM = await tapRow(A, apH.name, name1);
      const sc = await waitFor(async () => { const s = await both(apH.id, apE.id); return s.h?.status === "bought" && s.e?.status === "bought" ? s : null; }, 12000, 500);
      check("E23: one tap on the merged row checks both lists' rows, each on its own household_id", tapM && !!sc && sc.h.household_id === h.id && sc.e.household_id === id1, JSON.stringify(sc || await both(apH.id, apE.id)));
      await sleep(4200);   // the hold, then In cart
      const inTray = await A.evaluate((n) => [...document.querySelectorAll(".tray-body .list-item, .list-item")].filter((r) => (r.querySelector(".li-name")?.childNodes[0]?.textContent || "").trim() === n).length, apH.name);
      const untapped = await trayTap(A, apH.name);
      const su = await waitFor(async () => { const s = await both(apH.id, apE.id); return s.h?.status === "pending" && s.e?.status === "pending" ? s : null; }, 12000, 500);
      await sleep(1500);
      const back = await rowsFull(A);
      const bAp = back.filter((x) => x.name.toLowerCase() === apH.name.toLowerCase());
      check("E23: unchecking it in In cart unchecks both, and it returns as the one merged row, Apples ×3 (never half-checked)",
        untapped && !!su && bAp.length === 1 && bAp[0].qty === "×3" && bAp[0].tags.join() === name1, JSON.stringify({ untapped, inTray, su, rows: bAp }));
      // the details: each list's line (its name, then "Added by <first name>": §2 of prompt 81d72ec drops the repeated
      // event name) and + Add's picker (prompt c52f7c3); a TAP shows no Remove (§2b)
      const opened = await openDetails(A, apH.name);
      const d0 = await waitFor(() => detailsState(A), 6000, 300);
      const home0 = d0 && d0.parts.find((x) => x.kind === "home"), ev0 = d0 && d0.parts.find((x) => x.kind === "event");
      check(`E23/E25: a tap opens the merged row's details — "${h.name}" 1 and "${name1}" 2 on + Add's picker (no "×N" label), the event's line "Added by Gwen" (no event name), and NO Remove`,
        opened && !!d0 && d0.parts.length === 2 && home0.list === h.name && ev0.list === name1 && home0.qty === 1 && ev0.qty === 2 && home0.picker && ev0.picker
        && ev0.by === "Added by Gwen" && !d0.remove, JSON.stringify(d0));
      log(`NOTE  the house part's line: "${home0 ? home0.by : ""}"`);
      await stepDetails(A, "event", "One more");
      const sp1 = await waitFor(async () => { const s = await both(apH.id, apE.id); return s.e?.quantity === 3 ? s : null; }, 10000, 400);
      const d1 = await waitFor(async () => { const d = await detailsState(A); return d && /×4$/.test(d.title) ? d : null; }, 6000, 300);
      check("E23: the event's + changes only the event's row (2 → 3; the house's stays 1); the merged row shows ×4", !!sp1 && sp1.h.quantity === 1 && !!d1, JSON.stringify({ sp1, d1: d1 && d1.title }));
      await stepDetails(A, "home", "One more");
      const sp2 = await waitFor(async () => { const s = await both(apH.id, apE.id); return s.h?.quantity === 2 ? s : null; }, 10000, 400);
      await sleep(800);
      await stepDetails(A, "home", "One fewer");
      const sp3 = await waitFor(async () => { const s = await both(apH.id, apE.id); return s.h?.quantity === 1 ? s : null; }, 10000, 400);
      check("E23: the house's + then − change only the house's row (1 → 2 → 1; the event's stays 3)", !!sp2 && sp2.e.quantity === 3 && !!sp3 && sp3.e.quantity === 3, JSON.stringify({ sp2, sp3 }));
      await closeDetails(A); await sleep(500);
      const afterSteps = (await rowsFull(A)).find((x) => x.name === apH.name);
      check("E23: back on the List, the merged row reads ×4", !!afterSteps && afterSteps.qty === "×4", JSON.stringify(afterSteps));
      // the picker IS + Add's: the same component (data-op-qty-picker), the same shape, on an on-list row of + Add
      const sheetShape = d0 && ev0 ? ev0.shape : null;
      const opener = (await A.$(".list-header .hdr-action")) ? ".list-header .hdr-action" : ".list-guide-row.teal, .list-set-add";
      await A.click(opener).catch(() => {}); await sleep(1200);
      let addShape = await A.evaluate(() => { const k = document.querySelector(".item-picker.open [data-op-qty-picker]"); return k ? [k.className, ...[...k.children].map((c) => `${c.tagName}.${c.className}${c.getAttribute("aria-label") ? "[" + c.getAttribute("aria-label") + "]" : ""}`)].join(" ") : null; });
      if (!addShape) {
        await A.type('.item-picker.open input[name="list-pick-search"]', apH.name).catch(() => {}); await sleep(1200);
        addShape = await A.evaluate(() => { const k = document.querySelector(".item-picker.open [data-op-qty-picker]"); return k ? [k.className, ...[...k.children].map((c) => `${c.tagName}.${c.className}${c.getAttribute("aria-label") ? "[" + c.getAttribute("aria-label") + "]" : ""}`)].join(" ") : null; });
      }
      await A.evaluate(() => document.querySelector(".item-picker.open .item-search-done")?.click()); await sleep(900);
      check("E23: the details' picker is + Add's — the same component (data-op-qty-picker), the same buttons and number",
        !!sheetShape && sheetShape === addShape, JSON.stringify({ sheetShape, addShape }));
      await go(A, "#/shop"); await pick(A, "All"); await sleep(900);
      // a 0 only marks the line: raised again, then closed, nothing is removed (3 → 2 → 1 saved, 0 marked, 1, 2 saved)
      await openDetails(A, apH.name); await waitFor(() => detailsState(A), 6000, 300);
      await stepDetails(A, "event", "One fewer"); await waitFor(async () => { const s = await both(apH.id, apE.id); return s.e?.quantity === 2 ? s : null; }, 10000, 400);
      await stepDetails(A, "event", "One fewer"); await waitFor(async () => { const s = await both(apH.id, apE.id); return s.e?.quantity === 1 ? s : null; }, 10000, 400);
      await stepDetails(A, "event", "One fewer"); await sleep(600);
      const z1 = await detailsState(A);
      const zs = await both(apH.id, apE.id);
      const zEv = z1 && z1.parts.find((x) => x.kind === "event");
      check("E23: the event's line taken to 0 reads 0, struck (data-zero), the merged row's total drops, and nothing is deleted while the sheet is open",
        !!zEv && zEv.zero && zEv.qty === 0 && z1.title === apH.name && !!zs.e && zs.e.quantity === 1 && !!zs.h, JSON.stringify({ z1, e: zs.e && zs.e.quantity }));
      await stepDetails(A, "event", "One more"); await sleep(500);
      const z2 = await detailsState(A);
      await stepDetails(A, "event", "One more");
      await waitFor(async () => { const s = await both(apH.id, apE.id); return s.e?.quantity === 2 ? s : null; }, 10000, 400);
      await closeDetails(A); await sleep(2500);
      const zr = await both(apH.id, apE.id);
      check("E23: raised from 0 before close (back to 1, then 2) and closed: both rows still on the server (house 1, event 2)",
        !!z2 && !z2.parts.find((x) => x.kind === "event").zero && !!zr.h && !!zr.e && zr.h.quantity === 1 && zr.e.quantity === 2, JSON.stringify({ z2: z2 && z2.parts, zr }));
      // 0 on the event's line, closed on the scrim: only the event's row goes; the guest sees it gone; Undo brings it back ×2
      // (the guest's List is up first, so its next poll shows the removal inside A's Undo window)
      await go(guest.page, "#/shop");
      await waitFor(async () => { const r = await rowsFull(guest.page); return r.some((x) => x.name === apE.name) ? r : null; }, 12000, 500);
      await openDetails(A, apH.name); await waitFor(() => detailsState(A), 6000, 300);
      await stepDetails(A, "event", "One fewer"); await waitFor(async () => { const s = await both(apH.id, apE.id); return s.e?.quantity === 1 ? s : null; }, 10000, 400);
      await stepDetails(A, "event", "One fewer"); await sleep(500);
      const scrimmed = await scrimCloseDetails(A);
      const r1 = await waitFor(async () => { const s = await both(apH.id, apE.id); return !s.e && s.h ? s : null; }, 10000, 400);
      const t1 = await toastText(A);
      check(`E23: the event's line at 0, closed on the scrim: only the event's row is removed (its own household_id), the house's stays; the toast "${apH.name} removed from ${name1}"`,
        scrimmed && !!r1 && r1.h.quantity === 1 && t1 === `${apH.name} removed from ${name1}`, JSON.stringify({ r1, t1 }));
      const gGone = await waitFor(async () => { const r = await rowsFull(guest.page); return r.length && !r.some((x) => x.name === apE.name) ? r : null; }, 4000, 300);
      const undone1 = await toastUndo(A);
      const u1 = await waitFor(async () => { const s = await both(apH.id, apE.id); return s.e && s.e.quantity === 2 ? s : null; }, 10000, 400);
      check("E23: the guest sees the event's row gone; Undo restores it on the event's list with ×2 (the same row)",
        !!gGone && undone1 && !!u1 && u1.e.id === zr.e.id && u1.e.household_id === id1, JSON.stringify({ gone: !!gGone, undone1, u1 }));
      await sleep(2500);
      // 0 on both lines, closed: both rows go; Undo brings both back
      await openDetails(A, apH.name); await waitFor(() => detailsState(A), 6000, 300);
      await stepDetails(A, "home", "One fewer");
      await stepDetails(A, "event", "One fewer"); await waitFor(async () => { const s = await both(apH.id, apE.id); return s.e?.quantity === 1 ? s : null; }, 10000, 400);
      await stepDetails(A, "event", "One fewer"); await sleep(500);
      await closeDetails(A);
      const r2 = await waitFor(async () => { const s = await both(apH.id, apE.id); return !s.e && !s.h ? true : null; }, 10000, 400);
      const t2 = await toastText(A);
      const rowsAfter2 = await rowsFull(A);
      check(`E23: both lines at 0, closed: both rows are removed and the merged row goes; the toast "${apH.name} removed"`,
        r2 === true && t2 === `${apH.name} removed` && !rowsAfter2.some((x) => x.name.toLowerCase() === apH.name.toLowerCase()), JSON.stringify({ t2, left: rowsAfter2.map((x) => x.name) }));
      await toastUndo(A);
      const u2 = await waitFor(async () => { const s = await both(apH.id, apE.id); return s.h && s.e && s.h.quantity === 1 && s.e.quantity === 2 ? s : null; }, 10000, 400);
      check("E23: Undo brings both back (house 1, event 2)", !!u2, JSON.stringify(await both(apH.id, apE.id)));
      await sleep(2500);
      // §2b: a SWIPE opens the same sheet with Remove; Remove: both lists in one tap; Undo puts both back
      const swiped = await swipeRow(A, apH.name);
      const dSw = await waitFor(async () => { const d = await detailsState(A); return d && d.remove ? d : null; }, 6000, 300);
      check("E23 (§2b): a swipe on the merged row opens the same sheet — both lines on their pickers — WITH Remove",
        swiped && !!dSw && dSw.parts.length === 2 && dSw.parts.every((x) => x.picker), JSON.stringify(dSw || await detailsState(A)));
      const rs = dSw && dSw.removeStyle;
      check("E23: the sheet's Remove wears the standard remove style — .modal-remove, red text, light-red outline, no fill, full width",
        !!rs && rs.std && rs.bg === "rgba(0, 0, 0, 0)" && rs.color === "rgb(224, 92, 92)" && rs.border === "rgb(232, 213, 213)" && rs.full, JSON.stringify(rs));
      const removed = await removeInDetails(A);
      const t3 = await waitFor(() => toastText(A), 3000, 150) || ""; // the toast first: it lasts 6 s
      const sheetGone = !(await detailsState(A));
      const rT0 = Date.now();
      const r3 = await waitFor(async () => { const s = await both(apH.id, apE.id); return !s.e && !s.h ? true : null; }, 10000, 400);
      if (r3 !== true) log(`E23 Remove: rows still on the server after ${Date.now() - rT0} ms: ${JSON.stringify(await both(apH.id, apE.id))}`);
      check(`E23: Remove takes the item off both lists in one tap, closes the sheet, and offers Undo ("${apH.name} removed")`, removed && r3 === true && sheetGone && t3 === `${apH.name} removed`, JSON.stringify({ removed, r3, sheetGone, t3 }));
      await toastUndo(A);
      const u3 = await waitFor(async () => { const s = await both(apH.id, apE.id); return s.h && s.e && s.h.quantity === 1 && s.e.quantity === 2 ? s : null; }, 10000, 400);
      check("E23: Undo after Remove puts both back with their numbers", !!u3, JSON.stringify(await both(apH.id, apE.id)));
      await sleep(2500);
      // a lone event row opens the same sheet: one line, the picker, Remove
      const openedS = await openDetails(A, apS.name);
      const dS = await waitFor(() => detailsState(A), 6000, 300);
      check(`E25: a tap on a lone event row opens the same sheet — one line "${name1}", "Added by Gwen", + Add's picker at 1, no Remove`,
        openedS && !!dS && dS.parts.length === 1 && dS.parts[0].list === name1 && dS.parts[0].by === "Added by Gwen" && dS.parts[0].picker && dS.parts[0].qty === 1 && !dS.remove, JSON.stringify(dS));
      await closeDetails(A); await sleep(600);
      const swipedS = await swipeRow(A, apS.name);
      const dSs = await waitFor(async () => { const d = await detailsState(A); return d && d.remove ? d : null; }, 6000, 300);
      check("E25 (§2b): a swipe on the lone event row opens it with Remove", swipedS && !!dSs && dSs.parts.length === 1, JSON.stringify(dSs || await detailsState(A)));
      await closeDetails(A); await sleep(600);
      const stillS = await rest("GET", `list_items?select=id&household_id=eq.${id1}&catalog_item_id=eq.${apS.id}&deleted_at=is.null`);
      check("E25 (§2b): closed without Remove (its line not at 0), the lone row stays", stillS.length === 1, JSON.stringify(stillS));
      // the event's own list: every row "Added by <first name>", for a host member (A) and the guest alike
      const a2First = firstOf(A2.me);
      const a2FullName = ((hostProfiles.find((x) => x.user_id === A2.me) || {}).full_name || "").trim();
      const firstOnly = (t) => !(a2FullName.includes(" ") && t.includes(`Added by ${a2FullName}`));   // never "Harness A2"
      await openPlaces(A); await clickButton(A, new RegExp(`^${name1.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`));
      await waitFor(async () => has(await headerLabel(A), name1) || null, 15000); await closePlaces(A);
      await go(A, "#/shop");
      const evA = await waitFor(async () => { const r = await rowsFull(A); return r.length >= 3 ? r : null; }, 12000, 500) || [];
      const byOf = (rows, n) => ((rows.find((x) => x.name === n) || {}).text || "");
      // Apples has two adders by now (Gwen's 2, and A's + in the details): A reads "Added by Gwen", never "you" (SPEC_calm_list L6).
      check(`E25: the event's own list, seen by a host member (A): "Added by Gwen" on the guest's rows (on Apples among its adders), "Added by ${a2First}" on A2's`,
        // A row's text runs into its "NEW" badge ("Added by GwenNEW"): a name ends at anything but a lowercase letter.
        /Added by [^·]*\bGwen(?![a-z])/.test(byOf(evA, apE.name)) && /Added by Gwen(?![a-z])/.test(byOf(evA, apS.name)) && new RegExp(`Added by ${a2First}(?![a-z0-9])`).test(byOf(evA, hItem.name)) && firstOnly(byOf(evA, hItem.name)),
        JSON.stringify({ apples: byOf(evA, apE.name), apple: byOf(evA, apS.name), a2: byOf(evA, hItem.name), rows: evA.length }));
      await go(guest.page, "#/shop");
      const evG = await waitFor(async () => { const r = await rowsFull(guest.page); return r.length >= 3 ? r : null; }, 12000, 500) || [];
      check(`E25: the same list, seen by the guest: "Added by ${a2First}" on A2's row (first name only), never "you"`,
        new RegExp(`Added by ${a2First}(?![a-z0-9])`).test(byOf(evG, hItem.name)) && firstOnly(byOf(evG, hItem.name)) && !evG.some((x) => /Added by [^·]*\byou(?![a-z])/.test(x.text)), JSON.stringify(evG.map((x) => x.text)));
      await openPlaces(A); await clickButton(A, new RegExp(`^${h.name}`, "i"));
      await waitFor(async () => (await headerLabel(A)).toLowerCase() === h.name.toLowerCase() || null, 15000); await closePlaces(A);
      // OFFLINE: a line's removal waits in the removal queue and replays once, on its own list (prompt c52f7c3)
      await go(A, "#/shop"); await pick(A, "All"); await sleep(1200);
      const apSrow = async () => (await rest("GET", `list_items?select=id,deleted_at,quantity&household_id=eq.${id1}&catalog_item_id=eq.${apS.id}`))[0] || null;
      await A.setOfflineMode(true); await sleep(800);
      await openDetails(A, apS.name); await waitFor(() => detailsState(A), 6000, 300);
      await stepDetails(A, "event", "One fewer"); await sleep(300);
      await closeDetails(A); await sleep(1500);
      const rq = await A.evaluate(() => Object.keys(localStorage).filter((k) => /^op_list_removals:/.test(k)).map((k) => Object.keys(JSON.parse(localStorage.getItem(k) || "{}")).length));
      const offRow = await apSrow();
      const offList = await rowsFull(A);
      check("E23 offline: a line's removal waits on this phone — one entry in the removal queue, the row off the List, still live on the server",
        rq.length === 1 && rq[0] === 1 && !!offRow && !offRow.deleted_at && !offList.some((x) => x.name === apS.name), JSON.stringify({ rq, offRow, onList: offList.some((x) => x.name === apS.name) }));
      await A.setOfflineMode(false);
      const landed = await waitFor(async () => { const r = await apSrow(); return r && r.deleted_at ? r : null; }, 30000, 1000);
      const rqAfter = await waitFor(async () => { const n = await A.evaluate(() => Object.keys(localStorage).filter((k) => /^op_list_removals:/.test(k)).length); return n === 0 ? true : null; }, 10000, 500);
      // replayed once: the guest puts it back, and it stays (no second replay takes it off again)
      await guest.rpc("adjust_list_item_quantity", { p_household_id: id1, p_catalog_item_id: apS.id, p_delta: 1 });
      await sleep(6000);
      const stays = await apSrow();
      check("E23 offline: back online, the removal lands once on the event's own list (its household_id); the queue empties; re-added by the guest, it stays",
        !!landed && rqAfter === true && !!stays && !stays.deleted_at, JSON.stringify({ landed: !!landed, rqAfter, stays }));
      // OFFLINE: a merged check is two queue entries (the house's check queue, the event queue), each replayed once
      await go(A, "#/shop"); await pick(A, "All"); await sleep(1200);
      const offFrom = new Date(Date.now() - 2000).toISOString();
      await A.setOfflineMode(true); await sleep(800);
      const tapOff = await tapRow(A, apH.name, name1);
      await sleep(4800);
      const qd = await A.evaluate(() => Object.keys(localStorage).filter((k) => /^op_(check_queue|event_checks):/.test(k)).map((k) => [k.split(":")[0], Object.keys(JSON.parse(localStorage.getItem(k) || "{}")).length]));
      const so = await both(apH.id, apE.id);
      check("E23 offline: the merged check waits as two entries — one in the house's check queue, one in the event queue — and neither is on the server yet",
        tapOff && qd.some(([k, n]) => k === "op_check_queue" && n === 1) && qd.some(([k, n]) => k === "op_event_checks" && n === 1) && so.h.status === "pending" && so.e.status === "pending",
        JSON.stringify({ tapOff, qd, so: [so.h && so.h.status, so.e && so.e.status] }));
      await A.setOfflineMode(false);
      const sb = await waitFor(async () => { const s = await both(apH.id, apE.id); return s.h?.status === "bought" && s.e?.status === "bought" ? s : null; }, 30000, 1000);
      await sleep(3000);
      const evs2 = sb ? await rest("GET", `list_item_events?select=list_item_id,household_id,event_type&list_item_id=in.(${sb.h.id},${sb.e.id})&event_type=eq.checked&created_at=gte.${encodeURIComponent(offFrom)}`) : [];
      check("E23 offline: back online, both rows land bought on their own household_id, each replayed exactly once (one checked event per row)",
        !!sb && sb.h.household_id === h.id && sb.e.household_id === id1 && evs2.filter((x) => x.list_item_id === sb.h.id).length === 1 && evs2.filter((x) => x.list_item_id === sb.e.id).length === 1,
        JSON.stringify({ sb, evs: evs2.map((x) => x.household_id === id1 ? "event" : "house") }));
      await clearList(h.id); await clearList(id1);
    }

    // ── E26 (prompt 81d72ec): the countdown card on the house's Home. The days are simulated by moving the event's dates
    // on the server (update_event_dates); the card reads this phone's calendar day. Home polish (prompt dc1e776 + its
    // addendum): no "at <host>"; the date and the status on lines of their own — "<Weekday, Month D>", then the state's
    // status and button (design review 2026-12-14): live rows "<n> thing(s) to get" + "Open list"; never started (no live
    // rows, no closed trip) "Ready to start the list?" + "Start the list" before it, "Anything you still need?" + "Add to
    // the list" while it runs; shopped (a closed trip) "All set · shopped <when>" + "Add to the list". The card above the
    // list card from 2 days out or when its list was never started, else below (decided when Home opens; each case
    // reloads). The states are set on the server: B soft-deletes the event's closed trips, C closes one yesterday. ──
    {
      const WK = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
      const MO = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
      const cardDay = (s) => { const [y, m, d] = s.split("-").map(Number); return `${WK[new Date(y, m - 1, d).getDay()]}, ${MO[m - 1]} ${d}`; };
      // Calm Home (on dev since 2026-12-23, SPEC_home_calm C6.3): the event is the "Coming up" section — one caps line
      // "IN 5 DAYS · MONDAY, DEC 28" (its first day; "DAY 2 OF 3" alone while it runs), the status, a text action
      // ("Open event list" for Open list), and the Shopping list always first. Same shape as the card's reading.
      const CALM = await A.evaluate(() => /:on$/.test(document.querySelector(".app-root")?.getAttribute("data-op-calm-home") || ""));
      log(`NOTE  E26 on ${CALM ? "calm Home (the Coming up section)" : "today's Home (the countdown card)"}`);
      const MO3 = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
      const calmDay = (s) => { const [y, m, d] = s.split("-").map(Number); return `${WK[new Date(y, m - 1, d).getDay()].toUpperCase()}, ${MO3[m - 1]} ${d}`; };
      const lineOf = (date, status) => [date, status].filter(Boolean).join(" | ");
      const openLabel = CALM ? "Open event list" : "Open list";
      const firstOrder = CALM ? "list first" : "event first";
      const ACT = ".op-event-card .deck-primary, .op-event-card .calm-link:not(.op-event-more)";
      const cardState = (p) => p.evaluate(() => {
        const c = document.querySelector(".op-event-card"); if (!c) return null;
        const t = (el) => (el ? el.innerText.replace(/\s+/g, " ").trim() : "");
        if (c.classList.contains("calm-sec")) {
          const caps = t(c.querySelector(".calm-caps")); const i = caps.indexOf(" · ");
          const secs = [...document.querySelectorAll(".home.calm .calm-sec")], l = document.querySelector(".home.calm .calm-list");
          return { calm: true, id: c.getAttribute("data-event-id"), countdown: i >= 0 ? caps.slice(0, i) : caps, name: t(c.querySelector(".calm-title")),
            line: [i >= 0 ? caps.slice(i + 3) : "", t(c.querySelector(".op-event-status"))].filter(Boolean).join(" | "), more: t(c.querySelector(".op-event-more")) || null,
            button: t(c.querySelector(".calm-link:not(.op-event-more)")), order: l ? (secs.indexOf(c) < secs.indexOf(l) ? "event first" : "list first") : "no list card" };
        }
        const decks = [...document.querySelectorAll(".home .deck")], l = document.querySelector(".home .home-list-card");
        return { id: c.getAttribute("data-event-id"), countdown: t(c.querySelector(".op-event-countdown")), name: t(c.querySelector(".deck-title")),
          line: [t(c.querySelector(".op-event-date")), t(c.querySelector(".op-event-status"))].filter(Boolean).join(" | "), more: t(c.querySelector(".op-event-more")) || null,
          button: t(c.querySelector(".deck-primary")), order: l ? (decks.indexOf(c) < decks.indexOf(l) ? "event first" : "list first") : "no list card" };
      });
      if ((await headerLabel(A)).toLowerCase() !== h.name.toLowerCase()) {
        await openPlaces(A); await clickButton(A, new RegExp(`^${h.name}`, "i"));
        await waitFor(async () => (await headerLabel(A)).toLowerCase() === h.name.toLowerCase() || null, 15000); await closePlaces(A);
      }
      await rpc("adjust_list_item_quantity", { p_household_id: id1, p_catalog_item_id: hItem.id, p_delta: 1 });
      const onList = (await rest("GET", `list_items?select=id&household_id=eq.${id1}&deleted_at=is.null&quantity=gt.0`)).length;
      const nLine = onList > 0 ? `${onList} thing${onList === 1 ? "" : "s"} to get` : "Ready to start the list?";
      const cases = [[15, 16, null], [14, 15, "In 2 weeks"], [5, 6, "In 5 days"], [1, 2, "Tomorrow"], [0, 2, "Today"], [-1, 1, "Day 2 of 3"], [-2, 0, "Day 3 of 3"], [0, 0, "Today"]];
      // the date line (Dan's phone check of cae9fa8): its first day before it and on a one-day event's day; "Through <last
      // day>" from a multi-day event's first day until the day before its last; "Last day today" on its last day
      const dateWant = (a, b) => (a > 0 || a === b ? cardDay(plus(a)) : b > 0 ? `Through ${cardDay(plus(b))}` : "Last day today");
      const seen = [];
      for (const [a, b, want] of cases) {
        const sA = plus(a), sB = plus(b);
        const res = await rpc("update_event_dates", { p_household_id: id1, p_starts_on: sA, p_ends_on: sB }).catch((e) => `refused: ${String(e.message || e).slice(0, 80)}`);
        await go(A, "#/home");
        const lineWant = CALM ? lineOf(want && /^Day /.test(want) ? "" : calmDay(sA), nLine) : `${dateWant(a, b)} | ${nLine}`;
        const orderWant = CALM ? "list first" : a <= 2 || onList === 0 ? "event first" : "list first";
        // wait for the countdown AND the count line: the card can show before its count reads the add (the first-run miss, 2026-12-13)
        const c = want ? await waitFor(async () => { const s = await cardState(A); return s && s.countdown.toLowerCase() === want.toLowerCase() && s.line === lineWant ? s : null; }, 12000, 500) || await cardState(A)
          : (await sleep(2500), await cardState(A));
        const ok = want ? !!c && c.id === id1 && c.name === name1 && c.countdown.toLowerCase() === want.toLowerCase() && c.line === lineWant && !c.more
          && c.button === (onList > 0 ? openLabel : "Start the list") && c.order === orderWant : !c;
        seen.push(ok);
        check(`E26: ${a} day${Math.abs(a) === 1 ? "" : "s"} to go (${sA} – ${sB}) → ${want ? `the card "${want}" · ${name1} · "${lineWant}" · ${orderWant}` : "no card yet (more than 14 days out)"}`, ok,
          JSON.stringify({ c, res: typeof res === "string" ? res : undefined }));
      }
      // whatever "Show on <host>'s list" says: Never still shows the card, its count read on its own
      await setCv("never");
      await rpc("update_event_dates", { p_household_id: id1, p_starts_on: plus(5), p_ends_on: plus(6) });
      await go(A, "#/home");
      const cN = await waitFor(async () => { const s = await cardState(A); return s && s.line.endsWith(nLine) ? s : null; }, 12000, 500) || await cardState(A);
      check(`E26: with "Show on ${h.name}'s list" set to Never the card still shows, "${nLine}"`, !!cN && cN.countdown.toLowerCase() === "in 5 days" && cN.line.endsWith(nLine), JSON.stringify(cN));
      await setCv("auto");
      // B, never started, 5 days out: "Ready to start the list?" + "Start the list", and the card above the list card.
      // (Wrap up from All closed the event's trip earlier in this walk: B needs none, so its closed trips are retired.)
      await rpc("adjust_list_item_quantity", { p_household_id: id1, p_catalog_item_id: hItem.id, p_delta: -1 });
      const leftOn = (await rest("GET", `list_items?select=id&household_id=eq.${id1}&deleted_at=is.null&quantity=gt.0`)).length;
      const retired = await rest("PATCH", `provision_cycles?household_id=eq.${id1}&closed_at=not.is.null&deleted_at=is.null`, { deleted_at: new Date().toISOString() }).catch((e) => `refused: ${String(e.message || e).slice(0, 80)}`);
      const closedLeft = (await rest("GET", `provision_cycles?select=id&household_id=eq.${id1}&closed_at=not.is.null&deleted_at=is.null`)).length;
      log(`NOTE  E26 B: ${Array.isArray(retired) ? retired.length : retired} closed trip(s) of ${name1} retired; ${closedLeft} left`);
      if (leftOn === 0 && closedLeft === 0) {
        // B while it runs (Today, 3 days long): "Anything you still need?" + "Add to the list"
        await rpc("update_event_dates", { p_household_id: id1, p_starts_on: plus(0), p_ends_on: plus(2) });
        await go(A, "#/home");
        const dWant = CALM ? lineOf(calmDay(plus(0)), "Anything you still need?") : `Through ${cardDay(plus(2))} | Anything you still need?`;
        const cD = await waitFor(async () => { const s = await cardState(A); return s && s.line === dWant ? s : null; }, 12000, 500) || await cardState(A);
        check(`E26 B during: its list never started, Today → "${dWant}", "Add to the list", the card above the list card`,
          !!cD && cD.line === dWant && cD.button === "Add to the list" && cD.order === firstOrder, JSON.stringify(cD));
        await rpc("update_event_dates", { p_household_id: id1, p_starts_on: plus(5), p_ends_on: plus(6) });
        await go(A, "#/home");
        const eWant = `${CALM ? calmDay(plus(5)) : cardDay(plus(5))} | Ready to start the list?`;
        const cE = await waitFor(async () => { const s = await cardState(A); return s && s.line === eWant ? s : null; }, 12000, 500) || await cardState(A);
        check(`E26 B before: its list never started, 5 days out → "${eWant}", "Start the list", the card above the list card`,
          !!cE && cE.line === eWant && cE.button === "Start the list" && cE.order === firstOrder, JSON.stringify(cE));
        // the order is frozen while Home stays on screen: a poll brings 1 thing, the copy follows, the cards don't move
        await rpc("adjust_list_item_quantity", { p_household_id: id1, p_catalog_item_id: hItem.id, p_delta: 1 });
        const fWant = `${CALM ? calmDay(plus(5)) : cardDay(plus(5))} | 1 thing to get`;
        const cF = await waitFor(async () => { const s = await cardState(A); return s && s.line === fWant ? s : null; }, 45000, 1000) || await cardState(A);
        check(`E26: Home stays open, a poll brings 1 thing → "${fWant}" and "Open list", the cards don't reorder (still the event first)`,
          !!cF && cF.line === fWant && cF.button === openLabel && cF.order === firstOrder, JSON.stringify(cF));
        await go(A, "#/home");
        const cG = await waitFor(async () => { const s = await cardState(A); return s && s.line === fWant ? s : null; }, 12000, 500) || await cardState(A);
        check("E26: … the next time Home opens, the new order: the list card first", !!cG && cG.order === "list first", JSON.stringify(cG));
        // C, shopped: its list empty and a trip closed yesterday, 5 days out → "All set · shopped yesterday" + "Add to the
        // list", and the card stays below the list card (a shopped list doesn't move up)
        await rpc("adjust_list_item_quantity", { p_household_id: id1, p_catalog_item_id: hItem.id, p_delta: -1 });
        const yest = new Date(); yest.setHours(12, 0, 0, 0); yest.setDate(yest.getDate() - 1);
        const before = new Date(yest.getTime() - 3600000);
        const made = await rest("POST", "provision_cycles", { household_id: id1, cycle_type: "planned", started_at: before.toISOString(), closed_at: yest.toISOString() })
          .catch((e) => `refused: ${String(e.message || e).slice(0, 80)}`);
        await go(A, "#/home");
        const cWant = CALM ? `${calmDay(plus(5))} | All set. Shopped yesterday.` : `${cardDay(plus(5))} | All set · shopped yesterday`;   // calm: the Shopping list section's words (Dan 2026-12-23)
        const cC = await waitFor(async () => { const s = await cardState(A); return s && s.line === cWant ? s : null; }, 12000, 500) || await cardState(A);
        check(`E26 C: its list shopped (a trip closed yesterday), 5 days out → "${cWant}", "Add to the list", the card below the list card`,
          !!cC && cC.line === cWant && cC.button === "Add to the list" && cC.order === "list first", JSON.stringify({ cC, made: typeof made === "string" ? made : undefined }));
        // "Add to the list" opens the add picker on the event's list (Dan 2026-12-14): from the house's Home, one tap
        // switches to the event and opens the picker; an item picked there lands on the event's list, never the house's
        const evQty = async () => ((await rest("GET", `list_items?select=quantity&household_id=eq.${id1}&catalog_item_id=eq.${hItem.id}&deleted_at=is.null`))[0] || {}).quantity || 0;
        const houseRows = async () => (await rest("GET", `list_items?select=id,quantity&household_id=eq.${h.id}&deleted_at=is.null&quantity=gt.0`)).map((r) => `${r.id}:${r.quantity}`).sort().join(",");
        const houseBefore = await houseRows();
        await A.evaluate((sel) => document.querySelector(sel)?.click(), ACT);
        const pk = await waitFor(async () => { const open = await A.evaluate(() => !!document.querySelector(".item-picker.open")); const hd = await headerLabel(A); return open && has(hd, name1) ? { open, hd, hash: await A.evaluate(() => location.hash) } : null; }, 15000, 500);
        check(`E26 C: "Add to the list" switches to ${name1} and opens the add picker on its list`, !!pk && /#\/(list|shop)/.test(pk.hash),
          JSON.stringify(pk || { open: await A.evaluate(() => !!document.querySelector(".item-picker.open")), header: await headerLabel(A), hash: await A.evaluate(() => location.hash) }));
        if (pk) {
          await sleep(1500);   // the event's catalog loads under the open picker
          await A.type('.item-picker.open input[name="list-pick-search"]', hItem.name).catch(() => {}); await sleep(1200);
          const tapped = await A.evaluate((n) => { const row = [...document.querySelectorAll(".item-picker.open .pick-row")].find((r) => (r.querySelector(".pick-name")?.innerText || "").replace(/^★\s*/, "").replace(/, on the list$/, "").trim() === n); (row?.querySelector(".pick-hit") || row)?.click(); return !!row; }, hItem.name);
          const q = await waitFor(async () => { const v = await evQty(); return v >= 1 ? v : null; }, 10000, 400);
          const houseAfter = await houseRows();
          check(`E26 C: … ${hItem.name} picked there lands on ${name1}'s list (×1), the house's list unchanged`, tapped && q === 1 && houseAfter === houseBefore,
            JSON.stringify({ tapped, q, houseSame: houseAfter === houseBefore }));
          await A.evaluate(() => document.querySelector(".item-picker.open .item-search-done")?.click()); await sleep(900);
        }
        await openPlaces(A); await clickButton(A, new RegExp(`^${h.name}`, "i"));
        await waitFor(async () => (await headerLabel(A)).toLowerCase() === h.name.toLowerCase() || null, 15000); await closePlaces(A);
        await go(A, "#/home");
        const qNow = await evQty();
        if (qNow !== 1) await rpc("adjust_list_item_quantity", { p_household_id: id1, p_catalog_item_id: hItem.id, p_delta: 1 - qNow });   // ×1 for the tap below
      } else {
        log(`SKIP  E26 empty-list cases: ${leftOn} other row(s) on ${name1}'s list, ${closedLeft} closed trip(s) left`);
        await rpc("adjust_list_item_quantity", { p_household_id: id1, p_catalog_item_id: hItem.id, p_delta: 1 });
      }
      // the card's tap opens the event's list
      await A.evaluate((sel) => document.querySelector(sel)?.click(), ACT);
      const opened = await waitFor(async () => (has(await headerLabel(A), name1) && /#\/(list|shop)/.test(await A.evaluate(() => location.hash))) || null, 15000, 500);
      check(`E26: a tap on the card opens ${name1}'s list`, !!opened, JSON.stringify({ header: await headerLabel(A), hash: await A.evaluate(() => location.hash) }));
      await openPlaces(A); await clickButton(A, new RegExp(`^${h.name}`, "i"));
      await waitFor(async () => (await headerLabel(A)).toLowerCase() === h.name.toLowerCase() || null, 15000); await closePlaces(A);
      await rpc("adjust_list_item_quantity", { p_household_id: id1, p_catalog_item_id: hItem.id, p_delta: -1 });
      await rpc("update_event_dates", { p_household_id: id1, p_starts_on: s1, p_ends_on: e1 });
    }

    // ── Staples follow the Places selection (E16) ──
    await rest("POST", "household_staples", { household_id: h.id, catalog_item_id: hStaple.id });
    await rest("POST", "household_staples", { household_id: id1, catalog_item_id: eStaple.id });
    await go(A, "#/shop");
    await pick(A, "All"); await sleep(1500);
    const stH = await staplesShown(A);
    check(`Staples: at the house (list on All) → the house's (${hStaple.name}), not the event's`, stH.includes(hStaple.name) && !stH.includes(eStaple.name), JSON.stringify(stH.slice(0, 12)));
    await openPlaces(A);
    await clickButton(A, new RegExp(`^${name1.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`));
    await waitFor(async () => has(await headerLabel(A), name1) || null, 15000);
    await closePlaces(A);
    await sleep(2500);
    const stE = await staplesShown(A);
    check(`Staples: the event selected → the event's (${eStaple.name}), not the house's`, stE.includes(eStaple.name) && !stE.includes(hStaple.name), JSON.stringify(stE.slice(0, 12)));

    // ── E19: attach a host to a standalone event, then detach ──
    const name2 = `${tag} Picnic`;
    const id2 = await rpc("create_event", { p_name: name2, p_starts_on: plus(5), p_ends_on: plus(5) });
    events.push(id2);
    check("E19: a standalone event; A2 is not aboard", !(await A2.rpc("get_my_households", {})).some((x) => x.household_id === id2));
    await go(A);
    await openPlaces(A);
    await clickButton(A, new RegExp(`^${name2}`));
    await waitFor(async () => has(await headerLabel(A), name2) || null, 15000);
    await clickButton(A, new RegExp(`^${name2}`));   // the open event's row opens Edit event
    const hb0 = await waitFor(() => hostedBy(A), 8000);
    check("E19: Edit event shows Hosted by: No one", !!hb0 && hb0.shown === "No one" && hb0.options.includes(h.name), JSON.stringify(hb0));
    await setHostedBy(A, h.id); await sleep(300);
    const line1 = await confirmLine(A);
    check(`E19: attaching asks first: "Everyone in ${h.name} will be aboard ${name2}."`, line1 === `Everyone in ${h.name} will be aboard ${name2}.`, line1);
    delete answers.set_event_host;
    await clickButton(A, /^Confirm$/);
    const sh1 = await waitFor(async () => answers.set_event_host, 10000);
    check("E19: Confirm calls set_event_host(event, house)", !!sh1 && sh1.ok && sh1.args.p_event === id2 && sh1.args.p_host === h.id, JSON.stringify(sh1 && { ok: sh1.ok, args: sh1.args }));
    const a2gh2 = await A2.rpc("get_my_households", {});
    check("E19: attached — A2 is aboard via the host", a2gh2.some((x) => x.household_id === id2 && x.role === "via_host"), JSON.stringify(a2gh2.map((x) => [x.name, x.role])));
    const a2t2 = await waitFor(async () => { const t = await a2Places(A2.page); return has(t, name2) ? t : null; }, 70000, 3000);   // checkPresence polls every 30 s
    check("E19: A2's own app lists the event on its next poll (no reload)", !!a2t2);
    await sleep(500);
    const hb1 = await waitFor(async () => { const v = await hostedBy(A); return v && v.shown === h.name ? v : null; }, 8000);
    check(`E19: Hosted by now reads ${h.name}`, !!hb1, JSON.stringify(await hostedBy(A)));
    await setHostedBy(A, ""); await sleep(300);
    const line2 = await confirmLine(A);
    check(`E19: detaching asks first: "${h.name}'s members will leave ${name2} unless they were invited as guests."`, line2 === `${h.name}'s members will leave ${name2} unless they were invited as guests.`, line2);
    delete answers.set_event_host;
    await clickButton(A, /^Confirm$/);
    const sh2 = await waitFor(async () => answers.set_event_host, 10000);
    check("E19: Confirm calls set_event_host(event, null)", !!sh2 && sh2.ok && sh2.args.p_host === null, JSON.stringify(sh2 && sh2.args));
    check("E19: detached — A2 is no longer aboard (server)", !(await A2.rpc("get_my_households", {})).some((x) => x.household_id === id2));
    log(`NOTE  A2's page visibility: ${await A2.page.evaluate(() => document.visibilityState).catch(() => "?")}`);
    const a2gone = await waitFor(async () => { const t = await a2Places(A2.page); return !has(t, name2) ? true : null; }, 70000, 3000);   // checkPresence polls every 30 s
    let a2ctx = "";
    if (!a2gone) { const t = await a2Places(A2.page).catch(() => ""); const i = t.toLowerCase().indexOf(name2.toLowerCase()); a2ctx = `${await headerLabel(A2.page)} || ${t.slice(Math.max(0, i - 160), i + 80)}`; }
    check("E19: detached — the event leaves A2's app on its next poll (no reload)", !!a2gone, a2ctx);
    if (!a2gone) log(`NOTE  A2 network (refusals and households reads): ${A2.net.slice(-14).join(" · ")}`);
    // a host member invited as a guest stays through attach + detach
    const code2 = await mintInvite(rest, id2, meA);
    await A2.rpc("join_household", { p_invite_code: code2 });
    await rpc("set_event_host", { p_event: id2, p_host: h.id });
    await rpc("set_event_host", { p_event: id2, p_host: null });
    const a2still = await A2.rest("GET", `household_members?select=id&household_id=eq.${id2}&user_id=eq.${A2.me}&deleted_at=is.null`);
    check("E19: A2, also invited as a guest, stays aboard after attach + detach", a2still.length === 1 && (await A2.rpc("get_my_households", {})).some((x) => x.household_id === id2 && x.role !== "via_host"));

    // ── 095 (Part 3, Cassy's case): inside a standalone event everyone is first name only. The fresh guest joins
    // name2, where A (its creator) and A2 (a guest) are aboard; the guest shares no home with either ──
    if (guest) {
      const code3 = await mintInvite(rest, id2, meA);
      await guest.rpc("join_household", { p_invite_code: code3 });
      const G = guest.page;
      const gb = [];
      const onRes = async (r) => { if (/\/rest\/v1\//.test(r.url())) { try { gb.push(await r.text()); } catch (e) { /* streamed */ } } };
      G.on("response", onRes);
      await go(G);
      await openPlaces(G);
      await clickButton(G, new RegExp(`^${name2}`, "i"));
      const gOn2 = await waitFor(async () => has(await headerLabel(G), name2) || null, 20000, 500);
      await sleep(2500);
      await openPlaces(G);
      await sleep(1500);
      const dom3 = await G.evaluate(() => document.body.innerText);
      const prof3 = await guest.rpc("get_household_member_profiles", { p_household_id: id2 });
      G.off("response", onRes);
      await closePlaces(G);
      const others3 = prof3.filter((x) => x.user_id !== guest.me);
      const leaked3 = hostEmails.filter((e) => dom3.includes(e) || gb.some((b) => b.includes(e)));
      check(`095: a guest in a standalone event with two others (A, A2; no home shared) sees each first name only — no email, no clerk id in the answer; no member email in the DOM or any of the ${gb.length} responses`,
        !!gOn2 && others3.length === 2 && others3.every((x) => !x.email && !x.clerk_id && !/\s/.test(x.full_name || "")) && leaked3.length === 0 && gb.length > 0,
        JSON.stringify({ on: !!gOn2, others: others3.map((x) => ({ e: !!x.email, c: !!x.clerk_id, n: x.full_name })), leaked: leaked3.length }));
      // the control: A and A2 share Harness A, so they still see each other whole there
      const aSees = (await rpc("get_household_member_profiles", { p_household_id: id2 })).find((x) => x.user_id === A2.me);
      check("095: A and A2, who share a home, still see each other whole in the same event", !!aSees && !!aSees.email && !!aSees.clerk_id, JSON.stringify(aSees && { e: !!aSees.email, c: !!aSees.clerk_id }));
    }

    // ── Part 4 (2026-12-06): A2 removed from the place it has OPEN (the house) switches within one presence cycle,
    // with no hold — the refused list read (42501) runs the presence check at once — and loses the household event ──
    await go(A2.page);
    await openPlaces(A2.page);
    await clickButton(A2.page, new RegExp(`^${h.name}`, "i"));
    const a2OnHouse = await waitFor(async () => (await headerLabel(A2.page)).toLowerCase() === h.name.toLowerCase() || null, 15000);
    await closePlaces(A2.page);
    await sleep(2500);
    const netMark = A2.net.length;
    const removedAt = Date.now();
    await rpc("remove_member", { p_household_id: h.id, p_user_id: A2.me });
    a2RemovedFromHouse = true;
    check("removed from the house: get_my_households drops the house and the household event for A2 (server)", !(await A2.rpc("get_my_households", {})).some((x) => x.household_id === id1 || x.household_id === h.id));
    const a2Switched = await waitFor(async () => {
      const label = (await headerLabel(A2.page).catch(() => "")).toLowerCase();
      const notice = await A2.page.evaluate(() => /No longer a member of/.test(document.body.innerText)).catch(() => false);
      return label && label !== h.name.toLowerCase() ? { label, notice, s: Math.round((Date.now() - removedAt) / 100) / 10 } : null;
    }, 45000, 500);
    const refusals = A2.net.slice(netMark).filter((x) => / 403 /.test(x));
    check(`removed from the open place: A2 switches within one presence cycle (30 s) — "No longer a member of ${h.name}", no hold`,
      !!a2OnHouse && !!a2Switched && a2Switched.s < 30 && a2Switched.notice,
      JSON.stringify({ onHouse: !!a2OnHouse, switched: a2Switched, refusals: refusals.length, net: A2.net.slice(netMark, netMark + 6) }));
    log(`NOTE  A2 switched ${a2Switched ? a2Switched.s + " s" : "—"} after the removal (the presence poll alone: up to 30 s, and a hold skipped it); refused reads before the switch: ${refusals.length}`);
    // no hold: A2's list reads answer (200) on the place it landed on, within a few ticks
    let listOks = 0;
    const onList = (r) => { if (/\/rpc\/get_list_items_for_households?\b/.test(r.url()) && r.status() === 200) listOks += 1; };
    A2.page.on("response", onList);
    await sleep(6000);
    A2.page.off("response", onList);
    const listOk = listOks > 0;
    const a2lost = await waitFor(async () => { const t = await a2Places(A2.page).catch(() => ""); return t && !has(t, name1) ? true : null; }, 20000, 2000);
    let lostCtx = "";
    if (!a2lost) { const t = await a2Places(A2.page).catch(() => ""); const i = t.toLowerCase().indexOf(name1.toLowerCase()); lostCtx = `${await headerLabel(A2.page)} || ${t.slice(Math.max(0, i - 120), i + 60)} || ${A2.net.slice(-8).join(" · ")}`; }
    check("removed from the house: the household event leaves A2's app with it, and its list reads answer again (no hold)", !!a2lost && listOk, `${lostCtx} list 200s in 6 s: ${listOks}`);
    // ── Part 2 (prompt d02c541): the member list catches up, with no switch or reload ──
    // the count is the members sheet's heading since the header dropped it (prompt 81d72ec): Places opened when it isn't
    const aboardN = async (p) => {
      if (!(await p.$(".op-members-head"))) await openPlaces(p).catch(() => {});
      return p.evaluate(() => { const m = /(\d+) aboard/i.exec(document.querySelector(".op-members-head")?.innerText || ""); return m ? Number(m[1]) : null; });
    };
    const addedByOf = (p, itemName) => p.evaluate((n) => {
      const r = [...document.querySelectorAll(".list-item")].find((x) => (x.querySelector(".li-name")?.childNodes[0]?.textContent || "").trim() === n);
      if (!r) return null;
      const m = /Added by ([^\n·]+)/.exec(r.innerText);
      return m ? m[1].trim() : "";
    }, itemName);
    const a2First = firstOf(A2.me) || "Harness";
    const pool = await rest("GET", "catalog_items?select=id,name&is_global=eq.true&deleted_at=is.null&order=name&offset=12&limit=3");
    const name3 = `${tag} Golf`;
    const id3 = await rpc("create_event", { p_name: name3, p_starts_on: plus(40), p_ends_on: plus(41) });
    events.push(id3);
    await go(A, "#/shop");
    await openPlaces(A);
    await clickButton(A, new RegExp(`^${name3}`));
    await waitFor(async () => has(await headerLabel(A), name3) || null, 15000);
    await closePlaces(A).catch(() => {});
    await go(A, "#/shop");
    // the tick cost while nobody joins: list polls only — no member or contributor-name reads
    const quiet = { list: 0, members: 0, names: 0, households: 0 };
    const onQuiet = (req) => { const u = req.url();
      if (/rpc\/get_list_items_for_households?\b/.test(u)) quiet.list += 1;
      else if (/rpc\/get_household_member_profiles/.test(u)) quiet.members += 1;
      else if (/rpc\/get_contributor_names/.test(u)) quiet.names += 1;
      else if (/rpc\/get_my_households/.test(u)) quiet.households += 1; };
    A.on("request", onQuiet);
    await sleep(10000);
    A.off("request", onQuiet);
    const before3 = await aboardN(A);
    check("member catch-up: while nobody joins, the tick is the list poll alone (no member or contributor-name reads in 10 s)", quiet.list >= 3 && quiet.members === 0 && quiet.names === 0 && before3 === 1, JSON.stringify({ quiet, aboard: before3 }));
    // a second account joins the event A has open, and adds an item
    await A2.rpc("join_household", { p_invite_code: await mintInvite(rest, id3, meA) });
    await A2.rpc("adjust_list_item_quantity", { p_household_id: id3, p_catalog_item_id: pool[0].id, p_delta: 1 });
    let t0 = Date.now();
    const caught = await waitFor(async () => { const n = await aboardN(A); const ab = await addedByOf(A, pool[0].name); return n === 2 && ab && ab.startsWith(a2First) ? { n, ab, s: Math.round((Date.now() - t0) / 100) / 10 } : null; }, 25000, 500);
    check(`member catch-up (event): A2 joins ${name3} while A has it open and adds ${pool[0].name} — A reads "2 aboard" and "Added by ${a2First}…" with no switch or reload`,
      !!caught, JSON.stringify(caught || { aboard: await aboardN(A), addedBy: await addedByOf(A, pool[0].name) }));
    if (caught) log(`NOTE  the join reached A in ${caught.s} s (trigger: a list poll named a contributor A didn't know)`);
    // the member who added it leaves: still named, first name only, never "someone who left"
    await A.bringToFront();   // the presence read is a 30 s timer: a background tab's runs as slowly as once a minute
    const leaveNet = [];
    const onLeaveNet = async (r) => { const u = r.url(); if (/rpc\/(get_my_households|get_household_member_profiles|get_contributor_names)/.test(u)) {
      let extra = ""; if (/get_my_households/.test(u)) { try { const j = await r.json(); extra = String((j.find((x) => x.household_id === id3) || {}).member_count); } catch (e) { extra = "?"; } }
      leaveNet.push(`${Math.round((Date.now() - t0) / 1000)}s ${u.split("/rpc/")[1].split("?")[0]} ${r.status()} ${extra}`); } };
    A.on("response", onLeaveNet);
    await A2.rpc("leave_household", { p_household_id: id3 });
    t0 = Date.now();
    // the row stays named throughout (by profile until the members refresh, then by get_contributor_names)
    let unnamedSeen = false;
    const leftNamed = await waitFor(async () => { const n = await aboardN(A); const ab = await addedByOf(A, pool[0].name); if (ab && /someone who left/.test(ab)) unnamedSeen = true;
      return n === 1 && ab === a2First ? { n, ab, s: Math.round((Date.now() - t0) / 100) / 10 } : null; }, 70000, 1000);
    check(`member catch-up: A2 leaves — A reads "1 aboard" and still "Added by ${a2First}" (first name, from get_contributor_names), not "someone who left"`,
      !!leftNamed && !unnamedSeen, JSON.stringify(leftNamed || { aboard: await aboardN(A), addedBy: await addedByOf(A, pool[0].name), unnamedSeen, net: leaveNet.slice(0, 12) }));
    A.off("response", onLeaveNet);
    if (leftNamed) log(`NOTE  the leave reached A in ${leftNamed.s} s (trigger: the presence read's member_count)`);
    // the same join-and-add on a home: A2, removed from the house above, comes back by invite while A has the house open
    await openPlaces(A);
    await clickButton(A, new RegExp(`^${h.name}`, "i"));
    await waitFor(async () => (await headerLabel(A)).toLowerCase() === h.name.toLowerCase() || null, 15000);
    await closePlaces(A).catch(() => {});
    await go(A, "#/shop");
    await sleep(3000);
    await A2.rpc("join_household", { p_invite_code: await mintInvite(rest, h.id, meA) });
    a2RemovedFromHouse = false;
    await A2.rpc("adjust_list_item_quantity", { p_household_id: h.id, p_catalog_item_id: pool[1].id, p_delta: 1 });
    t0 = Date.now();
    // a home's header carries no "N aboard": the row's Added by, then the Places member list
    const caughtH = await waitFor(async () => { const ab = await addedByOf(A, pool[1].name); return ab && ab.startsWith(a2First) ? { ab, s: Math.round((Date.now() - t0) / 100) / 10 } : null; }, 25000, 500);
    await openPlaces(A);
    await sleep(800);
    const a2Full = (await rpc("get_household_member_profiles", { p_household_id: h.id })).find((x) => x.user_id === A2.me)?.full_name || "";
    const listedH = await A.evaluate((n) => !!n && document.body.innerText.includes(n), a2Full);
    await closePlaces(A).catch(() => {});
    check(`member catch-up (home): A2 rejoins ${h.name} while A has it open and adds ${pool[1].name} — A's row reads "Added by ${a2First}…" and Places lists A2, with no switch or reload`,
      !!caughtH && listedH, JSON.stringify({ caughtH, listedH, a2Full: !!a2Full }));
    await rpc("adjust_list_item_quantity", { p_household_id: h.id, p_catalog_item_id: pool[1].id, p_delta: -1 }).catch(() => {});
    // a refused combined read is expected once per change (the households list is behind); it must not hold the polls,
    // which the two "next poll" checks above prove. Logged for the report.
    log(`NOTE  A2's refused combined reads through the detach and the removal: ${A2.net.filter((x) => / 403 rpc\/get_list_items_for_households/.test(x)).length}`);
  } catch (e) {
    check("the walk ran to its end", false, e.message.split("\n")[0]);
  } finally {
    try {
      // A2 back in the house (by invite, as the app joins), out of every event; the guest out; events deleted
      if (A2) {
        if (a2RemovedFromHouse) {
          const back = await mintInvite(rest, h.id, meA);
          await A2.rpc("join_household", { p_invite_code: back }).catch((e) => log(`NOTE  rejoin: ${e.message.split("\n")[0]}`));
        }
        for (const id of events) await rpc("remove_member", { p_household_id: id, p_user_id: A2.me }).catch(() => {});
      }
      if (guest && guest.me) for (const id of events) await rpc("remove_member", { p_household_id: id, p_user_id: guest.me }).catch(() => {});
      for (const id of events) await rpc("delete_household", { p_household_id: id }).catch((e) => log(`NOTE  delete_household: ${e.message.split("\n")[0]}`));
      let clerkGone = "no guest";
      if (guest) clerkGone = await guest.page.evaluate(async () => { try { await window.Clerk.user.delete(); return "deleted"; } catch (e) { return "kept"; } }).catch(() => "kept");
      const placesA = await rpc("get_my_households", {});
      const a2In = A2 ? (await rest("GET", `household_members?select=user_id&household_id=eq.${h.id}&user_id=eq.${A2.me}&deleted_at=is.null`)).length : 1;
      const a2After = A2 ? await A2.rpc("get_my_households", {}) : [];
      check("clean-up: the events deleted; A's places are the house alone; A2 back in the house and in no event",
        placesA.length === 1 && placesA[0].household_id === h.id && a2In === 1 && !a2After.some((x) => events.includes(x.household_id)),
        JSON.stringify({ placesA: placesA.map((x) => x.name), a2In, a2: a2After.map((x) => x.name) }));
      log(`clean-up: ${events.length} event(s) deleted · the fresh Clerk user ${clerkGone}`);
      if (A2) { await A2.page.goto(`${BASE}#/home`).catch(() => {}); await sleep(1500); await A2.close().catch(() => {}); }
      if (guest) await guest.ctx.close().catch(() => {});
    } catch (e) {
      check("clean-up", false, e.message.split("\n")[0]);
    }
    await A.goto("about:blank").catch(() => {});
    browser.disconnect();
    log(`${pass}/${total} ${pass === total ? "PASS" : "FAIL"}`);
    process.exitCode = pass === total ? 0 : 1;
  }
})().catch((e) => { log(`FAIL household-events-walk: ${e.message.split("\n")[0]}`); log(`${pass}/${total + 1} FAIL`); process.exit(1); });
