// SHEETS IN THE DESKTOP FRAME (2026-11-30, Dan: "the Edit Ask sheet's footer is cut off at the bottom of the phone
// frame"). Each sheet / modal is opened on a fresh page load in three views — desktop 1280×800, desktop 1280×700
// (a shorter window), phone 390×844 — and its Close and its footer buttons must be FULLY inside what can be seen: the
// phone frame on a desktop (the window on a phone) and every clipping ancestor (overflow hidden / auto / clip), and
// the topmost element at their centre (nothing covers them). On a desktop no scrolling first: in the frame the footer
// is always visible (Dan, 2026-11-30). On a phone (unchanged by the fix) a footer may sit at the end of a scrolling
// sheet: it passes when scrolling it into view shows it whole and uncovered ("reached by scrolling").
// A sheet the walk can't open is a FAIL with the reason, never a silent skip.
// THE KEYBOARD (Dan's iPhone 2026-12-06, the Profile sheet behind the keyboard in the home-screen app): in the phone view,
// each sheet with a text field has its first field focused, then the keyboard is emulated by shrinking the visual
// viewport (window.visualViewport is wrapped on every document: it reads the real one, minus __opKb(px) from its
// height, and fires resize). The field must sit wholly inside the visible area and on top, and the sheet must drop back
// when the field blurs and the keyboard closes. What it can't emulate: iOS's own pan of the layout viewport
// (offsetTop > 0), the standalone app's layout viewport, the form / autofill bar's height — the phone check is Dan's.
// Sheets: View & filter · New ask · Edit ask · New meal · recipe view · Edit meal · Give · place panel (Invite aboard)
// · Edit place · account · Wrap up · Already on hand (when the meal's set-up allows it).
// Writes (the dev test house, normal app use): one meal "Sheet walk" (made in the New meal sheet, then deleted by the
// reset), one item on the list and checked (for Wrap up; never wrapped). Every run starts from a reset (runwalk).
// Signed in; a local build (node -r ./local/use-local.js …) or the dev URL / OP_BASE_URL with `remote`.
// THE DESKTOP NEEDS A DESKTOP CHROME (2026-11-30): headless Chrome 158 ignores CDP's hover / pointer emulation, and the
// fix's rule is (hover: hover) and (pointer: fine). So the desktop views run in a harness Chrome started with Blink's
// own settings, the phone view in the usual one, and each view first checks the media it claims — a mismatch is a FAIL:
//   OP_PORT=9336 OP_PROFILE=profile-desk OP_CHROME_FLAGS="--blink-settings=primaryPointerType=4,availablePointerTypes=4,primaryHoverType=2,availableHoverTypes=2" \
//     OP_SHEET_VIEWS=desktop OP_RESET=remote bash runwalk.sh "… desktop" node local/sheet-frame.js remote
//   OP_SHEET_VIEWS=phone OP_RESET=remote bash runwalk.sh "… phone" node local/sheet-frame.js remote
const lib = require("../lib.js");
const nav = require("../oneadd-nav.js");
const REMOTE = process.argv[2] === "remote";
const BASE = REMOTE ? lib.DEV_URL : require("./use-local.js").LOCAL_URL;
const { sleep, log, connect, firstPage } = lib;
const ONLY = process.env.OP_SHEETS ? new Set(process.env.OP_SHEETS.split(",")) : null;
const MEAL = "Sheet walk";

let checks = 0, fails = 0;
const check = (name, ok, detail = "") => { checks++; if (!ok) fails++; log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`); };

const VIEWS = [
  { name: "desktop 1280×800", vp: { width: 1280, height: 800, deviceScaleFactor: 1, isMobile: false, hasTouch: false }, media: [{ name: "hover", value: "hover" }, { name: "pointer", value: "fine" }], desk: true },
  { name: "desktop 1280×700", vp: { width: 1280, height: 700, deviceScaleFactor: 1, isMobile: false, hasTouch: false }, media: [{ name: "hover", value: "hover" }, { name: "pointer", value: "fine" }], desk: true },
  { name: "phone 390×844", vp: { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, media: [{ name: "hover", value: "none" }, { name: "pointer", value: "coarse" }], desk: false },
];
const DESK_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36";

// In the page: the dialog (a CSS selector, or the scrolling ancestor of a button with this text), its close and its
// footer buttons, each tested for being wholly visible and on top.
const measure = (p, spec, reach = false) => p.evaluate((spec, reach) => {
  document.querySelectorAll("vercel-live-feedback").forEach((e) => e.remove());   // a preview's toolbar, not the app
  const byText = (re) => [...document.querySelectorAll("button, div, span, h2, h3")].find((b) => new RegExp(re).test(b.textContent.trim()) && b.offsetParent);
  let d = null;
  if (spec.dialog) d = [...document.querySelectorAll(spec.dialog)].find((e) => e.getBoundingClientRect().height > 0) || null;
  if (!d && spec.dialogByText) {
    let e = byText(spec.dialogByText);
    while (e && e !== document.body) { const cs = getComputedStyle(e); if (/(auto|scroll)/.test(cs.overflowY)) break; e = e.parentElement; }
    d = e && e !== document.body ? e : null;
  }
  if (!d) return { open: false };
  const frame = document.querySelector(".phone-frame");
  const framed = !!frame && getComputedStyle(frame).position === "fixed";
  const fr = framed ? frame.getBoundingClientRect() : { top: 0, left: 0, right: innerWidth, bottom: innerHeight };
  const vis = (el) => {
    const r = el.getBoundingClientRect();
    const c = { top: Math.max(0, fr.top), left: Math.max(0, fr.left), right: Math.min(innerWidth, fr.right), bottom: Math.min(innerHeight, fr.bottom) };
    for (let a = el.parentElement; a && a !== document.documentElement; a = a.parentElement) {
      const cs = getComputedStyle(a);
      if (/(hidden|auto|scroll|clip)/.test(cs.overflowY) || /(hidden|auto|scroll|clip)/.test(cs.overflowX)) {
        const b = a.getBoundingClientRect();
        c.top = Math.max(c.top, b.top); c.left = Math.max(c.left, b.left); c.right = Math.min(c.right, b.right); c.bottom = Math.min(c.bottom, b.bottom);
      }
    }
    const inside = r.height > 0 && r.top >= c.top - 1 && r.bottom <= c.bottom + 1 && r.left >= c.left - 1 && r.right <= c.right + 1;
    const hit = document.elementFromPoint((r.left + r.right) / 2, (Math.max(r.top, c.top) + Math.min(r.bottom, c.bottom)) / 2);
    const onTop = !!hit && (hit === el || el.contains(hit));
    const desc = (e) => e ? `${e.tagName.toLowerCase()}${e.className && typeof e.className === "string" ? "." + e.className.trim().split(/\s+/).slice(0, 2).join(".") : ""}` : null;
    return { ok: inside && onTop, inside, onTop, label: (el.getAttribute("aria-label") || el.textContent || "").trim().slice(0, 24),
      y: [Math.round(r.top), Math.round(r.bottom)], clip: [Math.round(c.top), Math.round(c.bottom)], ...(onTop ? {} : { hit: desc(hit) }) };
  };
  const visReach = (el) => { const v = vis(el); if (v.ok || !reach) return v; el.scrollIntoView({ block: "nearest" }); const w = vis(el); return { ...w, reached: w.ok }; };
  const close = spec.close === false ? null : d.querySelector(spec.close || ".sheet-close");
  let foot = [];
  if (spec.footerText) foot = [...d.querySelectorAll("button")].filter((b) => b.offsetParent && new RegExp(spec.footerText).test(b.textContent.trim()));
  else if (spec.footer) foot = [...d.querySelectorAll(spec.footer)].filter((b) => b.offsetParent);
  else if (spec.footer !== false) { const bs = [...d.querySelectorAll("button")].filter((b) => b.offsetParent && !b.classList.contains("sheet-close")); foot = bs.length ? [bs[bs.length - 1]] : []; }
  const dr = d.getBoundingClientRect();
  return { open: true, framed, frame: [Math.round(fr.top), Math.round(fr.bottom)], sheet: [Math.round(dr.top), Math.round(dr.bottom)],
    wantClose: spec.close !== false, close: close ? vis(close) : null, footer: foot.map(visReach), wantFooter: spec.footer !== false };
}, spec, reach);

// THE CLOSE-✕ STANDARD (Dan 2026-12-07): every sheet, card and modal has SheetClose (.sheet-close) top-right. Click the
// open sheet's own ✕ (found as measure finds the dialog); true if there was one to click.
const clickX = (p, spec) => p.evaluate((spec) => {
  const byText = (re) => [...document.querySelectorAll("button, div, span, h2, h3")].find((b) => new RegExp(re).test(b.textContent.trim()) && b.offsetParent);
  let d = null;
  if (spec.dialog) d = [...document.querySelectorAll(spec.dialog)].find((e) => e.getBoundingClientRect().height > 0) || null;
  if (!d && spec.dialogByText) {
    let e = byText(spec.dialogByText);
    while (e && e !== document.body) { const cs = getComputedStyle(e); if (/(auto|scroll)/.test(cs.overflowY)) break; e = e.parentElement; }
    d = e && e !== document.body ? e : null;
  }
  const x = d && [...d.querySelectorAll(spec.close || ".sheet-close")].filter((e) => e.getClientRects().length).pop();
  if (!x) return false;
  x.click(); return true;
}, spec);

(async () => {
  const b = await connect(); const p = await firstPage(b);
  const cdp = await p.createCDPSession();
  // a Vercel preview's feedback toolbar never sits over the app in this walk (hosting chrome; see fresh())
  await p.evaluateOnNewDocument(() => {
    const css = "vercel-live-feedback{display:none!important}";
    const add = () => { const st = document.createElement("style"); st.textContent = css; (document.head || document.documentElement).appendChild(st); };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", add); else add();
  });
  // the keyboard emulation (see the header): the real visualViewport, minus __opKb(px) from its height
  await p.evaluateOnNewDocument(() => {
    const real = window.visualViewport; if (!real) return;
    const et = new EventTarget(); let kb = 0;
    const fake = {
      get height() { return real.height - kb; }, get width() { return real.width; }, get offsetTop() { return real.offsetTop; },
      get offsetLeft() { return real.offsetLeft; }, get pageTop() { return real.pageTop; }, get pageLeft() { return real.pageLeft; }, get scale() { return real.scale; },
      addEventListener: (...a) => { et.addEventListener(...a); real.addEventListener(...a); },
      removeEventListener: (...a) => { et.removeEventListener(...a); real.removeEventListener(...a); },
      dispatchEvent: (e) => et.dispatchEvent(e),
    };
    Object.defineProperty(window, "visualViewport", { configurable: true, get: () => fake });
    window.__opKb = (px) => { kb = px; et.dispatchEvent(new Event("resize")); };
  });
  const KB_PX = 380;   // an iPhone keyboard (~336) plus the form / autofill bar
  // focus the sheet's first text field (or the one `sel` names), raise the keyboard, measure; then blur and lower it
  const kbCheck = async (name, dialogSel, sel) => {
    const r = await p.evaluate(async (dialogSel, sel, KB) => {
      const frame = () => new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)));
      const textish = 'input:not([type]), input[type=text], input[type=search], input[type=email], input[type=number], input[type=tel], input[type=url], textarea';
      const d = dialogSel ? [...document.querySelectorAll(dialogSel)].find((e) => e.getBoundingClientRect().height > 0) : document;
      // sel "after:<text>": the field right after the element whose text is exactly <text> (a sheet without a dialog role)
      const after = sel && sel.startsWith("after:") ? [...document.querySelectorAll("div, label, span")].find((e) => e.offsetParent && e.textContent.trim() === sel.slice(6)) : null;
      const f = after ? after.nextElementSibling : sel ? document.querySelector(sel) : d && [...d.querySelectorAll(textish)].find((e) => e.offsetParent);
      if (!f) return { field: false };
      f.focus();
      await frame();
      const pre = f.getBoundingClientRect();
      window.__opKb(KB);
      await new Promise((res) => setTimeout(res, 250)); await frame();
      const vv = window.visualViewport, q = f.getBoundingClientRect();
      const top = vv.offsetTop, bottom = vv.offsetTop + vv.height;
      const hit = document.elementFromPoint((q.left + q.right) / 2, (q.top + q.bottom) / 2);
      const lift = !!document.querySelector("[data-op-kb-lift]");
      // a layer that follows the keyboard itself (data-op-own-keyboard: the New place card, 2026-12-21) is never lifted
      const own = !!f.closest("[data-op-own-keyboard]");
      const out = { field: true, own, focused: document.activeElement === f, before: Math.round(pre.bottom), y: [Math.round(q.top), Math.round(q.bottom)], visible: [Math.round(top), Math.round(bottom)],
        inside: q.top >= top - 1 && q.bottom <= bottom + 1, onTop: !!hit && (hit === f || f.contains(hit)), lift, wouldHide: pre.bottom > bottom };
      // the whole-screen backdrop (prompt 23093b7): a fitted layer covers below the visible area too (its ::before)
      const L = document.querySelector('[data-op-kb-lift="fit"]');
      if (L) {
        const e = document.elementFromPoint(Math.round(innerWidth / 2), Math.min(innerHeight - 4, Math.round(bottom + 10)));
        out.band = e === L ? "layer" : e ? String(e.className || e.tagName).slice(0, 40) : null;
      }
      f.blur(); window.__opKb(0);
      await new Promise((res) => setTimeout(res, 250)); await frame();
      out.dropped = !document.querySelector("[data-op-kb-lift]") && !document.documentElement.style.getPropertyValue("--op-vv-h");
      return out;
    }, dialogSel, sel || null, KB_PX);
    if (!r.field) { check(`phone · ${name}: keyboard — a text field to focus`, false, "none found"); return; }
    check(`phone · ${name}: keyboard up (${KB_PX}px) — the focused field wholly visible above it, on top${r.own ? " (its own card, not lifted)" : ""}`, r.focused && r.inside && r.onTop && (r.own ? !r.lift : r.lift),
      `${JSON.stringify(r)}${r.wouldHide ? " · without the lift it sat under the keyboard" : ""}`);
    if (r.band !== undefined) check(`phone · ${name}: keyboard up — the backdrop covers the whole screen (below the visible area is the sheet's own layer, never the page)`, r.band === "layer", `below: ${r.band}`);
    check(`phone · ${name}: keyboard down — the sheet drops back`, r.dropped, JSON.stringify(r));
  };
  // CLOSED, NOTHING LEFT LOCKED (ed35698, Dan's iPhone 2026-12-07: the List stopped scrolling until the app was
  // reopened). In the phone view each sheet is closed after its checks: with its text field focused and the keyboard
  // up when it has one (s.kb: the unmount-while-focused path), plainly when it hasn't. Then the page lock count
  // (<html data-op-scroll-locks>, absent = 0) is 0, body and the column carry no inline overflow, no sheet carries
  // data-op-kb-lift and --op-vv-h is gone. The List's own drag after sheets and switches is list-scroll-walk's.
  const lockState = () => p.evaluate(() => {
    const root = document.querySelector(".phone-scroll");
    return { locks: Number(document.documentElement.getAttribute("data-op-scroll-locks") || 0), body: document.body.style.overflow || "",
      root: root ? root.style.overflow || "" : "", lift: document.querySelectorAll("[data-op-kb-lift]").length,
      vvh: document.documentElement.style.getPropertyValue("--op-vv-h") || "",
      open: [...document.querySelectorAll('[role=dialog], .modal-overlay, .ask-editor')].filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== "hidden").length };
  });
  const closedClean = async (s) => {
    let focused = false;
    if (s.kb) {
      if (s.kb.before) await s.kb.before().catch(() => {});
      focused = await p.evaluate((dialogSel, sel) => {
        const textish = 'input:not([type]), input[type=text], input[type=search], input[type=email], input[type=number], input[type=tel], input[type=url], textarea';
        const d = dialogSel ? [...document.querySelectorAll(dialogSel)].find((e) => e.getBoundingClientRect().height > 0) : document;
        const after = sel && sel.startsWith("after:") ? [...document.querySelectorAll("div, label, span")].find((e) => e.offsetParent && e.textContent.trim() === sel.slice(6)) : null;
        const f = after ? after.nextElementSibling : sel ? document.querySelector(sel) : d && [...d.querySelectorAll(textish)].find((e) => e.offsetParent);
        if (!f) return false;
        f.focus(); window.__opKb(380); return document.activeElement === f;
      }, s.kb.dialog, s.kb.sel || null);
      await sleep(400);
    }
    // close: Escape, then the sheet's own Close / Cancel / Done, up to four layers (the recipe view under Edit meal)
    for (let i = 0; i < 4; i++) {
      const st = await lockState();
      if (!st.open && !st.locks) break;
      await p.keyboard.press("Escape").catch(() => {}); await sleep(450);
      const st2 = await lockState();
      if (!st2.open && !st2.locks) break;
      await p.evaluate(() => {
        const vis = (e) => e.getClientRects().length && getComputedStyle(e).visibility !== "hidden";
        // the topmost layer's own Close first (the last in the document), then a Cancel; never a form's action button
        const last = (sel) => [...document.querySelectorAll(sel)].filter(vis).pop();
        const b = last(".sheet-close") || last('button[aria-label="Close"], button[aria-label^="Close"], .rv-close') || last(".modal-cancel")
          || [...document.querySelectorAll("button")].filter(vis).find((x) => /^(Cancel|Done|Close)$/.test(x.textContent.trim()));
        b?.click();
      }).catch(() => {});
      await sleep(600);
    }
    await p.evaluate(() => window.__opKb(0)).catch(() => {}); await sleep(450);
    const st = await lockState();
    check(`phone · ${s.name}: closed${s.kb ? ` with ${focused ? "its field focused and the keyboard up" : "(no field focused)"}` : ""} — nothing left locked (locks 0, body / column free, no lift, no --op-vv-h)`,
      !st.open && st.locks === 0 && !st.body && !st.root && !st.lift && !st.vvh, JSON.stringify(st));
  };
  const { restFor } = require("./rest.js"); const { rest } = restFor(p);
  const fresh = async (hash = "#/shop") => {
    // a real load every time (a hash change alone keeps every open layer and sheet): a fresh query string
    await p.goto(`${BASE}?sf=${Date.now()}${hash}`, { waitUntil: "networkidle2" }); await sleep(2200);
    // A Vercel PREVIEW injects its feedback toolbar (<vercel-live-feedback>) over the page — hosting chrome, not the app
    // (prod and the custom dev domain have none); it covered the Give sheet's Close on a phone (2026-11-30). Gone.
    // It is injected again after load, so it's also hidden on every document (evaluateOnNewDocument, below) and removed
    // right before each measurement.
    await p.evaluate(() => document.querySelectorAll("vercel-live-feedback").forEach((e) => e.remove())).catch(() => {});
    // the new member welcome is retired (2026-12-07): if it ever shows, the walk fails here
    if (await p.$(".list-welcome")) throw new Error("the retired list welcome card showed (2026-12-07: it never should)");
  };
  const clickBtn = (re, scope = "body") => p.evaluate((re, scope) => { const s = document.querySelector(scope) || document.body; const x = [...s.querySelectorAll("button")].find((e) => new RegExp(re).test(e.textContent.trim()) && e.offsetParent); if (x) x.click(); return !!x; }, re, scope);
  const clickSel = (sel) => p.evaluate((sel) => { const x = [...document.querySelectorAll(sel)].find((e) => e.offsetParent || e.getClientRects().length); if (x) x.click(); return !!x; }, sel);
  let oneAdd = false;

  // ── the openers: each returns "ok" or why it couldn't ──
  const openViewFilter = async () => {
    await fresh("#/shop");
    if (await clickSel('button[aria-label="View and filter"]')) { await sleep(900); return "ok"; }
    await fresh("#/browse");
    if (await clickSel('button[aria-label="Filters"]')) { await sleep(900); return "ok"; }
    return "no View & filter / Filters button";
  };
  const mealExists = async () => (await rest("GET", `meals?select=id&name=eq.${encodeURIComponent(MEAL)}&deleted_at=is.null`)).length > 0;
  const openMealsFeeder = async () => {
    await fresh("#/plan");
    await p.evaluate(() => (document.querySelector('.plan-ctl .hdr-action[aria-label="Add a meal to this week"]') || document.querySelector(".plan-welcome-add"))?.click());
    await lib.waitSel(p, ".meals-feeder.open", { visible: true }); await sleep(600);
  };
  const openRecipe = async () => {
    if (!(await mealExists())) return "no meal (New meal didn't save)";
    if (oneAdd) {
      await openMealsFeeder();
      const i = await p.$(".meals-feeder .item-search-field input"); if (i) { await i.type(MEAL, { delay: 10 }); await sleep(800); }
      const hit = await p.evaluate((name) => { const c = [...document.querySelectorAll(".meals-feeder .lib-gcard, .meals-feeder .lib-row")].find((e) => (e.querySelector(".lib-gname, .lib-rname")?.textContent || "") === name); c?.querySelector(".lib-gbody, .lib-rbody")?.click(); return !!c; }, MEAL);
      if (!hit) return "meal card not found in the Meals feeder";
    } else {
      await fresh("#/plan"); await clickBtn("^Meals$"); await sleep(1200);   // a flag-off build: Plan's library
      const hit = await p.evaluate((name) => { const t = [...document.querySelectorAll("*")].find((e) => e.children.length === 0 && e.textContent.trim() === name && e.offsetParent); t?.click(); return !!t; }, MEAL);
      if (!hit) return "meal card not found on Plan";
    }
    try { await lib.waitSel(p, ".rv-edit", { visible: true }); } catch (e) { return "recipe view didn't open"; }
    await sleep(500); return "ok";
  };
  const SHEETS = [
    { key: "view-filter", name: "View & filter", spec: { dialog: '[role=dialog][aria-label="View and filter"], [role=dialog][aria-label="View and organize"]' }, open: openViewFilter },
    { key: "new-ask", name: "New ask", kb: { dialog: '.ask-editor[aria-label="New ask"]' }, spec: { dialog: '.ask-editor[aria-label="New ask"]', footer: ".ask-form-actions button" },
      open: async () => { const r = await openViewFilter(); if (r !== "ok") return r; if (!(await clickBtn("New ask$"))) return "no + New ask"; await sleep(1200); return "ok"; } },
    { key: "edit-ask", name: "Edit ask", spec: { dialog: '.ask-editor[aria-label="Edit ask"]', footer: ".ask-form-actions button" },
      open: async () => { const r = await openViewFilter(); if (r !== "ok") return r; if (!(await clickSel('button[aria-label="Edit this ask"]'))) return "no Edit this ask"; await sleep(2000); return "ok"; } },
    { key: "new-meal", name: "New meal", kb: { dialog: '[role=dialog][aria-label="New meal"]' }, spec: { dialog: '[role=dialog][aria-label="New meal"]', footer: ".modal-actions button" },
      open: async () => {
        if (oneAdd) {
          await openMealsFeeder();
          const i = await p.$(".meals-feeder .item-search-field input"); if (!i) return "no Meals feeder search";
          await i.type(MEAL + (await mealExists() ? " 2" : ""), { delay: 10 }); await sleep(900);
          if (!(await clickSel(".meals-feeder .meal-create"))) return "no \"Create … as a new meal\" row";
        } else {
          await fresh("#/plan"); await clickBtn("^Meals$"); await sleep(1200);   // a flag-off build: Plan's library
          if (!(await clickSel('button[aria-label="Create a new meal"]'))) return "no Create a new meal";
        }
        await sleep(1200); return "ok";
      },
      // after measuring (once, in the first view): save it, so the recipe view, Edit meal and Give have a meal
      after: async () => {
        if (await mealExists()) return;
        await p.evaluate((name) => { const i = document.querySelector('.modal input.modal-input[placeholder="Taco Night"]');
          if (i) { const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set; set.call(i, name); i.dispatchEvent(new Event("input", { bubbles: true })); } }, MEAL);
        await sleep(300);
        await p.evaluate(() => [...document.querySelectorAll(".modal .modal-confirm")].find((e) => /Save Meal/.test(e.textContent))?.click());
        await sleep(3500);
        log(`set-up: the meal "${MEAL}" ${(await mealExists()) ? "saved" : "did NOT save"}`);
      } },
    { key: "recipe", name: "Recipe view", spec: { dialog: '[role=dialog][aria-labelledby="rv-title"]', footer: ".rv-edit" }, open: openRecipe },
    { key: "edit-meal", name: "Edit meal", kb: { dialog: '[role=dialog][aria-label="Edit meal"]' }, spec: { dialog: '[role=dialog][aria-label="Edit meal"]', footer: ".modal-actions button" },
      open: async () => { const r = await openRecipe(); if (r !== "ok") return r; await clickSel(".rv-edit"); await sleep(1200); return "ok"; } },
    { key: "give", name: "Give (gift)", spec: { dialog: ".rv-psheet" },
      open: async () => { const r = await openRecipe(); if (r !== "ok") return r; if (!(await clickSel(".rv-give"))) return "no Give button"; await sleep(1500); return "ok"; } },
    { key: "place", name: "Place panel (Invite aboard)", kb: { dialog: null, sel: 'input[placeholder="e.g. Lake house"]', before: async () => {
        // "+ Create new place" opens the New place card (2026-12-21: components/FieldCard at the top; Invite aboard itself
        // is a share button: no field)
        await p.evaluate(() => { [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === "+ Create new place")?.click(); });
        await sleep(500);
      } }, spec: { dialogByText: "^Your Places$", footerText: "^(Invite aboard|Preparing…|Copied ✓|Share the app|Leave place)" },
      open: async () => { await fresh("#/shop"); if (!(await clickSel('button[aria-label="Manage place"]'))) return "no Manage place"; await sleep(1200); return "ok"; } },
    { key: "edit-place", name: "Edit place", kb: { dialog: null, sel: "after:Place" }, spec: { dialogByText: "^Edit place$", close: false, footerText: "^(Save|Save changes|Cancel)$" },
      open: async () => { await fresh("#/shop"); if (!(await clickSel('button[aria-label="Manage place"]'))) return "no Manage place"; await sleep(1000);
        if (!(await clickSel('button[aria-labelledby^="hh-verb-edit"]'))) return "no edit on the place row"; await sleep(1200); return "ok"; } },
    { key: "account", name: "Account and preferences", kb: { dialog: '[role=dialog][aria-label="Account and preferences"]', before: async () => {
        // the name row opens its field (Dan's case: editing his name)
        await p.evaluate(() => { const d = document.querySelector('[role=dialog][aria-label="Account and preferences"]'); const n = d && [...d.querySelectorAll("div")].find((e) => e.style.cursor === "pointer" && e.style.fontWeight === "600"); n?.click(); });
        await sleep(500);
      } }, spec: { dialog: '[role=dialog][aria-label="Account and preferences"]', footerText: "^Sign out$" },
      open: async () => { await fresh("#/shop"); if (!(await clickSel('button[aria-label="Open profile"]'))) return "no Open profile"; await sleep(1200); return "ok"; } },
    { key: "wrap-up", name: "Wrap up", spec: { dialog: '[role=dialog][aria-label="Wrap up this trip"]', footer: ".modal-cancel, .modal-confirm" },
      open: async () => {
        await fresh("#/shop");
        if (!(await p.$(".list-item .shop-check"))) {
          if (oneAdd) await nav.feederAdd(p, BASE, 2);
          else {   // a flag-off build: two staples from Browse
            await fresh("#/browse");
            await p.evaluate(async () => { const s = (ms) => new Promise((r) => setTimeout(r, ms));
              for (const b of [...document.querySelectorAll("button.add-btn")].filter((b) => b.offsetParent && b.innerText.trim() === "Add").slice(0, 2)) { b.click(); await s(500); } });
            await sleep(1500);
          }
          await fresh("#/shop");
        }
        if (!(await p.$('.list-item .shop-check[aria-checked="true"]')) && !(await p.$("button.wrapbar"))) { await clickSel(".list-item .shop-check"); await sleep(4500); }
        if (!(await clickSel("button.wrapbar"))) return "no Wrap up bar"; await sleep(1200); return "ok";
      } },
  ];

  try {
    await fresh("#/shop");
    oneAdd = await nav.isOneAdd(p);
    log(`build: ${oneAdd ? "one add ON" : "one add off"} · ${BASE}`);
    const want = process.env.OP_SHEET_VIEWS || "all";
    for (const v of VIEWS) {
      if (want !== "all" && (want === "desktop") !== v.desk) continue;
      await p.setViewport(v.vp);
      await p.setUserAgent(v.desk ? DESK_UA : lib.UA);
      await cdp.send("Emulation.setEmulatedMedia", { features: v.media });
      await fresh("#/shop");
      const isDesk = await p.evaluate(() => matchMedia("(hover: hover) and (pointer: fine)").matches);
      check(`${v.name}: this Chrome reports ${v.desk ? "a desktop" : "a phone"} ((hover: hover) and (pointer: fine) = ${v.desk})`, isDesk === v.desk,
        v.desk ? "start the desktop harness Chrome with OP_CHROME_FLAGS (see the header)" : "this Chrome was started as a desktop");
      if (isDesk !== v.desk) continue;
      for (const s of SHEETS) {
        if (ONLY && !ONLY.has(s.key)) continue;
        let why;
        try { why = await s.open(); } catch (e) { why = e.message.slice(0, 80); }
        if (why !== "ok") { check(`${v.name} · ${s.name}: opens`, false, why); continue; }
        // let a sheet's open animation finish (never an infinite one, e.g. the beacon: capped at 1.5 s)
        await p.evaluate(() => Promise.race([Promise.all(document.getAnimations().filter((a) => a.effect?.getTiming?.().iterations !== Infinity).map((a) => a.finished.catch(() => {}))), new Promise((r) => setTimeout(r, 1500))])).catch(() => {});
        const m = await measure(p, s.spec, !v.desk);
        if (!m.open) { check(`${v.name} · ${s.name}: opens`, false, "no dialog after the opener"); continue; }
        const frameNote = `${m.framed ? "frame" : "window"} ${m.frame.join("–")} · sheet ${m.sheet.join("–")}`;
        if (m.wantClose) check(`${v.name} · ${s.name}: Close fully visible`, !!m.close?.ok, m.close ? `${JSON.stringify(m.close)} · ${frameNote}` : `no close · ${frameNote}`);
        if (m.wantFooter) {
          const bad = m.footer.filter((f) => !f.ok);
          const reached = m.footer.filter((f) => f.reached).map((f) => f.label);
          check(`${v.name} · ${s.name}: footer ${v.desk ? "always visible" : "visible"} (${m.footer.map((f) => f.label).join(" / ") || "none"})`, m.footer.length > 0 && bad.length === 0,
            `${bad.length ? JSON.stringify(bad) : reached.length ? `reached by scrolling: ${reached.join(" / ")}` : "all in"} · ${frameNote}`);
        }
        // the ✕ closes it, and nothing is left locked (then, on a phone, it's opened again for the keyboard checks)
        if (m.wantClose && m.close) {
          const clicked = await clickX(p, s.spec); await sleep(700);
          const after = await measure(p, s.spec, false); const st = await lockState();
          check(`${v.name} · ${s.name}: its ✕ closes it, nothing left locked`, clicked && !after.open && st.locks === 0 && !st.body && !st.root, JSON.stringify({ clicked, open: after.open, ...st }));
          if ((!v.desk && s.kb) || s.after) {   // the keyboard checks, or a set-up step, need it open: open it again
            let again; try { again = await s.open(); } catch (e) { again = e.message.slice(0, 80); }
            if (again !== "ok") { check(`${v.name} · ${s.name}: opens again`, false, again); continue; }
            await sleep(600);
          } else continue;   // closed by its ✕ and checked clean: nothing more for this sheet
        }
        if (!v.desk && s.kb) { if (s.kb.before) await s.kb.before(); await kbCheck(s.name, s.kb.dialog, s.kb.sel); }
        if (s.after) await s.after();
        if (!v.desk) await closedClean(s);
      }
    }
  } catch (e) {
    check("the walk ran to the end", false, e.message);
  } finally {
    await p.setViewport(lib.VIEWPORT).catch(() => {});
    await cdp.send("Emulation.setEmulatedMedia", { features: [] }).catch(() => {});
    await p.goto(BASE + "#/home", { waitUntil: "networkidle2" }).catch(() => {});
  }
  log(`${checks - fails}/${checks} ${fails ? "FAIL" : "ALL PASS"}`);
  b.disconnect();
})().catch((e) => { console.error(e); process.exit(1); });
