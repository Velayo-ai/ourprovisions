// event-delete-walk.js — an event deleted under an open Edit event sheet (Dan 2026-12-16: Test Dan deleted Test2 while
// DH had its Edit sheet open; DH's app fell back to another place and the sheet re-targeted to it — "Edit place", that
// place's creator line and Delete place, with "Test2" still in the name field — and the notice read "No longer a member
// of Madbury_Dev"). Events build only (it refuses any other), worker 1: it needs the pair (walkmap needsPair).
//   A = the worker's pool user (OP_HOUSE / OP_USER), A2 = the pair (a second member of the house, its own Chrome).
//   A2 creates a household event hosted by the house (A aboard through the host, no invite; A2 is its creator).
//   A opens the event and its Edit event sheet (the name field holds the event's name).
//   A2 deletes the event (delete_household, the creator's own call — what the app's Delete event sends).
//   A, no reload: the sheet closes (no Edit sheet of any kind is left open, never one re-targeted to the fallback
//   place); the notice names the event ("<event> was deleted by <A2's first name>."), never "No longer a member of";
//   every place A keeps is unchanged by database read-back (name, photo, wordmark, not deleted).
// It never presses Save or Delete: on a broken build those would write to the fallback place.
// Clean-up, always: the event deleted if it is still there (A2), read back.
const lib = require("../lib");
const houses = require("../houses");
const path = require("path");
const { restFor } = require("../local/rest");
const { log, sleep, connect, firstPage, applyView } = lib;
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
const headerLabel = (p) => p.evaluate(() => (document.querySelector('button[aria-label="Manage place"]')?.innerText || "").replace(/\s+/g, " ").trim());
const clickButton = (p, re) => p.evaluate((src) => {
  const re = new RegExp(src);
  const b = [...document.querySelectorAll("button")].find((x) => x.offsetParent && re.test(x.innerText.replace(/\s+/g, " ").trim()));
  if (b) b.click();
  return !!b;
}, re.source);
const openPlaces = async (p) => {
  await p.waitForSelector('button[aria-label="Manage place"]', { visible: true, timeout: 30000 });
  await p.evaluate(() => document.querySelector('button[aria-label="Manage place"]').click());
  return waitFor(() => p.evaluate(() => /YOUR PLACES/i.test(document.body.innerText)), 8000);
};
const go = async (p) => {
  await p.goto(`${BASE}?evd=${Date.now()}#/home`, { waitUntil: "networkidle2" });
  await p.waitForFunction(() => window.Clerk && window.Clerk.user, { timeout: 30000 });
  await p.waitForSelector('button[aria-label="Manage place"]', { visible: true, timeout: 30000 });
  await sleep(1500);
};
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// The Edit place / Edit event sheet as it stands: its title, the name field, the creator line, the Delete button.
// Found by its title (the sheet carries no test hook on older builds).
const editSheet = (p) => p.evaluate(() => {
  const title = [...document.querySelectorAll("div")].find((d) => d.offsetParent && d.children.length === 0 && /^Edit (event|place)$/.test(d.textContent.trim()));
  if (!title) return null;
  const sheet = title.parentElement.parentElement;
  const input = sheet.querySelector("input:not([type=file]):not([type=date])");
  const del = [...sheet.querySelectorAll("button")].find((b) => /^Delete (event|place)/.test(b.innerText.trim()));
  return { title: title.textContent.trim(), name: input ? input.value : null, creator: (sheet.querySelector(".op-created-by")?.innerText || "").trim() || null, del: del ? del.innerText.trim() : null };
});
// The app-level notice (the system message): the smallest visible element whose whole text is the loss line — never
// a regex over the page (the first run caught the Plan board's text behind it).
const notice = (p) => p.evaluate(() => {
  const re = /^(No longer a member of .+\.|.+ was deleted(?: by .+)?\.)$/;
  const hits = [...document.querySelectorAll("div")].filter((d) => d.offsetParent && re.test(d.innerText.replace(/\s+/g, " ").trim()))
    .map((d) => d.innerText.replace(/\s+/g, " ").trim());
  return hits.length ? hits.sort((a, b) => a.length - b.length)[0] : null;
});

async function pairPage(h) {
  if (!process.env.OP_PAIR_PORT || !process.env.OP_PAIR_USER) throw new Error("event-delete-walk needs the worker's pair (OP_PAIR_PORT / OP_PAIR_USER): run it on worker 1");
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

(async () => {
  const h = houses.current();
  if (!h || !h.id || !process.env.OP_USER) throw new Error(`OP_HOUSE / OP_USER must name a pool house and its user (got ${process.env.OP_HOUSE} / ${process.env.OP_USER})`);
  const tag = `EVD ${Date.now().toString(36)}`;
  const browser = await connect();
  const A = await firstPage(browser);
  await applyView(A);
  await go(A);
  const marker = await A.evaluate(() => document.querySelector(".app-root")?.getAttribute("data-op-events"));
  if (marker !== "op-events:on") throw new Error(`not an events build (data-op-events = ${marker}) — event-delete-walk is flag-on only`);
  const { rest, rpc } = restFor(A);
  let A2 = null, eventId = null;
  try {
    A2 = await pairPage(h);
    // leftovers from a crashed run: events the pair owns named by this walk's tag ("EVD <base36> …"), nothing else
    for (const x of ((await A2.rpc("get_my_households", {})) || []).filter((x) => x.kind === "event" && /^EVD [0-9a-z]{6,} /.test(x.name || ""))) {
      await A2.rpc("delete_household", { p_household_id: x.household_id }).then(() => log(`NOTE  a leftover walk event deleted before the walk: ${x.name}`), (e) => log(`NOTE  leftover ${x.name} not deleted: ${e.message.split("\n")[0]}`));
    }
    const profiles = await rpc("get_household_member_profiles", { p_household_id: h.id });
    const a2First = ((profiles.find((x) => x.user_id === A2.me)?.full_name || "").trim().split(/\s+/)[0]) || null;
    check("setup: the house has A and the pair A2 (A2 has a first name)", profiles.some((x) => x.user_id === A2.me) && !!a2First, JSON.stringify(profiles.map((x) => x.user_id === A2.me)));

    // A2 creates a household event hosted by the house: A is aboard through the host, A2 is its creator
    const evName = `${tag} Party`;
    eventId = await A2.rpc("create_event", { p_name: evName, p_starts_on: plus(6), p_ends_on: plus(7), p_host_household_id: h.id });
    if (eventId && typeof eventId === "object") eventId = eventId.household_id || eventId.id || eventId.create_event || null;
    const mine = await rpc("get_my_households", {});
    const evRow = mine.find((x) => x.household_id === eventId);
    check("setup: A2's event, hosted by the house, is in A's places (aboard through the host)", !!evRow && evRow.kind === "event" && evRow.host_household_id === h.id, JSON.stringify(evRow || mine.map((x) => x.name)));

    // every place A keeps, read back before (the fallback must come out unchanged)
    const keepIds = mine.filter((x) => x.household_id !== eventId).map((x) => x.household_id);
    const readKeep = async () => rest("GET", `households?select=id,name,photo_path,banner_wordmark,deleted_at&id=in.(${keepIds.join(",")})&order=id`);
    const before = await readKeep();
    check(`setup: A's other places read back (${before.map((x) => x.name).join(", ")})`, before.length === keepIds.length && before.length >= 1, JSON.stringify(before));

    // A opens the event, then its Edit event sheet
    await go(A);
    await openPlaces(A);
    await clickButton(A, new RegExp(`^${esc(evName)}`));
    await waitFor(async () => (await headerLabel(A)).toLowerCase().includes(evName.toLowerCase()) || null, 15000);
    await clickButton(A, new RegExp(`^${esc(evName)}`));   // the open event's row opens Edit event
    const s0 = await waitFor(() => editSheet(A), 8000);
    check(`A: Edit event is open on the event (the name field reads "${evName}")`, !!s0 && s0.title === "Edit event" && s0.name === evName, JSON.stringify(s0));

    // A2 (its creator) deletes it
    await A2.rpc("delete_household", { p_household_id: eventId });
    const gone = await A2.rest("GET", `households?select=id&id=eq.${eventId}`).catch(() => []);
    check("A2 deleted the event (the row no longer reads)", Array.isArray(gone) && gone.length === 0, JSON.stringify(gone));
    const deletedId = eventId; eventId = null;

    // A, no reload: the sheet closes, never re-targeted to the fallback place; the notice names the event
    await A.bringToFront().catch(() => {});   // a hidden page's timers are throttled (the 30 s households poll with them)
    const t0 = Date.now();
    const moved = await waitFor(async () => (!(await headerLabel(A)).toLowerCase().includes(evName.toLowerCase())) || null, 60000, 250);
    log(`NOTE  A's app left the event after ${((Date.now() - t0) / 1000).toFixed(1)} s (header "${await headerLabel(A)}")`);
    await sleep(1200);
    const s1 = await editSheet(A);
    const said = await waitFor(() => notice(A), 5000);
    log(`NOTE  the notice: ${said == null ? "(none)" : JSON.stringify(said)}`);
    check("A: the app left the deleted event (the poll or the refusal)", !!moved, await headerLabel(A));
    check("A: the Edit sheet closed — no Edit place / Edit event sheet left open, the draft gone", s1 === null, JSON.stringify(s1));
    check(`A: the notice reads "${evName} was deleted by ${a2First}."`, said === `${evName} was deleted by ${a2First}.`, JSON.stringify(said));
    check("A: no \"No longer a member of\" notice", !/No longer a member of/.test((await A.evaluate(() => document.body.innerText)).replace(/\s+/g, " ")));
    const after = await readKeep();
    check("database: every place A keeps is unchanged (name, photo, wordmark, not deleted)", JSON.stringify(after) === JSON.stringify(before), JSON.stringify({ before, after }));
    const ev = (await rpc("get_my_households", {})).find((x) => x.household_id === deletedId);
    check("database: the event is gone from A's places", !ev);
  } finally {
    if (eventId && A2) await A2.rpc("delete_household", { p_household_id: eventId }).then(() => log("NOTE  clean-up: the event deleted"), (e) => log(`NOTE  clean-up delete_household: ${e.message.split("\n")[0]}`));
    if (A2) {
      const left = ((await A2.rpc("get_my_households", {}).catch(() => [])) || []).filter((x) => x.kind === "event" && x.name && x.name.startsWith(tag));
      check("clean-up: no walk event left", left.length === 0, JSON.stringify(left.map((x) => x.name)));
      await A2.close().catch(() => {});
    }
    browser.disconnect();
    log(`${pass}/${total} ${pass === total ? "PASS" : "FAIL"}`);
    process.exitCode = pass === total ? 0 : 1;
  }
})().catch((e) => { log(`FAIL event-delete-walk: ${e.message.split("\n")[0]}`); log(`${pass}/${total + 1} FAIL`); process.exit(1); });
