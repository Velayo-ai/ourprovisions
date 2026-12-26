// One add: Home's list card (flag on). Empty list → SHOPPING LIST / "Let's build our list." + "+ Add items", which opens the List
// feeder (focused, on List, so Done lands on Our list). With items → "N things to get" + "Open list" → List.
// The card sits near the top: above the On deck card, in its style; the old list line is gone. Adds two items
// through the feeder and takes them back off (stepper −). Empty, the card's subtitle "Everyone in the house can add
// to it." in the meal card's subtitle style (or the landscape tip in its place). In both states the greeting is
// Home's largest text: bigger than every card heading (Playfair regular) and every other text on the page.
// Flag-on build, signed in; local or `remote`.
// CALM HOME (a calm build: data-op-calm-home; SPEC_home_calm "Before calm Home reaches dev"): the same subject on calm
// Home — the Shopping list section first, no cards. Empty: "Let's build our list." and one filled "+ Add items" that
// opens the List feeder (or "All set." with the outline button when the house wrapped up a trip in the last 7 days:
// Amendment 3 D); with items: the one line + "Open list" → List; the greeting the largest text on Home.
const lib = require("../lib.js");
const nav = require("../oneadd-nav.js");
const REMOTE = process.argv[2] === "remote";
const BASE = REMOTE ? lib.DEV_URL : require("./use-local.js").LOCAL_URL;
const { sleep, log, connect, firstPage } = lib;

let checks = 0, fails = 0;
const check = (name, ok, detail = "") => { checks++; if (!ok) fails++; log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`); };

// The greeting against every card heading and every other text on Home (computed font sizes, px).
const sizes = (p) => p.evaluate(() => {
  const g = document.querySelector(".home .home-greeting");
  const px = (e) => parseFloat(getComputedStyle(e).fontSize);
  const heads = [...document.querySelectorAll(".home .deck-title")].map((e) => ({ text: e.textContent.trim(), px: px(e), weight: getComputedStyle(e).fontWeight, family: getComputedStyle(e).fontFamily }));
  let other = { text: null, px: 0 };
  for (const e of document.querySelectorAll(".home *")) {
    if (e === g || g.contains(e) || e.offsetParent === null) continue;
    if (![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
    if (px(e) > other.px) other = { text: e.textContent.trim().slice(0, 40), px: px(e) };
  }
  return { greeting: g && { text: g.textContent.trim(), px: px(g) }, heads, other };
});
const sizeCheck = async (p, state) => {
  const s = await sizes(p);
  check(`${state}: the greeting (${s.greeting?.px}px) is bigger than every card heading; headings Playfair regular, ≈24`,
    !!s.greeting && s.heads.length >= 2 && s.heads.every((h) => h.px < s.greeting.px && h.weight === "400" && /Playfair/.test(h.family) && Math.abs(h.px - 24) <= 1) && Math.abs(s.greeting.px - 28) <= 1,
    JSON.stringify(s.heads.map((h) => `${h.text} ${h.px}px ${h.weight}`)));
  check(`${state}: … and the largest text on the page`, !!s.greeting && s.other.px < s.greeting.px, JSON.stringify(s.other));
};
const readCard = (p) => p.evaluate(() => {
  const c = document.querySelector(".home .home-list-card");
  if (!c) return null;
  const deck = [...document.querySelectorAll(".home .deck")];
  const cs = getComputedStyle(c), ds = deck.find((d) => d !== c);
  return {
    eyebrow: c.querySelector(".deck-eyebrow")?.textContent.trim(), title: c.querySelector(".deck-title")?.textContent.trim(),
    button: c.querySelector(".deck-actions button")?.textContent.trim(), firstCard: deck[0] === c,
    // the meal card's shape (the colour is the highlight's business: teal when empty, sand with items — checked below)
    sameStyle: !!ds && cs.borderRadius === getComputedStyle(ds).borderRadius && c.classList.contains("deck"),
    listLine: !!document.querySelector(".home .home-line"),
  };
});

// The calm build's version of this walk (see the header).
async function calmWalk(p, home) {
  const sec = () => p.evaluate(() => {
    const h = document.querySelector(".home.calm"), s = h && h.querySelector(".calm-list");
    if (!s) return null;
    const t = (e) => (e ? e.textContent.replace(/\s+/g, " ").trim() : null);
    return { first: h.querySelector(".calm-sec") === s, state: s.getAttribute("data-state"), label: t(s.querySelector(".calm-label")), title: t(s.querySelector(".calm-title")),
      subs: [...s.querySelectorAll(":scope > .calm-sub")].map(t), fill: [...s.querySelectorAll(".calm-fill")].map(t), outline: [...s.querySelectorAll(".calm-outline")].map(t), links: [...s.querySelectorAll(".calm-link")].map(t),
      links: [...s.querySelectorAll(".calm-link")].map(t), fills: h.querySelectorAll(".calm-fill").length, cards: h.querySelectorAll(".home-list-card, .deck-eyebrow").length };
  });
  const largest = () => p.evaluate(() => {
    const g = document.querySelector(".home.calm .home-greeting"), px = (e) => parseFloat(getComputedStyle(e).fontSize);
    let other = { text: null, px: 0 };
    for (const e of document.querySelectorAll(".home.calm *")) {
      if (e === g || g.contains(e) || e.offsetParent === null) continue;
      if (![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
      if (px(e) > other.px) other = { text: e.textContent.trim().slice(0, 40), px: px(e) };
    }
    return { greeting: px(g), other };
  });
  let c = await sec();
  check("calm: Shopping list is the first section, no cards and no eyebrows", !!c && c.first && c.label === "Shopping list" && c.cards === 0, JSON.stringify(c));
  if (c && c.state === "build") {
    check("calm, empty: \"Let's build our list.\" and ONE filled button on Home, \"+ Add items\"", c.title === "Let's build our list." && c.fills === 1 && c.fill[0] === "+ Add items", JSON.stringify(c));
    const z = await largest();
    check("calm, empty: the greeting is the largest text on Home", z.other.px < z.greeting, JSON.stringify(z));
    await p.evaluate(() => document.querySelector(".home.calm .calm-list .calm-fill").click());
    await lib.waitSel(p, ".item-picker.open", { visible: true }); await sleep(600);
    const st = await p.evaluate(() => ({ focused: document.activeElement === document.querySelector(".item-picker .item-search-field input"), hash: location.hash }));
    check("calm: + Add items opens the List feeder, its field focused, on List", st.focused && /shop/.test(st.hash), JSON.stringify(st));
    await nav.closeFeeder(p);
    check("calm: … and Done lands on Our list", await p.evaluate(() => !!document.querySelector(".list-header .list-title") && /shop/.test(location.hash)));
  } else if (c && c.state === "shopped") {
    check("calm, empty after a recent trip (Amendment 3 D + 4): \"All set.\", then \"Add items →\" as a text action (no outline), no filled button; beside it only the last trip's link (trip total P18)", c.title === "All set." && c.fills === 0 && c.outline.length === 0 && c.links[0] === "Add items" && (c.links.length === 1 || (c.links.length === 2 && c.links[1] === "How was the last trip?")), JSON.stringify(c));
  } else log(`SKIP  calm: the empty state — the list is not empty here (${c && c.title})`);
  const added = await nav.feederAdd(p, BASE, 2);
  await home();
  c = await sec();
  check("calm, with items: one line (the count or the names) + \"Open list\", no line under it", !!c && c.state === "live" && !!c.title && c.subs.length === 0 && c.links[0] === "Open list", JSON.stringify(c));
  const z = await largest();
  check("calm, with items: the greeting is the largest text on Home", z.other.px < z.greeting, JSON.stringify(z));
  await p.evaluate(() => document.querySelector(".home.calm .calm-list .calm-link").click()); await sleep(1200);
  check("calm: Open list → List", await p.evaluate(() => /shop/.test(location.hash) && !!document.querySelector(".list-header .list-title")));
  return added;
}

(async () => {
  const b = await connect(); const p = await firstPage(b);
  await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const home = async () => { await p.goto(BASE + "#/home", { waitUntil: "networkidle2" }); await sleep(3000); };
  let added = [];
  try {
    await home();
    check("a one-add build", await nav.isOneAdd(p));
    if (await p.evaluate(() => document.querySelector("[data-op-calm-home]")?.getAttribute("data-op-calm-home") === "op-calm-home:on")) {
      added = await calmWalk(p, home);
      throw { calmDone: true };   // the calm walk is the whole walk: on to the tidy and the summary
    }
    // the meal card, nothing on deck: "+ Add a meal" and the empty List's Plan line
    const deck = await p.evaluate(() => { const d = [...document.querySelectorAll(".home .deck")].find((e) => !e.classList.contains("home-list-card")); return d && { title: d.querySelector(".deck-title")?.textContent.trim(), status: d.querySelector(".deck-status")?.textContent.trim(), button: d.querySelector(".deck-primary")?.textContent.trim() }; });
    if (deck && deck.title === "What sounds good?") check("the meal card: \"+ Add a meal\", \"Build or choose a meal, then add what it needs to the list.\"", deck.button === "+ Add a meal" && deck.status === "Build or choose a meal, then add what it needs to the list.", JSON.stringify(deck));
    else log(`SKIP  the meal card's empty state: something is on deck here (${deck && deck.title})`);
    let c = await readCard(p);
    check("the card sits near the top: first card, above On deck, the meal card's style; no list line", !!c && c.firstCard && c.sameStyle && !c.listLine, JSON.stringify(c));
    if (c && c.title === "Let's build our list.") {
      const look = await p.evaluate(() => { const t = document.querySelector(".home .home-list-card .deck-title"), d = [...document.querySelectorAll(".home .deck .deck-title")].find((e) => e !== t), e = document.querySelector(".home .home-list-card .deck-eyebrow"); const f = (x) => x && `${getComputedStyle(x).fontFamily.split(",")[0]} ${getComputedStyle(x).fontWeight} ${getComputedStyle(x).fontSize}`; return { title: f(t), deck: f(d), eyebrowShown: e && e.innerText.trim() }; });
      const sub = await p.evaluate(() => {
        const c = document.querySelector(".home .home-list-card"), s = c.querySelector(".deck-body .deck-status");
        const m = [...document.querySelectorAll(".home .deck")].find((e) => e !== c)?.querySelector(".deck-status");
        const st = (e) => e && (({ fontSize, fontFamily, color, lineHeight }) => ({ fontSize, fontFamily, color, lineHeight }))(getComputedStyle(e));
        return { text: s?.textContent.trim() || null, tip: !!c.querySelector(".home-list-tip"), style: st(s), meal: st(m) };
      });
      if (sub.tip) check("empty, the landscape tip showing: it takes the subtitle's place", sub.text === null, JSON.stringify(sub));
      else check("empty: the subtitle \"Everyone in the house can add to it.\" in the meal card's subtitle style", sub.text === "Everyone in the house can add to it." && !!sub.meal && JSON.stringify(sub.style) === JSON.stringify(sub.meal), JSON.stringify(sub));
      await sizeCheck(p, "empty");
      check("empty: SHOPPING LIST / \"Let's build our list.\" (the deck's title style, as \"What sounds good?\") + \"+ Add items\"", c.button === "+ Add items" && look.eyebrowShown === "SHOPPING LIST" && !!look.title && look.title === look.deck, JSON.stringify({ c, look }));
      const hl = await p.evaluate(() => {
        const c = document.querySelector(".home .home-list-card"), d = [...document.querySelectorAll(".home .deck")].find((e) => e !== c), b = c.querySelector(".deck-actions button");
        const cs = getComputedStyle(c), ds = getComputedStyle(d), bs = getComputedStyle(b);
        return { card: cs.backgroundColor, border: `${cs.borderTopWidth} ${cs.borderTopColor}`, button: bs.backgroundColor, buttonInk: bs.color, deck: ds.backgroundColor, deckBorder: ds.borderTopWidth };
      });
      check("empty: the highlight — light teal fill, teal border, a teal \"+ Add items\"; ON DECK stays sand (one highlight)",
        hl.card === "rgb(227, 241, 238)" && hl.border === "2px rgb(19, 135, 124)" && hl.button === "rgb(19, 135, 124)" && hl.buttonInk === "rgb(255, 255, 255)" && hl.deck !== hl.card && hl.deckBorder === "0px", JSON.stringify(hl));
      await p.evaluate(() => document.querySelector(".home .home-list-card .deck-actions button").click());
      await lib.waitSel(p, ".item-picker.open", { visible: true }); await sleep(600);
      const st = await p.evaluate(() => ({ focused: document.activeElement === document.querySelector(".item-picker .item-search-field input"), hash: location.hash }));
      check("+ Add items opens the List feeder, its field focused, on List", st.focused && /shop/.test(st.hash), JSON.stringify(st));
      await nav.closeFeeder(p);
      check("… and Done lands on Our list", await p.evaluate(() => !!document.querySelector(".list-header .list-title") && /shop/.test(location.hash)));
    } else log(`SKIP  the empty state: the list is not empty here (${c && c.title})`);
    added = await nav.feederAdd(p, BASE, 2);
    await home();
    c = await readCard(p);
    const n = c && Number((c.title.match(/^(\d+) things? to get$/) || [])[1]);
    check("with items: \"N things to get\" + \"Open list\"", !!c && n >= 2 && c.button === "Open list", JSON.stringify(c));
    check("with items: no subtitle", await p.evaluate(() => !document.querySelector(".home .home-list-card .deck-body .deck-status")));
    await sizeCheck(p, "with items");
    const sand = await p.evaluate(() => { const c = document.querySelector(".home .home-list-card"), d = [...document.querySelectorAll(".home .deck")].find((e) => e !== c); return { hl: c.classList.contains("hl"), card: getComputedStyle(c).backgroundColor, deck: getComputedStyle(d).backgroundColor }; });
    check("with items: sand, like ON DECK (no highlight)", !sand.hl && sand.card === sand.deck, JSON.stringify(sand));
    await p.evaluate(() => document.querySelector(".home .home-list-card .deck-actions button").click()); await sleep(1200);
    check("Open list → List", await p.evaluate(() => /shop/.test(location.hash) && !!document.querySelector(".list-header .list-title")));
  } catch (e) {
    if (!(e && e.calmDone)) check("the walk ran to the end", false, e.message);
  } finally {
    if (added.length) log(`tidied: ${JSON.stringify(await nav.feederZero(p, BASE, added))} back to 0`);
  }
  log(`${checks - fails}/${checks} ${fails ? "FAIL" : "ALL PASS"}`);
  b.disconnect();
})().catch((e) => { console.error(e); process.exit(1); });
