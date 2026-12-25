// POLISH (2026-12-01, from Dan's phone, dev 034489b; one add's prod blockers, Part B). Both views (OP_VIEW=desktop: the
// desktop Chrome). Flag-on build, signed in; local or `remote`. Its own items and aisles, all taken off at the end.
//   splash   B1  a cold start: from the moment the dissolve starts (Home is showing and takes taps), the wordmark is never
//                drawn over the app (≤ 5 % while the espresso ground is under 60 %), nothing of the splash is the topmost
//                element over Home's list card, and the splash is gone within 2 s.
//   wrap     two motions (Dan, 2026-12-01; replaces B2's card): check off a 2-item trip → All done (no "Where are you
//                shopping?" while All done) → Wrap up trip → no modal of any kind; the List resets in place to its empty
//                state; a light, self-dismissing "Trip wrapped" toast.
//   aisles   B3  every aisle header has an icon — the List's aisles and the feeder's — with "Other" → 🛒 and a household's
//                own aisle (Asian Mexican) → 📦 (one source, categoryGlyph's fallback: 2026-12-15; was 🏷️).
//   meals    B4  Plan › Add to this week: every card's image area is the same height across a row (photo or not), and no
//                placeholder is the 🍽️ emoji (the line cloche, .op-nophoto); a photo-less meal's own page shows the cloche.
const lib = require("../lib.js");
const nav = require("../oneadd-nav.js");
const { restFor } = require("./rest.js");
const REMOTE = process.argv[2] === "remote";
const BASE = REMOTE ? lib.DEV_URL : require("./use-local.js").LOCAL_URL;
const HOUSE = process.env.OP_WALK_HOUSE || process.env.OP_HOUSE || "Cody Test House";
const PARTS = (process.env.OP_POLISH_PARTS || "splash,wrap,aisles,meals").split(",");
const TRIP = ["Bread", "Onions"];
const OTHER_ITEM = "Harness Other Thing", CUSTOM_ITEM = "Harness Tortillas", CUSTOM_AISLE = "Asian Mexican";
const { sleep, log, connect, firstPage } = lib;

let checks = 0, fails = 0;
const check = (name, ok, detail = "") => { checks++; if (!ok) fails++; log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`); };
const startsWithIcon = (t) => /^[^\p{L}\p{N}\s]/u.test((t || "").trim());

(async () => {
  const b = await connect(); const p = await firstPage(b);
  if (lib.DESKTOP) await lib.applyView(p);
  else await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  log(`view: ${lib.DESKTOP ? "desktop" : "phone"}`);
  const { rest, rpc } = restFor(p);
  await p.goto(BASE + "#/home", { waitUntil: "networkidle2" }); await sleep(2000);
  const HH = (await rest("GET", `households?select=id&name=eq.${encodeURIComponent(HOUSE)}&deleted_at=is.null`))[0]?.id;
  if (!HH) throw new Error(`no ${HOUSE}`);
  const cid = async (name) => (await rest("GET", `catalog_items?select=id&name=eq.${encodeURIComponent(name)}&deleted_at=is.null&or=(is_global.eq.true,household_id.eq.${HH})`))[0]?.id;
  const offList = async (names) => { for (const n of names) { const id = await cid(n); if (id) await rpc("remove_list_item", { p_household_id: HH, p_catalog_item_id: id }).catch(() => {}); } };
  const made = [];   // custom catalog items this walk made (deleted at the end)
  const mealIds = [];  // meals this walk made (soft-deleted at the end)
  let photoFake = null;

  try {
    if (!(await nav.isOneAdd(p))) throw new Error("not a one-add build (flag off)");

    // ── splash (B1) ──
    if (PARTS.includes("splash")) {
      await p.evaluateOnNewDocument(() => {
        const rec = { surfaceAt: null, goneAt: null, worst: 0, worstAt: null, covered: [], t0: performance.now() };
        window.__splash = rec;
        const tick = () => {
          const now = Math.round(performance.now() - rec.t0);
          const root = document.querySelector(".op-splash");
          if (root) {
            if (root.classList.contains("op-surface") && rec.surfaceAt == null) rec.surfaceAt = now;
            if (rec.surfaceAt != null) {
              const op = (el) => (el ? Number(getComputedStyle(el).opacity) : 1);
              const wm = op(document.querySelector(".op-wm-wrap")) * op(document.querySelector(".op-wm")) * op(root);
              const scene = op(document.querySelector(".op-scene")) * op(root);
              if (scene < 0.6 && wm > rec.worst) { rec.worst = Math.round(wm * 100) / 100; rec.worstAt = now; }
              const card = document.querySelector(".home-list-card, .home-card, .list-guide, .list-header");
              if (card) {
                const r = card.getBoundingClientRect();
                const top = document.elementFromPoint(r.left + r.width / 2, r.top + Math.min(r.height / 2, 40));
                if (top && top.closest(".op-splash")) rec.covered.push(now);
              }
            }
          } else if (rec.surfaceAt != null && rec.goneAt == null) rec.goneAt = now;
          if (rec.goneAt == null && now < 15000) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
      await p.goto("about:blank");
      await p.goto(BASE + "#/home", { waitUntil: "domcontentloaded" });
      await sleep(9000);
      const s = await p.evaluate(() => window.__splash);
      check("splash: the dissolve ran (a cold start)", !!s && s.surfaceAt != null, JSON.stringify(s));
      if (s && s.surfaceAt != null) {
        check("splash: once Home shows, the wordmark is never drawn over it (≤ 5 % while the ground is under 60 %)", s.worst <= 0.05, `worst ${s.worst} at ${s.worstAt} ms (dissolve from ${s.surfaceAt} ms)`);
        check("splash: nothing of the splash is ever the topmost element over Home's card (taps reach the app)", s.covered.length === 0, `covered at ${JSON.stringify(s.covered.slice(0, 5))}`);
        check("splash: gone within 2 s of the dissolve starting", s.goneAt != null && s.goneAt - s.surfaceAt <= 2000, `${s.goneAt == null ? "still there" : s.goneAt - s.surfaceAt + " ms"}`);
      }
    }

    // ── wrap (two motions, Dan 2026-12-01) ──
    if (PARTS.includes("wrap")) {
      const ids = []; for (const n of TRIP) ids.push(await cid(n));
      // nothing else on the list: the trip is exactly these two
      for (const r of await rest("GET", `list_items?select=catalog_item_id&household_id=eq.${HH}&quantity=gt.0&deleted_at=is.null`)) await rpc("remove_list_item", { p_household_id: HH, p_catalog_item_id: r.catalog_item_id }).catch(() => {});
      for (const id of ids) await rpc("adjust_list_item_quantity", { p_household_id: HH, p_catalog_item_id: id, p_delta: 1, p_price_per_unit: null });
      await p.goto(BASE + "#/shop", { waitUntil: "networkidle2" }); await sleep(3500);
      // the new member welcome is retired (2026-12-07): if it ever shows, the walk fails here
      if (await p.$(".list-welcome")) throw new Error("the retired list welcome card showed (2026-12-07: it never should)");
      const tapRow = (n) => p.evaluate((n) => { const r = [...document.querySelectorAll(".list-item")].find((x) => x.querySelector(".li-name")?.firstChild?.textContent.trim() === n); r?.querySelector(".shop-check")?.click(); }, n);
      await tapRow(TRIP[0]); await sleep(1500);
      const midQ = await p.evaluate(() => !!document.querySelector(".store-prompt-q"));
      log(`mid-trip (1 of 2 checked): the store question ${midQ ? "shows" : "isn't up (this trip's store question was answered or skipped)"}`);
      await tapRow(TRIP[1]);
      await sleep(9000);   // the 3 s holds and the 5 s Undo window: All done
      const done = await p.evaluate(() => ({ btn: !!document.querySelector(".all-done-btn"), storeQ: !!document.querySelector(".store-prompt-q") }));
      check("wrap: both checked → All done with \"Wrap Up Trip →\" (unchanged)", done.btn, JSON.stringify(done));
      check("wrap: no \"Where are you shopping?\" while the list is All done", !done.storeQ, JSON.stringify({ midTrip: midQ, allDone: done.storeQ }));
      await p.evaluate(() => {
        const rec = { dialog: [], guideAt: null, toast: null, t0: performance.now() };
        window.__wrap = rec;
        const tick = () => {
          const now = Math.round(performance.now() - rec.t0);
          // a dialog ON SCREEN (the closed feeders keep theirs mounted, hidden)
          const d = [...document.querySelectorAll('[role="dialog"], .modal-overlay')].find((x) => {
            if (x.closest(".item-picker:not(.open), .meals-feeder:not(.open), .item-search:not(.open)")) return false;
            const r = x.getBoundingClientRect(), cs = getComputedStyle(x);
            return r.height > 0 && r.bottom > 0 && r.top < innerHeight && cs.visibility !== "hidden" && cs.display !== "none" && Number(cs.opacity) > 0.05;
          });
          if (d) rec.dialog.push(`${d.getAttribute("aria-label")}@${now}`);
          const guide = document.querySelector(".list-guide, .list-set");
          if (guide && rec.guideAt == null) rec.guideAt = now;
          const t = document.querySelector(".op-toast");
          if (t && !rec.toast) rec.toast = { at: now, text: t.textContent.replace(/\s+/g, " ").trim(), tone: [...t.classList].find((c) => c.startsWith("tone-")) || null, bg: getComputedStyle(t).backgroundColor };
          if (now < 8000) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
        document.querySelector(".all-done-btn")?.click();
      });
      await sleep(8500);
      const w = await p.evaluate(() => window.__wrap);
      check("wrap: tapping Wrap up shows no modal — no card, no Done", w.dialog.length === 0 && !(await p.$(".trip-summary-done")), JSON.stringify(w.dialog.slice(0, 3)));
      check("wrap: the List resets in place to its empty state", w.guideAt != null && (await p.evaluate(() => !!document.querySelector(".list-guide, .list-set"))), `empty List at ${w.guideAt} ms`);
      check("wrap: a light toast \"Trip wrapped\" (the confirm tone)", !!w.toast && /Trip wrapped/.test(w.toast.text) && w.toast.tone === "tone-confirm", JSON.stringify(w.toast));
      check("wrap: … and it dismisses itself", !(await p.$(".op-toast")));
    }

    // ── aisles (B3) ──
    if (PARTS.includes("aisles")) {
      const me = await p.evaluate(() => window.Clerk?.user?.id);
      const uid = (await rest("GET", `users?select=id&clerk_id=eq.${me}`))[0]?.id;
      for (const [name, cat] of [[OTHER_ITEM, "Other"], [CUSTOM_ITEM, CUSTOM_AISLE]]) {
        let id = await cid(name);
        if (!id) { id = await rpc("insert_custom_catalog_item", { p_name: name, p_category: cat, p_household_id: HH, p_created_by: uid }); made.push(name); }
        await rpc("adjust_list_item_quantity", { p_household_id: HH, p_catalog_item_id: id, p_delta: 1, p_price_per_unit: null });
      }
      await rpc("adjust_list_item_quantity", { p_household_id: HH, p_catalog_item_id: await cid("Onions"), p_delta: 1, p_price_per_unit: null });
      await p.goto(BASE + "#/shop", { waitUntil: "networkidle2" }); await sleep(3500);
      await p.evaluate(() => [...document.querySelectorAll(".shop-seg button")].find((x) => /aisle/i.test(x.textContent))?.click()); await sleep(800);
      const heads = await p.evaluate(() => [...document.querySelectorAll(".list-cat-title")].map((e) => e.textContent.trim()));
      check("aisles: every aisle header on the List has an icon", heads.length >= 3 && heads.every(startsWithIcon), JSON.stringify(heads));
      check(`aisles: "Other" → 🛒, ${CUSTOM_AISLE} → 📦`, heads.includes("🛒 Other") && heads.includes(`📦 ${CUSTOM_AISLE}`), JSON.stringify(heads));
      await nav.openFeeder(p, BASE);
      await p.evaluate(() => [...document.querySelectorAll(".item-picker button")].find((x) => /^aisles?$/i.test(x.textContent.trim()))?.click()); await sleep(800);
      const fheads = await p.evaluate(() => [...document.querySelectorAll(".item-picker .pick-aisle-name")].map((e) => e.textContent.trim()));
      check("aisles: every aisle header in the feeder has an icon", fheads.length >= 3 && fheads.every(startsWithIcon), JSON.stringify(fheads));
      await nav.closeFeeder(p);
      await offList([OTHER_ITEM, CUSTOM_ITEM, "Onions"]);
    }

    // ── meals (B4) ──
    if (PARTS.includes("meals")) {
      // Its own three meals (a dinner, a lunch, one untyped), and one of them reads as having a card photo (the photo read
      // answered with one row for it: the slot takes its photo shape at once) — so a grid row mixes a photo card with
      // photo-less ones, the case Dan saw.
      const me = await p.evaluate(() => window.Clerk?.user?.id);
      const uid = (await rest("GET", `users?select=id&clerk_id=eq.${me}`))[0]?.id;
      for (const [name, occ] of [["Harness Polish Dinner", ["dinner"]], ["Harness Polish Lunch", ["lunch"]], ["Harness Polish Plain", []]]) {
        const got = await rest("POST", "meals?select=id", { household_id: HH, name, base_servings: 1, occasion: occ, created_by: uid });
        mealIds.push(got[0].id);
      }
      await p.setRequestInterception(true);
      photoFake = (r) => {
        if (r.method() === "GET" && /\/rest\/v1\/meal_photos\?/.test(r.url())) {
          return r.respond({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" },
            body: JSON.stringify([{ id: "00000000-0000-4000-8000-00000000f070", meal_id: mealIds[0], meal_cook_id: null, kind: "showcase", thumb_path: "harness/none.jpg", view_path: "harness/none.jpg", uploaded_by: uid, uploaded_at: new Date().toISOString(), width: 800, height: 600, showcased_by: null, showcased_at: null, received_at: null, meal_cooks: null }]) });
        }
        return r.continue().catch(() => {});
      };
      p.on("request", photoFake);
      await p.goto(BASE + "#/plan", { waitUntil: "networkidle2" }); await sleep(2500);
      await p.waitForSelector('.plan-ctl .hdr-action[aria-label="Add a meal to this week"], .plan-welcome-add', { visible: true, timeout: lib.FUNC_MS });
      await p.evaluate(() => (document.querySelector('.plan-ctl .hdr-action[aria-label="Add a meal to this week"]') || document.querySelector(".plan-welcome-add"))?.click());
      await lib.waitSel(p, ".meals-feeder.open", { visible: true }); await sleep(1500);
      // the grid view, if a view switch is offered
      await p.evaluate(() => [...document.querySelectorAll(".meals-feeder button")].find((x) => /^grid$/i.test((x.getAttribute("aria-label") || x.textContent).trim()))?.click()); await sleep(600);
      const g = await p.evaluate(() => {
        const slots = [...document.querySelectorAll(".meals-feeder .lib-slot")].map((s) => { const r = s.getBoundingClientRect(); return { top: Math.round(r.top), h: Math.round(r.height), photo: s.classList.contains("photo"), cloche: !!s.querySelector(".op-nophoto"), emoji: !!s.querySelector(".lib-slot-glyph") || /🍽/.test(s.textContent) }; });
        return slots;
      });
      const rows = {}; g.forEach((s) => { (rows[s.top] = rows[s.top] || []).push(s.h); });
      const uneven = Object.entries(rows).filter(([, hs]) => Math.max(...hs) - Math.min(...hs) > 1);
      check("meals: Add to this week shows meal cards, one with a photo", g.length >= 3 && g.some((x) => x.photo), `${g.length} cards, ${g.filter((x) => x.photo).length} photo`);
      check("meals: every card's image area is the same height across a row (photo or not)", uneven.length === 0, JSON.stringify({ rows: Object.values(rows).slice(0, 4), photos: g.filter((s) => s.photo).length }));
      check("meals: no placeholder is the 🍽️ emoji — the line cloche", g.filter((s) => !s.photo).every((s) => s.cloche && !s.emoji), JSON.stringify(g.filter((s) => !s.photo).slice(0, 4)));
      // a photo-less meal's own page
      const opened = await p.evaluate(() => { const c = [...document.querySelectorAll(".meals-feeder .lib-gcard")].find((x) => x.querySelector(".lib-slot:not(.photo)") && /Harness Polish (Lunch|Plain)/.test(x.textContent)); const btn = c?.querySelector(".lib-gbody, button"); btn?.click(); return !!btn; });
      await sleep(1500);
      const hero = await p.evaluate(() => ({ cloche: !!document.querySelector(".rv-hero .op-nophoto"), emoji: /🍽/.test(document.querySelector(".rv-hero")?.textContent || ""), hero: !!document.querySelector(".rv-hero") }));
      check("meals: a photo-less meal's page shows the cloche (no emoji)", opened && hero.cloche && !hero.emoji, JSON.stringify(hero));
    }
  } catch (e) {
    check("the walk ran to the end", false, e.message);
  } finally {
    if (photoFake) { p.off("request", photoFake); await p.setRequestInterception(false).catch(() => {}); }
    for (const id of mealIds) await rest("PATCH", `meals?id=eq.${id}`, { deleted_at: new Date().toISOString() }).catch((e) => log(`tidy meal: ${e.message}`));
    await offList([...TRIP, OTHER_ITEM, CUSTOM_ITEM, "Onions"]).catch(() => {});
    for (const n of made) { const id = await cid(n).catch(() => null); if (id) await rpc("delete_custom_catalog_item", { p_household_id: HH, p_catalog_item_id: id }).catch((e) => log(`tidy: ${n}: ${e.message}`)); }
  }
  log(`${checks - fails}/${checks} ${fails ? "FAIL" : "ALL PASS"}`);
  b.disconnect();
})().catch((e) => { console.error(e); process.exit(1); });
