/* eslint-disable testing-library/no-node-access, testing-library/no-container --
   the card and Home are audited as raw DOM: their lines, their buttons, the order of the cards. */
// Run: CI=true npx react-scripts test --watchAll=false src/EventCountdownCard
//
// Home polish (prompt dc1e776, 2026-12-13, + its addendum): the E26 countdown card drops "at <host>" (it is always the
// place you're on); eyebrow, the event's name, then its date and its status on lines of their own. Design review
// 2026-12-14: three states (lib/events eventCardCopy) — live rows "<n> thing(s) to get" / Open list; never started
// "Ready to start the list?" / Start the list before it, "Anything you still need?" / Add to the list while it runs;
// shopped "All set · shopped <when>" / Add to the list. Home's order is an experiment (lib/events homeEventCardFirst:
// 2 days out, or never started), decided when Home is shown and frozen while it stays on screen. The deck's lighter
// pill + the one focus ring are read from the source.
import { render, fireEvent, act } from "@testing-library/react";
import fs from "fs";
import path from "path";

jest.mock("@splunk/otel-web", () => ({ __esModule: true, default: { init: () => {}, setGlobalAttributes: () => {} } }));
jest.mock("@splunk/otel-web-session-recorder", () => ({ __esModule: true, default: { init: () => {} } }));
const { EventCountdownCard, Home } = require("./App");
const { formatCardDay } = require("./lib/events");

const iso = (n) => { const t = new Date(); t.setHours(12, 0, 0, 0); t.setDate(t.getDate() + n); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`; };
// 10 days out, 3 days long (relative to today: the date line reads today's calendar day)
const EV = { id: "e1", kind: "event", hostHouseholdId: "h1", name: "Christmas on the Cape", startsOn: iso(10), endsOn: iso(12) };
const DAY = formatCardDay(EV.startsOn);
const APP = fs.readFileSync(path.join(__dirname, "App.js"), "utf8");
const noop = () => {};

// shoppedAt: null = never shopped (the trip read landed, none closed); undefined = the trip read still out
function card(count, more = 0, ev = EV, ...trip) {
  const shoppedAt = trip.length ? trip[0] : null;   // an explicit undefined stays undefined
  const h = { onOpen: jest.fn(), onAdd: jest.fn(), onMore: jest.fn() };
  const utils = render(<EventCountdownCard ev={ev} countdown="In 10 days" count={count} shoppedAt={shoppedAt} more={more} onOpen={h.onOpen} onAdd={h.onAdd} onMore={h.onMore} />);
  const c = utils.container;
  const t = (s) => c.querySelector(s)?.textContent ?? null;
  return { c, h, title: t(".deck-title"), date: t(".op-event-date"), status: t(".op-event-status"), button: t(".deck-primary"),
    state: c.querySelector(".op-event-card").getAttribute("data-state") };
}

describe("EventCountdownCard (E26, Home polish)", () => {
  test("B, never started, before it: the name, the date, \"Ready to start the list?\" on its own line, \"Start the list\"", () => {
    const { title, date, status, button, state } = card(0);
    expect(state).toBe("new");
    expect(title).toBe("Christmas on the Cape");
    expect(date).toBe(DAY);
    expect(status).toBe("Ready to start the list?");
    expect(button).toBe("Start the list");
  });
  test("B, never started, while it runs (Today, Day N of M): \"Anything you still need?\" / \"Add to the list\"", () => {
    for (const e of [{ ...EV, startsOn: iso(0), endsOn: iso(2) }, { ...EV, startsOn: iso(-1), endsOn: iso(1) }, { ...EV, startsOn: iso(0), endsOn: iso(0) }]) {
      const { status, button } = card(0, 0, e);
      expect([status, button]).toEqual(["Anything you still need?", "Add to the list"]);
    }
  });
  test("C, shopped: \"All set · shopped <when>\" / \"Add to the list\" (before it and while it runs)", () => {
    const ago = (n) => { const t = new Date(); t.setHours(12, 0, 0, 0); t.setDate(t.getDate() - n); return t.toISOString(); };
    expect(card(0, 0, EV, ago(0))).toMatchObject({ state: "shopped", status: "All set · shopped today", button: "Add to the list" });
    expect(card(0, 0, EV, ago(1)).status).toBe("All set · shopped yesterday");
    expect(card(0, 0, { ...EV, startsOn: iso(-1), endsOn: iso(1) }, ago(1)).button).toBe("Add to the list");
  });
  test("A, with items: \"<n> thing(s) to get\" and \"Open list\" (the trip read not needed)", () => {
    expect(card(3, 0, EV, undefined).status).toBe("3 things to get");
    expect(card(3).status).toBe("3 things to get");
    expect(card(1).status).toBe("1 thing to get");
    expect(card(3).button).toBe("Open list");
  });
  test("still reading (the count, or the trip read of an empty list): the date alone, \"Open list\"", () => {
    for (const [n, at] of [[undefined, null], [0, undefined]]) {
      const { date, status, button, state } = card(n, 0, EV, at);
      expect([date, status, button, state]).toEqual([DAY, null, "Open list", null]);
    }
  });
  test("while it runs: \"Through <its last day>\", then \"Last day today\"; a one-day event on its day keeps its date", () => {
    expect(card(3, 0, { ...EV, startsOn: iso(-1), endsOn: iso(1) }).date).toBe(`Through ${formatCardDay(iso(1))}`);
    expect(card(3, 0, { ...EV, startsOn: iso(-2), endsOn: iso(0) }).date).toBe("Last day today");
    expect(card(3, 0, { ...EV, startsOn: iso(0), endsOn: iso(0) }).date).toBe(formatCardDay(iso(0)));
  });
  test("Add to the list opens the add picker (onAdd); Open list, Start the list and the card's own tap open the list", () => {
    const ago1 = (() => { const t = new Date(); t.setHours(12, 0, 0, 0); t.setDate(t.getDate() - 1); return t.toISOString(); })();
    for (const [args, want] of [[[0, 0, EV, ago1], "add"], [[0, 0, { ...EV, startsOn: iso(0), endsOn: iso(1) }], "add"], [[3], "open"], [[0], "open"], [[0, 0, EV, undefined], "open"]]) {
      const { c, h } = card(...args);
      fireEvent.click(c.querySelector(".deck-primary"));
      expect([h.onAdd.mock.calls.length, h.onOpen.mock.calls.length]).toEqual(want === "add" ? [1, 0] : [0, 1]);
      fireEvent.click(c.querySelector(".op-event-card"));
      expect(h.onOpen).toHaveBeenCalledTimes(want === "add" ? 1 : 2);
    }
    expect(APP).toMatch(/onAdd: \(\) => \{ switchHousehold\(cardEvents\[0\]\.id\); goToDoor\("list"\); openPicker\("home"\); \}/);
  });
  test("more events: \"1 more event\", \"2 more events\" (was \"+n more\", Dan 2026-12-14); none, no link", () => {
    expect(card(3, 1).c.querySelector(".op-event-more").textContent).toBe("1 more event");
    expect(card(3, 2).c.querySelector(".op-event-more").textContent).toBe("2 more events");
    expect(card(3, 0).c.querySelector(".op-event-more")).toBe(null);
  });
  test("no \"at <host>\" anywhere on the card", () => {
    const { c } = card(3);
    expect(c.textContent).not.toMatch(/\bat\b/);
    expect(APP).not.toMatch(/hostName: household\?\.name/);
  });
  test("the button opens the list once (no second open through the card)", () => {
    const { c, h } = card(3);
    fireEvent.click(c.querySelector(".deck-primary"));
    expect(h.onOpen).toHaveBeenCalledTimes(1);
  });
});

// Home with an empty deck, the list card and the event card: which comes first.
const DECK = { boardMeals: [], boardCards: [], placements: {}, rows: {}, mealById: {}, cookedIds: new Set(), busyMealId: null, switching: false,
  holdNight: false, onAdd: noop, onView: noop, onLockIn: noop, onCooked: noop, onSkip: noop, onSwitch: noop, onLeftovers: noop, onOut: noop, onOther: noop };
const LIST = { total: 4, open: 4, checked: 0, onAdd: noop, onOpen: noop };
const evIn = (n, id = "e1") => ({ ...EV, id, startsOn: iso(n), endsOn: iso(n) });
const home = (ev, count, ...trip) => <Home firstName="Dan" ready deck={DECK} list={{}} budget={null} listCard={LIST}
  eventCard={ev ? { ev, countdown: "In N days", count, shoppedAt: trip.length ? trip[0] : null, onOpen: noop, onMore: noop } : null} />;
const YESTERDAY = (() => { const t = new Date(); t.setDate(t.getDate() - 1); return t.toISOString(); })();
const order = (c) => [...c.querySelectorAll(".home .deck")].map((d) => (d.classList.contains("op-event-card") ? "event"
  : d.classList.contains("home-list-card") ? "list" : "deck"));

describe("Home's order (an experiment): decided when Home is shown, frozen while it stays", () => {
  test("5 days out, its list shopped (empty, a closed trip) → the list card first: a shopped list doesn't move up", () => {
    expect(order(render(home(evIn(5), 0, YESTERDAY)).container)).toEqual(["list", "event", "deck"]);
  });
  test("1 day out, shopped → the event card first (2 days out wins)", () => {
    expect(order(render(home(evIn(1), 0, YESTERDAY)).container)).toEqual(["event", "list", "deck"]);
  });
  test("an empty list whose trip read is still out waits, then takes its place once", () => {
    const r = render(home(evIn(5), 0, undefined));
    expect(order(r.container)).toEqual(["list", "deck"]);
    r.rerender(home(evIn(5), 0, YESTERDAY));
    expect(order(r.container)).toEqual(["list", "event", "deck"]);
    r.rerender(home(evIn(5), 0, null));                     // (a later read can't move it: frozen)
    expect(order(r.container)).toEqual(["list", "event", "deck"]);
  });
  test("5 days out, its list never started → the event card first", () => {
    expect(order(render(home(evIn(5), 0)).container)).toEqual(["event", "list", "deck"]);
  });
  test("5 days out with 3 things → the list card first", () => {
    expect(order(render(home(evIn(5), 3)).container)).toEqual(["list", "event", "deck"]);
  });
  test("1 day out → the event card first", () => {
    expect(order(render(home(evIn(1), 3)).container)).toEqual(["event", "list", "deck"]);
  });
  test("no reorder under you: the list fills while Home is on screen; the new order shows the next time Home opens", () => {
    const r = render(home(evIn(5), 0));
    expect(order(r.container)).toEqual(["event", "list", "deck"]);
    r.rerender(home(evIn(5), 3));                 // a poll brings 3 things
    expect(order(r.container)).toEqual(["event", "list", "deck"]);
    expect(r.container.querySelector(".op-event-status").textContent).toBe("3 things to get");   // the copy is live
    r.unmount();
    expect(order(render(home(evIn(5), 3)).container)).toEqual(["list", "event", "deck"]);        // Home opens again
  });
  test("…nor when the date moves closer while Home is on screen (midnight)", () => {
    const r = render(home(evIn(5), 3));
    r.rerender(home(evIn(1), 3));
    expect(order(r.container)).toEqual(["list", "event", "deck"]);
  });
  test("another event's card (another place) is decided afresh", () => {
    const r = render(home(evIn(5), 3));
    r.rerender(home(evIn(5, "e2"), 0));
    expect(order(r.container)).toEqual(["event", "list", "deck"]);
  });
  test("the count still reading: the card waits, then takes its place once (never jumps)", () => {
    const r = render(home(evIn(5), undefined));
    expect(order(r.container)).toEqual(["list", "deck"]);
    r.rerender(home(evIn(5), 0));
    expect(order(r.container)).toEqual(["event", "list", "deck"]);
  });
  test("2 days out needs no count: placed at once", () => {
    expect(order(render(home(evIn(2), undefined)).container)).toEqual(["event", "list", "deck"]);
  });
  test("a count that never comes: after the wait the card shows below the list card", () => {
    jest.useFakeTimers();
    try {
      const r = render(home(evIn(5), undefined));
      expect(order(r.container)).toEqual(["list", "deck"]);
      act(() => { jest.advanceTimersByTime(4000); });
      expect(order(r.container)).toEqual(["list", "event", "deck"]);
    } finally { jest.useRealTimers(); }
  });
  test("the rule lives in one function, marked an experiment", () => {
    const lib = fs.readFileSync(path.join(__dirname, "lib", "events.js"), "utf8");
    expect(lib).toMatch(/AN EXPERIMENT, not a fixed rule \(Dan 2026-12-13/);
    expect((APP.match(/homeEventCardFirst\(/g) || []).length).toBe(2);   // both calls in Home's one decision
  });
});

describe("Home polish in the source", () => {
  test("the deck pill: 36 px to the eye, 1 px, Lato 700, 18 px sides, a 44 px ::before; a long label wraps and grows it", () => {
    const rule = APP.match(/\.deck-primary \{[^}]*\}/)[0];
    expect(rule).toMatch(/min-height: 36px/);
    expect(rule).toMatch(/padding: 6px 18px/);
    expect(rule).toMatch(/border: 1px solid #6f5a45/);
    expect(rule).toMatch(/font-weight: 700/);
    expect(rule).toMatch(/position: relative/);
    expect(rule).toMatch(/max-width: 100%/);
    expect(rule).toMatch(/white-space: normal/);
    expect(rule).not.toMatch(/nowrap/);
    expect(APP).toContain('.deck-primary::before { content: ""; position: absolute; inset: -4px 0; }');
  });
  test("the focus ring: turquoise #0A776D on :focus-visible only, none on mouse or touch focus", () => {
    expect(APP).toContain("button:focus:not(:focus-visible) { outline: none; }");
    expect(APP).toContain(":root { --op-ring: #0A776D; }");
    expect(APP).toContain("button:focus-visible { outline: 2px solid var(--op-ring); outline-offset: 2px; }");
  });
  test("one ring (design review 2026-12-14): no brown or gold ring left; light sand where turquoise is under 3:1", () => {
    const rings = APP.split("\n").filter((l) => /^\s*\.[^{]*:focus[^{]*\{[^}]*(outline|box-shadow)/.test(l));
    expect(rings.length).toBeGreaterThan(15);
    rings.forEach((l) => expect(l).not.toMatch(/#(A0724A|c8973a|8A5F3A|6f5a45)/i));
    expect(APP).toContain(".helm, .op-toast { --op-ring: #E8D5B7; }");                         // 2.63 / 2.48 in turquoise
    expect(APP).toContain(".op-toast.tone-headsup, .op-toast.tone-confirm { --op-ring: #0A776D; }");   // light toasts
  });
});
