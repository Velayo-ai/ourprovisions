/* eslint-disable testing-library/no-node-access, testing-library/no-container --
   Home is audited as raw DOM: its sections, their labels and buttons, in order. */
// Run: CI=true npx react-scripts test --watchAll=false src/HomeCalm
//
// Calm Home (SPEC_home_calm, prompt cd20625; an experiment on exp/calm-home behind CALM_HOME_ENABLED). Home takes a
// `calm` prop only when the flag is on; these tests render both shapes, so they hold whichever way the suite runs.
import { render, fireEvent } from "@testing-library/react";
import fs from "fs";
import path from "path";

jest.mock("@splunk/otel-web", () => ({ __esModule: true, default: { init: () => {}, setGlobalAttributes: () => {} } }));
jest.mock("@splunk/otel-web-session-recorder", () => ({ __esModule: true, default: { init: () => {} } }));
const { Home } = require("./App");
const { CALM_HOME_ENABLED, CALM_HOME_FLAG_MARKER } = require("./lib/featureFlags");

const APP = fs.readFileSync(path.join(__dirname, "App.js"), "utf8");
const INDEX = fs.readFileSync(path.join(__dirname, "index.js"), "utf8");
const noop = () => {};
const iso = (n) => { const t = new Date(); t.setHours(12, 0, 0, 0); t.setDate(t.getDate() + n); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`; };
const EV = { id: "e1", kind: "event", hostHouseholdId: "h1", name: "Christmas Eve", startsOn: iso(5), endsOn: iso(5) };
const DECK = { boardMeals: [], boardCards: [], placements: {}, rows: {}, mealById: {}, cookedIds: new Set(), busyMealId: null, switching: false,
  holdNight: true, onAdd: noop, onView: noop, onLockIn: noop, onCooked: noop, onSkip: noop, onSwitch: noop, onLeftovers: noop, onOut: jest.fn(), onOther: noop };
const LIST = { total: 17, open: 17, checked: 0, onAdd: noop, onOpen: noop };
// Text nodes in document order, joined by a space (a title and its "Next in your week" are two spans).
const text = (el) => {
  if (!el) return null;
  const w = el.ownerDocument.createTreeWalker(el, 4), out = [];
  while (w.nextNode()) out.push(w.currentNode.nodeValue);
  return out.join(" ").replace(/\s+/g, " ").trim();
};

describe("flag off: today's Home, unchanged", () => {
  test("no calm prop → today's structure: cards, eyebrows, no labels, no rules", () => {
    const { container: c } = render(<Home firstName="Dan" ready deck={DECK} list={{}} listCard={LIST} />);
    expect(c.querySelector(".home.calm")).toBeNull();
    expect([...c.querySelectorAll(".home > .deck")].map((d) => d.className)).toEqual(["deck home-list-card", "deck"]);
    expect([...c.querySelectorAll(".deck-eyebrow")].map(text)).toEqual(["Shopping list", "On deck"]);
    expect(c.querySelectorAll(".calm-label, .calm-sec, .calm-link, .calm-fill")).toHaveLength(0);
    expect(text(c.querySelector(".hold-night-label"))).toBe("OR HOLD A NIGHT");
  });
  test("the marker: op-calm-home:on only in a build with the variable set; the root carries it only then", () => {
    expect(CALM_HOME_FLAG_MARKER).toBe(CALM_HOME_ENABLED ? "op-calm-home:on" : "op-calm-home:" + (process.env.REACT_APP_FEATURE_CALM_HOME || "off"));
    expect(APP).toContain("data-op-calm-home={CALM_HOME_ENABLED ? CALM_HOME_FLAG_MARKER : undefined}");
  });
  test("calm Home, Lettering and its fonts are all behind the flag", () => {
    expect(APP).toContain("calm={calmFigures ? {");
    expect(APP).toContain("const calmFigures = useMemo(() => (CALM_HOME_ENABLED ? allViewFigures({");
    expect(APP).toContain("{CALM_HOME_ENABLED && (\n                <div className=\"op-lettering\"".replace(/\n/g, APP.includes("\r\n") ? "\r\n" : "\n"));
    expect(INDEX).toContain("if (CALM_HOME_ENABLED) { loadContentFont(); applyLettering(readLettering()); }");
  });
  // Round 3 type sizes (Dan 2026-12-22): headings start smaller and grow less; small text keeps its full growth.
  test("type sizes: greeting 30 k .2, every headline 22 k .45, labels 20 k .35, wordmark by wordmarkLook; XXL headline > small text", () => {
    expect(APP).toContain(".home.calm .home-greeting { font-family: 'Newsreader', Georgia, serif; font-weight: 400; font-size: calc(30px * (1 + (var(--op-text-scale) - 1) * 0.2));");
    expect(APP).toContain(".home.calm .calm-title, .home.calm .deck-title { margin: calc(6px + 0.025em) 0 0; font-family: 'Newsreader', Georgia, serif; font-weight: 400; font-size: calc(22px * (1 + (var(--op-text-scale) - 1) * 0.45));");
    expect(APP).toContain("font-size: calc(var(--op-household-size, 20px) * (1 + (var(--op-text-scale) - 1) * 0.35));");
    // Every label → headline gap is Shopping list's (Dan 2026-12-23): margin + half-leading = 6 px + 0.125 em for each.
    expect(APP).toContain(".home.calm .deck-title { line-height: 1.15; margin-top: calc(6px + 0.05em); }");
    expect(APP).toContain(".home.calm .calm-list .calm-title { margin-top: 6px; line-height: 1.25;");
    for (const [m, lh] of [[0, 1.25], [0.025, 1.2], [0.05, 1.15]]) expect(m + (lh - 1) / 2).toBeCloseTo(0.125, 10);
    expect(APP).toContain("fontSize: bannerLook.fontSize,");   // Amendment 3 C replaces Amendment 2 E's 26 px
    // No other calm headline rule sets its own size.
    expect(APP).not.toMatch(/\.home\.calm \.(calm-title|deck-title|calm-list \.calm-title)[^{]*\{[^}]*font-size: calc\((24|26)px/);
    const at = (px, k, s) => px * (1 + (s - 1) * k);
    for (const s of [0.9, 1, 1.2, 1.45, 1.75]) {
      expect(at(22, 0.45, s)).toBeGreaterThan(15 * s);   // headline over the Lato status / sub line
      expect(at(30, 0.2, s)).toBeGreaterThan(26);         // the greeting stays the largest line, over the wordmark
    }
  });
});

describe("calm Home (C6)", () => {
  const calmHome = (over = {}) => render(<Home firstName="Test" ready deck={DECK} list={{}} listCard={LIST}
    eventCard={over.event === false ? null : { ev: EV, countdown: "In 5 days", count: 9, shoppedAt: null, onOpen: noop, onAdd: noop, onMore: noop }}
    calm={{ list: { ...LIST, line: "17 things to get, all in budget.", ...(over.list || {}) }, ...(over.share !== undefined ? { eventShare: () => over.share } : {}) }} />);

  test("Shopping list, Coming up, On deck tonight, in that order; no cards, no eyebrows", () => {
    const { container: c } = calmHome();
    expect(c.querySelector(".home.calm")).not.toBeNull();
    expect([...c.querySelectorAll(".calm-label")].map(text)).toEqual(["Shopping list", "Coming up", "On deck tonight"]);
    expect(c.querySelectorAll(".deck-eyebrow, .home-list-card, .deck-primary.hl-add")).toHaveLength(0);
  });
  test("the list says one thing (Amendment 2 A): the line, no count line, no budget line, no figure; Open list", () => {
    const { container: c } = calmHome();
    const s = c.querySelector(".calm-list");
    expect(text(s.querySelector(".calm-title"))).toBe("17 things to get, all in budget.");
    expect(s.querySelectorAll(".calm-sub, .calm-budget, .calm-count-line, .op-budget, .budget-line")).toHaveLength(0);
    expect(s.textContent).not.toMatch(/\$/);
    expect(s.querySelector(".over, .spare")).toBeNull();
    expect([...s.querySelectorAll("button")].map(text)).toEqual(["Open list"]);
  });
  test("no line handed in: the count alone", () => {
    const { container: c } = calmHome({ list: { line: null } });
    expect(text(c.querySelector(".calm-list .calm-title"))).toBe("17 things to get.");
  });
  test("Coming up: the name, the caps date line, the count, Open event list", () => {
    const { container: c } = calmHome();
    const s = c.querySelector(".calm-event");
    expect(text(s.querySelector(".calm-title"))).toBe("Christmas Eve");
    expect(text(s.querySelector(".calm-caps"))).toMatch(/^IN 5 DAYS · [A-Z]+DAY, [A-Z]{3} \d{1,2}$/);
    expect(text(s.querySelector(".calm-sub.op-event-status"))).toBe("9 things to get");   // Amendment 1 A: the quiet Lato line
    expect(s.querySelector(".calm-count")).toBeNull();
    expect([...s.querySelectorAll("button")].map(text)).toEqual(["Open event list"]);
  });
  test("Coming up, counted in the list's line (Dan 2026-12-23): \"9 of those 17\" / \"All 17 are for this\"; null keeps today's", () => {
    const status = (over) => text(calmHome(over).container.querySelector(".calm-event .op-event-status"));
    expect(status({ share: "9 of those 17" })).toBe("9 of those 17");
    expect(status({ share: "All 17 are for this" })).toBe("All 17 are for this");
    expect(status({ share: null })).toBe("9 things to get");
    expect(status({})).toBe("9 things to get");   // no eventShare handed in
  });
  test("Coming up, shopped (Dan 2026-12-23): \"All set. Shopped today.\", the Shopping list section's words, not \"All set · shopped today\"", () => {
    const at = (daysAgo) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - daysAgo); return d.toISOString(); };
    const shopped = (shoppedAt, share) => text(render(<Home firstName="T" ready deck={DECK} list={{}} listCard={LIST}
      eventCard={{ ev: EV, countdown: "In 5 days", count: 0, shoppedAt, onOpen: noop, onAdd: noop, onMore: noop }}
      calm={{ list: { ...LIST }, ...(share ? { eventShare: () => share } : {}) }} />).container.querySelector(".calm-event .op-event-status"));
    expect(shopped(at(0))).toBe("All set. Shopped today.");
    expect(shopped(at(1))).toBe("All set. Shopped yesterday.");
    expect(shopped(at(0), "3 of those 5")).toBe("All set. Shopped today.");   // a share is for a live list only
    expect(APP).toContain("eventShare: calmShareFor,");
    expect(APP).toContain("counted: hostedEvents.some((h) => h.id === evId),");
  });
  test("family news (SPEC_trip_records §4): one line between the date and Shopping list, swiped away with Clear", () => {
    const onClear = jest.fn();
    const { container: c } = render(<Home firstName="T" ready deck={DECK} list={{}} listCard={LIST}
      calm={{ list: { ...LIST, line: null }, news: { id: "t1", text: "Dan went shopping at Market Basket.", onClear } }} />);
    const n = c.querySelector(".calm-news");
    expect(text(n)).toBe("Dan went shopping at Market Basket.");
    expect(n.classList.contains("op-name")).toBe(true);   // masked in replay
    const h = c.querySelector(".home.calm");
    const order = [...h.querySelectorAll(".home-date, .calm-news, .calm-label")].map((e) => e.className.split(" ")[0]);
    expect(order.slice(0, 3)).toEqual(["home-date", "calm-news", "calm-label"]);
    expect(n.closest(".calm-news-wrap").querySelectorAll("button, a, .calm-label")).toHaveLength(0);   // no label, no arrow
    expect(c.querySelector(".calm-news-wrap").textContent).toContain("Clear");   // the swipe's panel
    // the panel (Dan 2026-12-23): square, edge to edge, the deck's sand, "Clear" in the quiet brown; 44 px of swipe
    // taken out of the 20 / 24 margins, so the line and what's under it don't move
    expect(APP).toContain('<SwipeToRemove onRemove={calm.news.onClear} removeLabel="Clear" panelColor={NEWS_PANEL.bg} style={NEWS_SQUARE}');
    expect(APP).toContain('const NEWS_PANEL = { bg: "#F1E7D8", ink: "#6F5A45" };');
    const wrap = c.querySelector(".calm-news-wrap > div");
    expect(wrap.style.borderRadius).toBe("0");
    const panel = wrap.firstChild;
    expect(panel.style.background).toBe("rgb(241, 231, 216)");
    expect(panel.style.borderRadius).toBe("0");
    expect(panel.querySelector("span").style.color).toBe("rgb(111, 90, 69)");
    expect(APP).toContain(".home.calm { --news-pad: max(0px, calc((44px - 18px * (1 + (var(--op-text-scale) - 1) * 0.45) * 1.3) / 2)); }");
    expect(APP).toContain(".home.calm .calm-news-wrap { margin: calc(20px - var(--news-pad)) -22px 0; }");
    expect(APP).toContain(".home.calm .calm-news-wrap ~ .calm-sec:first-of-type { margin-top: calc(24px - var(--news-pad)); }");
    expect(APP).toContain(".home.calm .calm-news { margin: 0; padding: var(--news-pad) 22px; background: #FAF4EC;");
    expect(APP).toContain("font-family: 'Newsreader', Georgia, serif; font-weight: 400; font-size: calc(18px * (1 + (var(--op-text-scale) - 1) * 0.45)); line-height: 1.3; color: #2B211B;");
    expect(APP).toContain("-webkit-line-clamp: 2;");
    // no news: nothing between the date and the list
    const none = calmHome().container;
    expect(none.querySelector(".calm-news, .calm-news-wrap")).toBeNull();
  });
  test("family news is read with lib/familyNews's columns, for the open place (an event: only its own)", () => {
    expect(APP).toContain('supabase.from("trip_records").select(FAMILY_NEWS_SELECT)');
    expect(APP).toContain("(openEvent ? [household.id] : [household.id, ...hostedEvents.map((e) => e.id)])");
    expect(APP).toContain("const newsPlaces = CALM_HOME_ENABLED && view === \"home\" && household?.id");
    expect(APP).toContain('.gte("wrapped_at", startOfToday()).not("provision_cycles.closed_at", "is", null)');
  });
  test("no upcoming event: no Coming up, no empty heading", () => {
    const { container: c } = calmHome({ event: false });
    expect([...c.querySelectorAll(".calm-label")].map(text)).toEqual(["Shopping list", "On deck tonight"]);
  });
  test("the new household: one filled button (+ Add items), the invite beside it, + Add a meal as an outline", () => {
    const { container: c } = calmHome({ event: false, list: { total: 0, open: 0, checked: 0, line: null, shoppedAt: null, onInvite: noop } });
    const s = c.querySelector(".calm-list");
    expect(text(s.querySelector(".calm-title"))).toBe("Let's build our list.");
    expect(text(s.querySelector(".calm-sub"))).toBe("Everyone in the house can add to it.");
    expect(s.querySelector(".calm-title.big")).toBeNull();   // 22 px like the headline (Amendment 1 A)
    expect([...c.querySelectorAll(".calm-fill")].map(text)).toEqual(["+ Add items"]);
    expect(text(s.querySelector(".calm-link"))).toBe("Invite your household");
    expect(text(c.querySelector(".deck-primary.add"))).toBe("+ Add a meal");
    expect(text(c.querySelector(".deck-status"))).toBe("Choose a meal and what it needs goes on the list.");
    expect(text(c.querySelector(".hold-night-label"))).toBe("Or hold the night");
    expect([...c.querySelectorAll(".plan-noshop")].map(text)).toEqual(["Leftovers", "Eating out", "Something else"]);
  });
  test("no invite offered (a shared place): no invite link", () => {
    const { container: c } = calmHome({ event: false, list: { total: 0, open: 0, checked: 0, line: null, shoppedAt: null, onInvite: null } });
    expect(c.querySelectorAll(".calm-list .calm-link")).toHaveLength(0);
  });
  // Amendment 1 C (settles Q3): one "Change of plan? →" in place of the swap and "Eating out instead?".
  const meal = { id: "m1", name: "creamy dill pickle pasta", kind: "meal" };
  const pasta2 = { id: "m2", name: "Lemon chicken", kind: "meal" };
  const out = { id: "n1", name: "", kind: "out" };
  const deckOf = (meals, over = {}) => ({ ...DECK, onOut: jest.fn(), onSwitch: jest.fn(), onLeftovers: jest.fn(), ...over, boardMeals: meals, boardCards: meals,
    mealById: Object.fromEntries(meals.map((m) => [m.id, m])), placements: Object.fromEntries(meals.map((m, i) => [m.id, { sortOrder: i }])) });
  const change = (c) => [...c.querySelectorAll(".calm-link")].find((b) => text(b) === "Change of plan?");
  test("a meal, no next night: Change of plan? opens the three choices in place; a second tap closes them", () => {
    const deck = deckOf([meal]);
    const { container: c } = render(<Home firstName="Test" ready deck={deck} list={{}} calm={{ list: LIST }} />);
    expect([...c.querySelectorAll("button")].map(text)).not.toContain("Eating out instead?");
    const link = change(c);
    expect(link).toBeTruthy();
    expect(c.querySelector(".calm-choices")).toBeNull();
    fireEvent.click(link);
    expect(link.getAttribute("aria-expanded")).toBe("true");
    expect(c.querySelector(".calm-next")).toBeNull();
    expect(c.querySelector(".calm-choices .hold-night-label")).toBeNull();   // no "Or hold the night" here
    expect([...c.querySelectorAll(".plan-noshop")].map(text)).toEqual(["Leftovers", "Eating out", "Something else"]);
    fireEvent.click(link);
    expect(c.querySelector(".calm-choices")).toBeNull();
    fireEvent.click(link);
    fireEvent.click([...c.querySelectorAll(".plan-noshop")].find((b) => text(b) === "Eating out"));
    expect(deck.onOut).toHaveBeenCalledTimes(1);
    expect(deck.onSwitch).not.toHaveBeenCalled();
  });
  test("a meal with a meal next: one link (no swap button); the next night is its own row and swaps", () => {
    const deck = deckOf([meal, pasta2]);
    const { container: c } = render(<Home firstName="Test" ready deck={deck} list={{}} calm={{ list: LIST }} />);
    expect(c.querySelectorAll(".deck-switch")).toHaveLength(0);
    expect([...c.querySelectorAll(".deck .calm-link")].map(text)).toEqual(["Change of plan?"]);
    fireEvent.click(change(c));
    expect(text(c.querySelector(".calm-next"))).toBe("Lemon chicken Next in your week");
    expect([...c.querySelectorAll(".plan-noshop")].map(text)).toEqual(["Leftovers", "Eating out", "Something else"]);
    fireEvent.click(c.querySelector(".calm-next"));
    expect(deck.onSwitch).toHaveBeenCalledTimes(1);
    expect(c.querySelector(".calm-choices")).toBeNull();
  });
  test("a meal with Eating out next: shown once, as its button with Next in your week; a tap swaps, never adds", () => {
    const deck = deckOf([meal, out]);
    const { container: c } = render(<Home firstName="Test" ready deck={deck} list={{}} calm={{ list: LIST }} />);
    fireEvent.click(change(c));
    expect(c.querySelector(".calm-next")).toBeNull();
    expect([...c.querySelectorAll(".plan-noshop")].map(text)).toEqual(["Leftovers", "Eating out Next in your week", "Something else"]);
    fireEvent.click(c.querySelector(".plan-noshop.next"));
    expect(deck.onSwitch).toHaveBeenCalledTimes(1);
    expect(deck.onOut).not.toHaveBeenCalled();
  });
  test("Eating out tonight with a meal next: the link shows, tonight's kind is left out, the × stays", () => {
    const deck = deckOf([out, pasta2]);
    const { container: c } = render(<Home firstName="Test" ready deck={deck} list={{}} calm={{ list: LIST }} />);
    expect(c.querySelector(".deck-x")).not.toBeNull();
    fireEvent.click(change(c));
    expect(text(c.querySelector(".calm-next"))).toBe("Lemon chicken Next in your week");
    expect([...c.querySelectorAll(".plan-noshop")].map(text)).toEqual(["Leftovers", "Something else"]);
  });
  test("Eating out tonight, nothing next: no link (the × stays)", () => {
    const { container: c } = render(<Home firstName="Test" ready deck={deckOf([out])} list={{}} calm={{ list: LIST }} />);
    expect(change(c)).toBeUndefined();
    expect(c.querySelector(".deck-x")).not.toBeNull();
  });
});

describe("calm Home, Amendment 1 D and the Helm", () => {
  test("D2/D3: the new household keeps its line with the landscape tip; the tip sits under the buttons, no stray ·", () => {
    expect(APP).toMatch(/<p className="calm-sub">\{isEvent \? HOME_LIST_EMPTY_SUB_EVENT : HOME_LIST_EMPTY_SUB\}<\/p>/);
    expect(APP).toContain('{tip && <p className="home-list-tip calm-tip" role="note"><RotatePhoneIcon /><span>{LANDSCAPE_TIP_HOME}</span></p>}');
  });
  test("1 to 3 items: the line names them, no count line; All in the cart keeps its words", () => {
    const { container: c } = render(<Home firstName="T" ready deck={DECK} list={{}} calm={{ list: { ...LIST, total: 2, open: 2, line: "Apples and Carrots, all in budget." } }} />);
    expect(text(c.querySelector(".calm-list .calm-title"))).toBe("Apples and Carrots, all in budget.");
    expect(c.querySelector(".calm-list .calm-sub")).toBeNull();
    const { container: d } = render(<Home firstName="T" ready deck={DECK} list={{}} calm={{ list: { ...LIST, total: 17, open: 0, checked: 17, line: null } }} />);
    expect(text(d.querySelector(".calm-list .calm-title"))).toBe("All 17 in the cart");
  });
  test("the Helm compacts on calm Home only: a marker under the date, the doors' hook; flag off Home passes none", () => {
    const ref = jest.fn();
    const { container: c } = render(<Home firstName="T" ready deck={DECK} list={{}} calm={{ list: LIST }} rowRef={ref} />);
    const marker = c.querySelector(".home-date + .control-row-end");
    expect(marker).not.toBeNull();
    expect(ref).toHaveBeenCalledWith(marker);
    const { container: d } = render(<Home firstName="T" ready deck={DECK} list={{}} listCard={LIST} rowRef={ref} />);
    expect(d.querySelector(".control-row-end")).toBeNull();   // today's Home never renders it
    expect(APP).toContain("compact={scrollCompact && (view !== \"home\" || CALM_HOME_ENABLED)}");
    expect(APP).toContain("rowRef={CALM_HOME_ENABLED ? controlRowRef : null}");
  });
});

// SPEC_home_calm Amendment 3 (Dan 2026-12-23): Home is the front door.
describe("calm Home, Amendment 3", () => {
  const { act } = require("@testing-library/react");
  const at = (daysAgo) => new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000).toISOString();
  const homeWith = (list) => render(<Home firstName="T" ready deck={DECK} list={{}} calm={{ list: { ...LIST, line: null, ...list } }} />);
  describe("the last trip's total: a link, not a box (SPEC_trip_total P18)", () => {
    const ASK = { id: "t1", place: "h1", question: "How did we do at Market Basket?", onKeep: noop, onClear: noop };
    const LINK = "How was the last trip?";
    const row = (c) => [...c.querySelectorAll(".calm-list .calm-actions button")].map(text);
    const tap = (c) => fireEvent.click([...c.querySelectorAll(".calm-list button")].find((b) => text(b) === LINK));
    const field = (c) => c.querySelector("#trip-total-home");
    test("last in the section's own row, in every state; no question and no field until it's tapped", () => {
      for (const [list, want] of [
        [{ total: 17, open: 17 }, ["Open list", LINK]],
        [{ total: 0, open: 0, shoppedAt: at(0) }, ["Add items", LINK]],
        [{ total: 0, open: 0, shoppedAt: null }, ["+ Add items", LINK]],
        [{ total: 0, open: 0, shoppedAt: undefined }, [LINK]],
      ]) {
        const { container: c, unmount } = homeWith({ ...list, tripTotal: ASK });
        expect(row(c)).toEqual(want);
        expect(c.querySelector(".calm-list .calm-add-row")).toBeNull();   // an ended event hides those rows whole
        expect(field(c)).toBeNull();
        expect(c.querySelector(".calm-list").textContent).not.toContain(ASK.question);
        unmount();
      }
    });
    test("a tap opens the question, the field focused in that same tap; the link is gone, Open list stays", () => {
      const { container: c } = homeWith({ tripTotal: ASK });
      let inTap = null;
      const btn = [...c.querySelectorAll(".calm-list button")].find((b) => text(b) === LINK);
      const seen = () => { inTap = document.activeElement && document.activeElement.id; };
      window.addEventListener("click", seen);   // the same event, still on its way up
      fireEvent.click(btn);
      window.removeEventListener("click", seen);
      expect(inTap).toBe("trip-total-home");
      expect(text(c.querySelector(".calm-total-q"))).toBe(ASK.question);
      expect(row(c)).toEqual(["Open list"]);
    });
    test("left with nothing typed: the link again after a moment, never while a finger is down", () => {
      jest.useFakeTimers();
      try {
        const { container: c } = homeWith({ tripTotal: ASK });
        tap(c);
        act(() => field(c).blur());
        act(() => { jest.advanceTimersByTime(200); fireEvent.pointerDown(document.body); jest.advanceTimersByTime(2000); });
        expect(field(c)).not.toBeNull();
        act(() => { fireEvent.pointerUp(document.body); jest.advanceTimersByTime(500); });
        expect(field(c)).toBeNull();
        expect(row(c)).toEqual(["Open list", LINK]);
      } finally { jest.useRealTimers(); }
    });
    test("back in the field before then: it stays open", () => {
      jest.useFakeTimers();
      try {
        const { container: c } = homeWith({ tripTotal: ASK });
        tap(c);
        act(() => field(c).blur()); act(() => field(c).focus()); act(() => { jest.advanceTimersByTime(3000); });
        expect(field(c)).not.toBeNull();
      } finally { jest.useRealTimers(); }
    });
    test("a number typed is kept once; the answer is line 1 alone, with no link", () => {
      const onKeep = jest.fn();
      const props = (tripTotal) => ({ firstName: "T", ready: true, deck: DECK, list: {}, calm: { list: { ...LIST, line: null, tripTotal } } });
      const { container: c, rerender } = render(<Home {...props({ ...ASK, onKeep })} />);
      tap(c);
      fireEvent.input(field(c), { target: { value: "185" } });
      act(() => field(c).blur());
      expect(onKeep.mock.calls).toEqual([[18500]]);
      rerender(<Home {...props({ id: "t1", line: "Great trip.", play: 0 })} />);
      expect(text(c.querySelector(".calm-total-line"))).toBe("Great trip.");
      expect(row(c)).toEqual(["Open list"]);
    });
    test("another trip starts as the link", () => {
      const props = (id) => ({ firstName: "T", ready: true, deck: DECK, list: {}, calm: { list: { ...LIST, line: null, tripTotal: { ...ASK, id } } } });
      const { container: c, rerender } = render(<Home {...props("t1")} />);
      tap(c);
      rerender(<Home {...props("t2")} />);
      expect(field(c)).toBeNull();
      expect(row(c)).toEqual(["Open list", LINK]);
    });
  });
  test("B: the list line opens the List; Open list stays the one control (the line is no button, no role)", () => {
    const onOpen = jest.fn();
    const { container: c } = homeWith({ total: 17, open: 17, line: "17 things to get, all in budget.", onOpen });
    const tap = c.querySelector(".calm-list .calm-line-tap");
    expect(tap).not.toBeNull();
    expect(tap.getAttribute("role")).toBeNull();
    expect(tap.querySelector("button, [role], [tabindex]")).toBeNull();
    expect([...c.querySelectorAll(".calm-list button")].map(text)).toEqual(["Open list"]);
    fireEvent.click(tap.querySelector(".calm-title"));
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(APP).toContain(".home.calm .calm-line-tap { padding: 9px 0 6px; margin: -9px 0 -6px;");
  });
  test("B: In the cart taps too; the empty states have no tap line", () => {
    expect(homeWith({ total: 4, open: 0, checked: 4 }).container.querySelector(".calm-line-tap")).not.toBeNull();
    expect(homeWith({ total: 0, open: 0, checked: 0, shoppedAt: null }).container.querySelector(".calm-line-tap")).toBeNull();
    expect(homeWith({ total: 0, open: 0, checked: 0, shoppedAt: at(1) }).container.querySelector(".calm-line-tap")).toBeNull();
  });
  test("D: shopped in the last 7 days → All set. · Shopped {when}. · \"Add items →\" as a text action (Dan 2026-12-23); no fill, outline, invite or tip", () => {
    const onAdd = jest.fn();
    const { container: c } = homeWith({ total: 0, open: 0, checked: 0, shoppedAt: at(0), onAdd, onInvite: noop, tipEligible: true });
    const s = c.querySelector(".calm-list");
    expect(s.getAttribute("data-state")).toBe("shopped");
    expect(text(s.querySelector(".calm-title"))).toBe("All set.");
    expect(text(s.querySelector(".calm-sub.calm-shopped"))).toBe("Shopped today.");
    expect([...s.querySelectorAll("button")].map((b) => [b.className, text(b)])).toEqual([["calm-link calm-add", "Add items"]]);   // the → is CSS
    expect(s.querySelectorAll(".calm-fill, .calm-outline, .calm-tip")).toHaveLength(0);
    fireEvent.click(s.querySelector(".calm-link"));
    expect(onAdd).toHaveBeenCalledTimes(1);
    expect(text(homeWith({ total: 0, open: 0, checked: 0, shoppedAt: at(1) }).container.querySelector(".calm-shopped"))).toBe("Shopped yesterday.");
  });
  test("an ended event (E11, Dan 2026-12-23): every calm add control and its row hide; Open list stays", () => {
    // The hide list is CSS on .app-root[data-op-event-ended]: Home marks each add control .calm-add and a row of nothing
    // else .calm-add-row, so the rule hides "Add items →", "+ Add items" (fill or outline) and their rows, never Open list.
    expect(APP).toContain(".app-root[data-op-event-ended] .calm-add, .app-root[data-op-event-ended] .calm-add-row { display: none !important; }");
    expect(APP).toContain(".app-root[data-op-event-ended] .plan-welcome-add, .app-root[data-op-event-ended] .deck-actions,");   // + Add a meal's row
    const shopped = homeWith({ total: 0, open: 0, checked: 0, shoppedAt: at(0), isEvent: true }).container;
    expect([...shopped.querySelectorAll(".calm-list .calm-actions")].map((r) => r.className)).toEqual(["calm-actions calm-add-row"]);
    expect([...shopped.querySelectorAll(".calm-list button")].every((b) => b.classList.contains("calm-add"))).toBe(true);
    const build = homeWith({ total: 0, open: 0, checked: 0, shoppedAt: null, isEvent: true }).container;
    expect([...build.querySelectorAll(".calm-list .calm-actions")].map((r) => r.className)).toEqual(["calm-actions calm-add-row"]);
    expect([...build.querySelectorAll(".calm-list button")].map((b) => b.className)).toEqual(["calm-fill calm-add"]);
    const live = homeWith({ total: 3, open: 3, checked: 0, isEvent: true }).container;
    expect(live.querySelectorAll(".calm-list .calm-add, .calm-list .calm-add-row")).toHaveLength(0);
    expect([...live.querySelectorAll(".calm-list button")].map(text)).toEqual(["Open list"]);
    // a home with one member keeps its invite beside + Add items: that row is not add-only
    const invite = homeWith({ total: 0, open: 0, checked: 0, shoppedAt: null, onInvite: noop }).container;
    expect([...invite.querySelectorAll(".calm-list .calm-actions")].map((r) => r.className)).toEqual(["calm-actions"]);
  });
  test("D: never shopped, or more than 7 days ago → Let's build our list. with the filled button", () => {
    for (const shoppedAt of [null, at(8)]) {
      const { container: c } = homeWith({ total: 0, open: 0, checked: 0, shoppedAt });
      expect(c.querySelector(".calm-list").getAttribute("data-state")).toBe("build");
      expect(text(c.querySelector(".calm-list .calm-title"))).toBe("Let's build our list.");
      expect([...c.querySelectorAll(".calm-list .calm-fill")].map(text)).toEqual(["+ Add items"]);
    }
  });
  test("D: not known yet → the section holds its text (no Let's build flash), up to 4 s, then Build with the outline", () => {
    jest.useFakeTimers();
    try {
      const { container: c } = homeWith({ total: 0, open: 0, checked: 0, shoppedAt: undefined });
      const s = c.querySelector(".calm-list");
      expect(s.getAttribute("data-state")).toBe("unknown");
      expect(text(s.querySelector(".calm-label"))).toBe("Shopping list");
      expect(s.querySelectorAll(".calm-title, button")).toHaveLength(0);
      act(() => { jest.advanceTimersByTime(3999); });
      expect(c.querySelector(".calm-list .calm-title")).toBeNull();
      act(() => { jest.advanceTimersByTime(1); });
      expect(text(c.querySelector(".calm-list .calm-title"))).toBe("Let's build our list.");
      expect([...c.querySelectorAll(".calm-list button")].map((b) => b.className)).toEqual(["calm-outline calm-add"]);
    } finally { jest.useRealTimers(); }
  });
  test("D: the trip read arriving turns the hold into All set. with no Build in between", () => {
    const { container: c, rerender } = homeWith({ total: 0, open: 0, checked: 0, shoppedAt: undefined });
    expect(c.querySelector(".calm-list .calm-title")).toBeNull();
    rerender(<Home firstName="T" ready deck={DECK} list={{}} calm={{ list: { ...LIST, line: null, total: 0, open: 0, checked: 0, shoppedAt: at(0) } }} />);
    expect(text(c.querySelector(".calm-list .calm-title"))).toBe("All set.");
    // and the first add turns it back to the line
    rerender(<Home firstName="T" ready deck={DECK} list={{}} calm={{ list: { ...LIST, line: "Milk, all in budget.", total: 1, open: 1, checked: 0, shoppedAt: at(0) } }} />);
    expect(text(c.querySelector(".calm-list .calm-title"))).toBe("Milk, all in budget.");
  });
  test("A: the landing is calm-only — flag off keeps D4a exactly; the hash marks are calm-only", () => {
    expect(APP).toContain("if (!CALM_HOME_ENABLED || landingDecided || authPhase !== \"ready\") return;");
    expect(APP).toContain("if (CALM_HOME_ENABLED || landingDecided || authPhase !== \"ready\") return;");
    expect(APP).toMatch(/if \(householdReady\) \{\n\s+setLandingDecided\(true\);\n\s+if \(totalItems - checkedCount > 0\) setView\("list"\);\n\s+return;\n\s+\}\n\s+if \(!showSplash && !loading\) setLandingDecided\(true\);/);
    expect(APP).toContain('const ownHashState = () => (CALM_HOME_ENABLED ? OWN_HASH_STATE : null);');
    expect(APP).toContain("if (!CALM_HOME_ENABLED) return v;");
    // every hash the app writes carries the mark (flag off: null, as before)
    expect(APP).not.toMatch(/replaceState\(null, "", (h|WRAP_UP_HASH|hashForView\("list"\))\)/);
  });
  test("A: the 60-minute return is calm-only and sits before the 5-minute rule", () => {
    const i = APP.indexOf("if (CALM_HOME_ENABLED && calmReturnsHome({"), j = APP.indexOf("if (away >= RESUME_TOP_AFTER_MS && scrollLockCount() === 0) landTop();");
    expect(i).toBeGreaterThan(0);
    expect(j).toBeGreaterThan(i);
    expect(APP).toContain("calmAwayRef.current = { ownTrip: !!activeSession, editingRecipe: !!mealSheet };");
  });
  test("A: the session read answering is its own signal (useProvisions sessionsReadFor), read before the list", () => {
    const HOOK = fs.readFileSync(path.join(__dirname, "hooks", "useProvisions.js"), "utf8");
    expect(HOOK).toContain('if (openErr) { console.warn("loadSessions:", openErr.message); setSessionsReadFor(householdId); return; }');
    expect(HOOK.indexOf("await loadSessions(db, hh.id);")).toBeLessThan(HOOK.indexOf("await loadListItems(db, hh.id);"));
  });
  test("C: the banner and the settings preview take their sizes from wordmarkLook", () => {
    expect(APP).toContain("const bannerLook = wordmarkLook(bannerWordmark, { calm: CALM_HOME_ENABLED });");
    expect(APP).toContain("const look = wordmarkLook(pw, { calm: CALM_HOME_ENABLED, preview: true });");
    expect(APP).not.toMatch(/bannerWordmark === "(large|small)"/);
  });
});
