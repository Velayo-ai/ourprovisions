// reset-state.js — EVERY walk starts here (Dan, 2026-11-29: "every walk starts from a clean reset", not just cleanup
// at the end). The test account, the test house only, each change the app's own write. At BASE:
//   1. open trips — the account's open shopping_sessions ended (the app's endSessionRow: ended_at = now)
//   2. the list — every live row off (remove_list_item, the app's own RPC)
//   3. test items — the house's custom catalog items deleted (delete_custom_catalog_item, the app's Delete) and the
//      account's hidden items revealed (the app's unhideItem: its user_hidden_items rows deleted); then the house's
//      saved categories (migration 100, household_categories) deleted with the app's RPC (delete_household_category),
//      so no walk starts with another's empty aisle
//   4. meals — the house's live meals deleted (the app's deleteMeal: meals.deleted_at, then the open placement
//      closed as skipped); any other open placement closed the same way
//   5. asks — every live ask but the standing set (Test, Wagon, Kid, Five) deleted (the app's deleteAsk)
//   6. events — every live event this house hosts, deleted by the app's own RPC (delete_household), before its items: a
//      stopped run left "List scroll walk" on Harness D and turned the 2026-12-25 nightly red. One this account can't
//      delete (another person made it) is named and the reset FAILS. Events hosted elsewhere, or by no one, are left.
//   7. this origin's storage — every op_* key in localStorage and sessionStorage removed (the lens, queues, caches,
//      the one-add hints and the List snapshot alike, so a flag-on walk and a flag-off walk start the same), then
//      this account's welcome for the house marked seen (a returning member; one-list-walk clears it on purpose)
// Then all seven are read back; one summary line, "reset: PASS …" or "reset: FAIL …" (exit 1). Staples are left as
// they are (a standing part of the house), and counted.
// OP_RESET_DRY=1: change nothing — report what a reset WOULD clear ("reset-dry: …"), to see what a walk left behind.
//   node local/reset-state.js remote     (the dev URL, or OP_BASE_URL)      node -r ./local/use-local.js … local
const lib = require("../lib.js");
const { restFor } = require("./rest.js");
const REMOTE = process.argv[2] === "remote";
const BASE = REMOTE ? lib.DEV_URL : require("./use-local.js").LOCAL_URL;
const houses = require("../houses.js");
const HOUSE = process.env.OP_HOUSE || houses.DEFAULT;
// REFUSE TO STRAY (SPEC_parallel_testing Phase 2.2): only a house in houses.json, by name AND id, is ever reset; any other
// OP_HOUSE is refused here, before a browser is even attached, and a name that resolves to another id is refused below
// before any write. Exit 4, "reset: REFUSED …".
const ALLOWED = houses.current();
const STANDING_ASKS = (process.env.OP_STANDING_ASKS || "Test,Wagon,Kid,Five").split(",");
const { sleep, log, connect, firstPage } = lib;

(async () => {
  // A retired house (houses.json "retired") is kept on dev, untouched: never reset, so no walk runs in it.
  if (ALLOWED && ALLOWED.retired) { log(`reset: REFUSED  "${HOUSE}" is retired (${ALLOWED.retired}) — kept on dev, untouched; use a pool house (Harness A–D)`); process.exitCode = 4; return; }
  if (!ALLOWED || !ALLOWED.id) { log(`reset: REFUSED  OP_HOUSE "${HOUSE}" is not a harness house (houses.json lists ${Object.keys(houses.load().houses).join(", ")}) — nothing touched`); process.exitCode = 4; return; }
  const b = await connect();
  const p = await firstPage(b);
  // Leave on a fresh blank tab with the app's tab CLOSED. Navigating it to about:blank left the app's blob workers
  // running, orphaned, and the next walk's puppeteer.connect() hung attaching to them (~700 s a walk on the exp
  // preview, 2026-11-29). Then disconnect and let node exit by itself.
  const leave = async (code) => {
    const fresh = await b.newPage();
    await p.close().catch(() => {});
    await fresh.goto("about:blank").catch(() => {});
    await sleep(500);
    await b.disconnect();
    process.exitCode = code;
  };
  // Off the app first, so no running instance writes while (or after) we tidy: a fresh document on the origin.
  await p.goto(BASE + "#/home", { waitUntil: "networkidle2" });
  // Signed in? A walk run signed out sees the signed-out Home welcome on every door and every write refused — the
  // 2026-11-29 "cold #/shop lands on Home" (the harness's Clerk session had ended). Said outright, never a timeout.
  await p.waitForFunction(() => window.Clerk && window.Clerk.loaded, { timeout: 30000 });
  await sleep(1500);
  if (!(await p.evaluate(() => !!window.Clerk.user))) { log("reset: FAIL  SIGNED OUT — the harness browser has no Clerk session at this origin (node signin.js)"); await leave(3); return; }
  const clerkId = await p.evaluate(() => window.Clerk.user.id);
  const { rest, rpc } = restFor(p);
  // place-rename.js renames the house while it runs: a killed run leaves its name ("Rename two 12345"). That name on
  // houses.json's own id, and nothing else, is put back here.
  const left = (await rest("GET", `households?select=name&id=eq.${ALLOWED.id}&deleted_at=is.null`))[0];
  if (left && /^Rename (one|two|three|four) \d{5}$/.test(left.name)) { await rest("PATCH", `households?id=eq.${ALLOWED.id}`, { name: HOUSE }); log(`reset: "${left.name}" (a killed place-rename walk) is ${HOUSE} again`); }
  const found = await rest("GET", `households?select=id&name=eq.${encodeURIComponent(HOUSE)}&deleted_at=is.null`);
  const HH = found.length === 1 ? found[0].id : null;
  if (HH !== ALLOWED.id) { log(`reset: REFUSED  "${HOUSE}" as this account sees it is ${found.map((x) => x.id.slice(0, 8)).join(",") || "nothing"}, not houses.json's ${ALLOWED.id.slice(0, 8)}… — nothing touched`); await leave(4); return; }
  const me = (await rest("GET", `users?select=id&clerk_id=eq.${encodeURIComponent(clerkId)}`).catch(() => []))[0]?.id || null;
  const errs = [];
  const DRY = !!process.env.OP_RESET_DRY;
  // the house's saved categories (migration 100); a database without the table reads as none
  const savedCats = () => rest("GET", `household_categories?select=name&household_id=eq.${HH}`).catch((e) => (/ 404 | 42P01 | PGRST205 /.test(` ${e.message} `) ? [] : Promise.reject(e)));
  const hosted = () => rest("GET", `households?select=id,name&kind=eq.event&host_household_id=eq.${HH}&deleted_at=is.null`);
  if (DRY) {
    const st = await p.evaluate(() => [localStorage, sessionStorage].flatMap((x) => Object.keys(x).filter((k) => /^op_/.test(k)).map((k) => `${k.replace(/:.*/, ":…")}=${String(x.getItem(k)).slice(0, 40)}`)));
    const n = async (q) => (await rest("GET", q).catch((e) => [{ err: e.message }]));
    const out = { trips: (await n(`shopping_sessions?select=id,started_at&household_id=eq.${HH}&ended_at=is.null`)).length,
      rows: (await n(`list_items?select=status,quantity,catalog_items(name)&household_id=eq.${HH}&quantity=gt.0&deleted_at=is.null`)).map((r) => `${r.catalog_items?.name}:${r.status}`),
      meals: (await n(`meals?select=id&household_id=eq.${HH}&deleted_at=is.null`)).length, customs: (await n(`catalog_items?select=id&household_id=eq.${HH}&is_global=eq.false&deleted_at=is.null`)).length,
      hidden: (await n(`user_hidden_items?select=catalog_item_id&clerk_id=eq.${encodeURIComponent(clerkId)}`)).length,
      categories: (await savedCats()).length, events: (await hosted()).map((x) => x.name), asks: (await n(`asks?select=label&household_id=eq.${HH}&deleted_at=is.null`)).map((a) => a.label), storage: st };
    log(`reset-dry: ${JSON.stringify(out)}`);
    await leave(0); return;
  }
  const tryIt = async (what, fn) => { try { await fn(); } catch (e) { errs.push(`${what}: ${e.message}`); } };
  const now = () => new Date().toISOString();

  // 1. open trips (mine — sessions are per person)
  const trips = () => rest("GET", `shopping_sessions?select=id&household_id=eq.${HH}&ended_at=is.null${me ? `&user_id=eq.${me}` : ""}`);
  for (const s of await trips()) await tryIt("end trip", () => rest("PATCH", `shopping_sessions?id=eq.${s.id}`, { ended_at: now() }, "return=minimal"));
  // 6. events this house hosts (first: their lists can hold the house's custom items)
  for (const x of await hosted()) await tryIt(`delete event "${x.name}"`, async () => { await rpc("delete_household", { p_household_id: x.id }); log(`reset: a leftover event of ${HOUSE} deleted: "${x.name}"`); });
  // 2. the list (any status: in the cart too)
  const rows = () => rest("GET", `list_items?select=catalog_item_id&household_id=eq.${HH}&quantity=gt.0&deleted_at=is.null`);
  for (const r of await rows()) await tryIt("remove row", () => rpc("remove_list_item", { p_household_id: HH, p_catalog_item_id: r.catalog_item_id }));
  // 4. meals (before the items: a meal's ingredients can be custom items)
  const meals = () => rest("GET", `meals?select=id,name&household_id=eq.${HH}&deleted_at=is.null`);
  const openPl = () => rest("GET", `meal_placements?select=meal_id&household_id=eq.${HH}&cooked_at=is.null&skipped_at=is.null`);
  for (const m of await meals()) await tryIt(`delete meal`, () => rest("PATCH", `meals?id=eq.${m.id}&household_id=eq.${HH}&deleted_at=is.null`, { deleted_at: now() }, "return=minimal"));
  for (const pl of await openPl()) await tryIt("close placement", () => rest("PATCH", `meal_placements?household_id=eq.${HH}&meal_id=eq.${pl.meal_id}`, { skipped_at: now(), updated_at: now(), ...(me ? { updated_by: me } : {}) }, "return=minimal"));
  // 3. test items
  const customs = () => rest("GET", `catalog_items?select=id&household_id=eq.${HH}&is_global=eq.false&deleted_at=is.null`);
  for (const c of await customs()) await tryIt("delete custom item", () => rpc("delete_custom_catalog_item", { p_household_id: HH, p_catalog_item_id: c.id }));
  const hidden = () => rest("GET", `user_hidden_items?select=catalog_item_id&clerk_id=eq.${encodeURIComponent(clerkId)}`);
  if ((await hidden()).length) await tryIt("reveal hidden", () => rest("DELETE", `user_hidden_items?clerk_id=eq.${encodeURIComponent(clerkId)}`, null, "return=minimal"));
  for (const c of await savedCats()) await tryIt("delete category", () => rpc("delete_household_category", { p_household_id: HH, p_name: c.name, p_move_to: "Pantry" }));
  // 5. asks
  const asks = () => rest("GET", `asks?select=id,label&household_id=eq.${HH}&deleted_at=is.null`);
  for (const a of (await asks()).filter((a) => !STANDING_ASKS.includes(a.label))) await tryIt("delete ask", () => rest("PATCH", `asks?id=eq.${a.id}&household_id=eq.${HH}&deleted_at=is.null`, { deleted_at: now(), updated_at: now() }, "return=minimal"));
  // the app's place: pinned to this house (the app's own remembered key, src/lib/rememberedHousehold.js), then the
  // header read back after a fresh load — the walk that follows starts in THIS house (Phase 2.4's isolation check)
  await p.evaluate(([k, v]) => localStorage.setItem(k, v), [`activeHouseholdId:${clerkId}`, HH]);
  await p.goto(`${BASE}?rs=${Date.now()}#/home`, { waitUntil: "networkidle2" });
  let shown = null;
  for (let i = 0; i < 30 && !shown; i++) { shown = await p.evaluate(() => document.querySelector('button[aria-label="Manage place"]')?.innerText.trim() || null).catch(() => null); if (!shown) await sleep(500); }
  const houseOk = !!shown && shown.toLowerCase() === HOUSE.toLowerCase();
  // 7. this origin's storage
  // (the new member welcome is retired, 2026-12-07: no op_list_welcome_seen key is seeded any more)
  const storage = await p.evaluate(() => {
    const gone = [];
    for (const st of [localStorage, sessionStorage]) for (const k of Object.keys(st)) if (/^op_/.test(k)) { st.removeItem(k); gone.push(k.replace(/:.*/, ":…")); }
    return { gone: [...new Set(gone)], left: [localStorage, sessionStorage].flatMap((st) => Object.keys(st).filter((k) => /^op_/.test(k))) };
  });

  // read back
  const got = { trips: (await trips()).length, rows: (await rows()).length, meals: (await meals()).length, placements: (await openPl()).length,
    customs: (await customs()).length, hidden: (await hidden()).length, categories: (await savedCats()).length, events: (await hosted()).map((x) => x.name), asks: (await asks()).map((a) => a.label).sort(),
    staples: (await rest("GET", `household_staples?select=catalog_item_id&household_id=eq.${HH}`).catch(() => [])).length };
  const extraAsks = got.asks.filter((l) => !STANDING_ASKS.includes(l));
  const okStore = storage.left.length === 0;
  const ok = houseOk && !got.trips && !got.rows && !got.meals && !got.placements && !got.customs && !got.hidden && !got.categories && !got.events.length && !extraAsks.length && okStore && !errs.length;
  log(`reset: ${ok ? "PASS" : "FAIL"}  ${HOUSE} ${HH.slice(0, 8)}… at ${new URL(BASE).host} — the app shows ${JSON.stringify(shown)}${houseOk ? " ✓" : " ✗"} · open trips ${got.trips} · list rows ${got.rows} · meals ${got.meals} · open placements ${got.placements} · custom items ${got.customs} · hidden ${got.hidden} · saved categories ${got.categories} · hosted events ${got.events.length ? JSON.stringify(got.events) : 0} · asks ${JSON.stringify(got.asks)} · staples ${got.staples} (kept) · storage cleared ${JSON.stringify(storage.gone)}${errs.length ? ` · errors ${JSON.stringify(errs)}` : ""}`);
  // Off the app, so nothing of this document's memory (React state, timers) outlives the cleared storage.
  await leave(ok ? 0 : 1);
})().catch((e) => { log(`reset: FAIL  ${e.message.split("\n")[0]}`); process.exitCode = 1; });
