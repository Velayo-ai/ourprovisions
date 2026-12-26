// event-adder-walk.js — who an event's item says it was "Added by" (Dan 2026-12-26: "Added by someone" on Bananas, removed and
// added back). The newest contribution names the adder (lib/othersChanges eventAdder), as on the home's own rows: "you", a
// first name, or no line. Two real phones of one house: the session under test (A) and the house's second member (B).
//   1  A adds Bread to the event, takes it off, B adds it back: A reads B's name, B reads "Added by you"
//   2  the same while A has another item (Rice) on that event: Bread is still B's, Rice is A's
//   3  the merged row on All: the home's line and the event's line each name their own adder
//   3b the rows: the same height, home, event or merged, in Aisles and A–Z at three text sizes; a home row says a first name
//   4  nothing on the home's list: the same names, and the contributions read isn't sent on every poll
//   5  no "someone" as an adder on either phone, ever
// Creates and deletes its own event; clears what it put on the house's list.
//   OP_HOUSE="Harness A" OP_USER=A OP_PAIR_PORT=… OP_PAIR_PROFILE=… OP_PAIR_USER=A2 node -r ./local/use-local.js walks/event-adder-walk.js
const lib = require("../lib");
const houses = require("../houses");
const { restFor } = require("../local/rest");
const { openPair } = require("../local/pair");
const { log, sleep, connect, firstPage, applyView } = lib;
const BASE = lib.DEV_URL, REMOTE = !/^http:\/\/localhost/.test(BASE);
const day = (n) => { const t = new Date(); t.setHours(12, 0, 0, 0); t.setDate(t.getDate() + n); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`; };
let pass = 0, total = 0;
const check = (name, ok, detail = "") => { total++; if (ok) pass++; log(`${ok ? "PASS" : "FAIL"}  ${name}${!ok && detail ? "  — " + String(detail).slice(0, 400) : ""}`); };
const waitFor = async (fn, ms = 10000, step = 250) => { const t0 = Date.now(); let v; while (Date.now() - t0 < ms) { v = await fn(); if (v) return v; await sleep(step); } return v; };
const D = '[role="dialog"][aria-label="Item details"]';

(async () => {
  const h = houses.current();
  if (!h || !h.id) throw new Error(`OP_HOUSE must name a pool house (got ${process.env.OP_HOUSE})`);
  const HH = h.id, NAME = `EAW ${Date.now().toString(36)}`;
  const b = await connect(); const p = await firstPage(b); await applyView(p);
  const go = async (pg) => { await pg.goto(`${BASE}?eaw=${Date.now()}#/shop`, { waitUntil: "networkidle2" }); await pg.waitForFunction(() => window.Clerk && window.Clerk.user, { timeout: 30000 }); await pg.waitForSelector('button[aria-label="Manage place"]', { visible: true, timeout: 30000 }); await sleep(1500); };
  await go(p);
  if ((await p.evaluate(() => document.querySelector(".app-root")?.getAttribute("data-op-events"))) !== "op-events:on") throw new Error("not an events build");
  const A = restFor(p);
  const { pb, q, name: B_NAME } = await openPair({ base: BASE, house: h.name, HH, rpc: A.rpc, remote: REMOTE });
  const B = restFor(q);
  const clerkA = await p.evaluate(() => window.Clerk.user.id);
  const A_NAME = ((await A.rpc("get_household_member_profiles", { p_household_id: HH })).find((x) => x.clerk_id === clerkA)?.full_name || "").split(/\s+/)[0];
  // On a home row: the first name, or "Harness A" when two members share it (memberFirstName), as these two do. Never the full name.
  const profiles = await A.rpc("get_household_member_profiles", { p_household_id: HH });
  const people = profiles.map((x) => ({ w: (x.full_name || "").trim().split(/\s+/) }));
  const clerkB = await q.evaluate(() => window.Clerk.user.id);
  const onHome = (clerk) => { const full = ((profiles.find((x) => x.clerk_id === clerk) || {}).full_name || "").trim().split(/\s+/); const same = people.filter((x) => x.w[0].toLowerCase() === full[0].toLowerCase()).length > 1; return same && full.length > 1 ? `${full[0]} ${full[full.length - 1][0].toUpperCase()}` : full[0]; };
  const cid = {};
  (await A.rest("GET", 'catalog_items?select=id,name&is_global=eq.true&deleted_at=is.null&name=in.("Bread","Rice","Milk","Eggs","Butter")')).forEach((r) => { cid[r.name] = cid[r.name] || r.id; });
  const add = (who, name, place) => who.rpc("adjust_list_item_quantity", { p_household_id: place, p_catalog_item_id: cid[name], p_delta: 1, p_price_per_unit: null });
  const remove = (who, name, place) => who.rpc("remove_list_item", { p_household_id: place, p_catalog_item_id: cid[name] });
  const said = [];   // every adder line read, for check 5
  // the details' lines: { event: "Added by …" | null, home: … }; null while the row or its sheet isn't there
  const lines = async (pg, name) => {
    const open = await pg.evaluate((n) => { const r = [...document.querySelectorAll(".list-item")].find((x) => x.offsetParent && (x.querySelector(".li-name")?.childNodes[0]?.textContent || "").trim() === n); const t = r && r.querySelector("[data-row-details]"); if (t) t.click(); return !!t; }, name);
    if (!open) return null;
    await sleep(350);
    const out = await pg.evaluate((d) => { const el = document.querySelector(d); if (!el) return null; const by = (k) => { const s = el.querySelector(`.op-split[data-list="${k}"]`); return s ? (s.innerText.match(/Added by [^\n]*/) || [null])[0] : undefined; }; const o = { event: by("event"), home: by("home") }; el.querySelector('button[aria-label="Close"]')?.click(); return o; }, D);
    await sleep(350);
    if (out) said.push(out.event, out.home);
    return out;
  };
  const reads = async (pg, name, want, ms = 25000) => { let v = null; const same = (o) => o && Object.keys(want).every((k) => o[k] === want[k]); await waitFor(async () => same(v = await lines(pg, name)), ms, 700); return { ok: !!same(v), v: JSON.stringify(v) }; };
  let ev = null;
  try {
    const made = await A.rpc("create_event", { p_name: NAME, p_starts_on: day(1), p_ends_on: day(1), p_host_household_id: HH });
    ev = typeof made === "string" ? made : made?.household_id || (await A.rest("GET", `households?select=id&name=eq.${encodeURIComponent(NAME)}&deleted_at=is.null`))[0].id;
    await add(A, "Rice", HH);   // something on the home's list
    await add(A, "Bread", ev); await go(p); await go(q);
    let r = await reads(p, "Bread", { event: "Added by you" }); check('A added it: A reads "Added by you"', r.ok, r.v);
    r = await reads(q, "Bread", { event: `Added by ${A_NAME}` }); check("…and B reads A's name", r.ok, r.v);
    await remove(A, "Bread", ev); await add(B, "Bread", ev);
    const row = (await A.rest("GET", `list_items?select=added_by,list_item_contributors(user_id)&household_id=eq.${ev}&catalog_item_id=eq.${cid.Bread}&deleted_at=is.null`))[0];
    check("(the case itself: the row still says A added it, its one contribution is B's)", row && row.list_item_contributors.length === 1 && row.list_item_contributors[0].user_id !== row.added_by, JSON.stringify(row));
    r = await reads(p, "Bread", { event: `Added by ${B_NAME}` }); check("1: removed and added back by B: A reads B's name", r.ok, r.v);
    r = await reads(q, "Bread", { event: "Added by you" }); check('1: B reads "Added by you"', r.ok, r.v);

    await add(A, "Rice", ev);
    r = await reads(p, "Rice", { event: "Added by you", home: "Added by you" }); check("2: A has another item on the event: that one is A's", r.ok, r.v);
    r = await reads(p, "Bread", { event: `Added by ${B_NAME}` }); check("2: Bread is still B's on A's phone", r.ok, r.v);
    r = await reads(q, "Bread", { event: "Added by you" }); check('2: and still "you" on B\'s', r.ok, r.v);

    await add(A, "Bread", HH);
    r = await reads(p, "Bread", { event: `Added by ${B_NAME}`, home: "Added by you" }); check("3: the merged row on All, A's phone: the home's is A's, the event's B's", r.ok, r.v);
    r = await reads(q, "Bread", { event: "Added by you", home: `Added by ${onHome(clerkA)}` }); check("3: the merged row on B's phone: the other way round", r.ok, r.v);

    // 3b — the rows (Dan 2026-12-26): now Bread is merged (home + event), Milk the home's only, Eggs the event's only, Butter
    // the home's, added by B. Same height with only a name, in both lenses at three text sizes; the adder by first name.
    await add(A, "Milk", HH); await add(A, "Eggs", ev); await add(B, "Butter", HH); await go(p);
    await waitFor(() => p.evaluate(() => ["Milk", "Eggs", "Butter", "Bread"].every((n) => [...document.querySelectorAll(".list-item .li-name")].some((x) => x.childNodes[0]?.textContent.trim() === n))), 20000);
    const rowsNow = () => p.evaluate(() => Object.fromEntries([...document.querySelectorAll(".list-item")].map((r) => { const nm = r.querySelector(".li-name"); const box = r.getBoundingClientRect(), rg = document.createRange(); rg.selectNodeContents(nm.childNodes[0]); const t = rg.getBoundingClientRect(); return [nm.childNodes[0].textContent.trim(), { h: Math.round(box.height * 10) / 10, off: Math.round((t.top + t.height / 2 - box.top - box.height / 2) * 10) / 10, sub: r.querySelector(".li-main > .op-name")?.textContent || null, tags: r.querySelectorAll(".op-event-tag").length, one: nm.getClientRects().length === 1 && nm.offsetHeight < t.height * 1.8 }]; })));
    for (const which of ["Aisles", "A–Z"]) {
      await p.evaluate((w) => [...document.querySelectorAll("button")].find((x) => x.offsetParent && x.textContent.trim() === w)?.click(), which); await sleep(500);
      for (const k of ["", "1.15", "1.3"]) {
        await p.evaluate((v) => { const r = document.querySelector(".app-root"); if (v) r.style.setProperty("--op-text-scale", v); else r.style.removeProperty("--op-text-scale"); }, k); await sleep(200);
        const x = await rowsNow(); const three = [x.Milk, x.Eggs, x.Bread];
        if (process.env.OP_SHOW) log(`NOTE  ${which} ${k || 1}: ${JSON.stringify(x)}`);
        check(`3b: ${which}, text size ${k || "as set"}: a home, an event and a merged row with only a name are the same height, the name centred`, three.every((y) => y && Math.abs(y.h - three[0].h) <= 0.5 && Math.abs(y.off) <= 1.6), JSON.stringify(x));
        if (which === "Aisles") check(`3b: …and as tall as a row with "Added by" under it`, Math.abs(x.Butter.h - x.Milk.h) <= 1 && (x.Butter.sub || "").replace(/New$/, "") === `Added by ${onHome(clerkB)}`, JSON.stringify(x));
      }
    }
    await p.evaluate(() => document.querySelector(".app-root").style.removeProperty("--op-text-scale"));
    await p.evaluate(() => [...document.querySelectorAll("button")].find((x) => x.offsetParent && x.textContent.trim() === "Aisles")?.click());
    for (const n of ["Milk", "Butter"]) await remove(A, n, HH); await remove(A, "Eggs", ev);
    await remove(A, "Bread", HH); await remove(A, "Rice", HH); await go(p);
    r = await reads(p, "Bread", { event: `Added by ${B_NAME}` }); check("4: nothing on the home's list: still B's name", r.ok, r.v);
    let polls = 0, contribs = 0;
    const count = (x) => { if (x.method() !== "GET" && x.method() !== "POST") return; if (/rpc\/get_list_items_for_household/.test(x.url())) polls++; if (/\/list_item_contributors\?/.test(x.url())) contribs++; };
    p.on("request", count); await waitFor(() => polls >= 4, 60000, 500); p.off("request", count);
    check("4: list reads go by with no contributions read of their own", polls >= 4 && contribs === 0, JSON.stringify({ polls, contribs }));
    // The list read has no timestamp: off and back inside one poll looks unchanged here, so the removal is seen first.
    await remove(B, "Bread", ev);
    const gone = await waitFor(() => p.evaluate(() => ![...document.querySelectorAll(".list-item")].some((x) => (x.querySelector(".li-name")?.textContent || "").trim().startsWith("Bread"))), 40000, 500);
    check("4: B takes it off: it leaves A's list", !!gone);
    await add(A, "Bread", ev);
    r = await reads(p, "Bread", { event: "Added by you" }); check('4: taken off and added back by A meanwhile: "Added by you"', r.ok, r.v);
    check('5: no "someone" as an adder on either phone', said.length > 0 && !said.some((x) => /someone/i.test(x || "")), JSON.stringify(said.filter((x) => /someone/i.test(x || ""))));
  } finally {
    if (ev) {
      await A.rpc("delete_household", { p_household_id: ev }).catch((e) => log(`delete: ${e.message}`));
      check("tidy: the event is deleted", (await A.rest("GET", `households?select=id&id=eq.${ev}&deleted_at=is.null`).catch(() => ["?"])).length === 0);
    }
    for (const n of ["Bread", "Rice", "Milk", "Butter"]) await remove(A, n, HH).catch(() => {});
    await q.goto("about:blank").catch(() => {}); pb.disconnect();
    await p.goto("about:blank").catch(() => {}); b.disconnect();
  }
  log(`${pass}/${total} ${pass === total ? "ALL PASS" : "FAIL"}`);
  process.exit(pass === total ? 0 : 1);
})().catch((e) => { log(`FAIL  event-adder: ${e.message.split("\n")[0]}`); log(`${pass}/${total + 1} FAIL`); process.exit(1); });
