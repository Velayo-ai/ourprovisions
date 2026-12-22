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
const text = (el) => (el ? el.textContent.replace(/\s+/g, " ").trim() : null);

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
    expect(APP).toMatch(/if \(!CALM_HOME_ENABLED\) return null;\s+const homePrice/);
    expect(APP).toContain("{CALM_HOME_ENABLED && (\n                <div className=\"op-lettering\"".replace(/\n/g, APP.includes("\r\n") ? "\r\n" : "\n"));
    expect(INDEX).toContain("if (CALM_HOME_ENABLED) { loadContentFont(); applyLettering(readLettering()); }");
  });
});

describe("calm Home (C6)", () => {
  const calmHome = (over = {}) => render(<Home firstName="Test" ready deck={DECK} list={{}} listCard={LIST}
    eventCard={over.event === false ? null : { ev: EV, countdown: "In 5 days", count: 9, shoppedAt: null, onOpen: noop, onAdd: noop, onMore: noop }}
    calm={{ list: { ...LIST, budget: { amount: "~$112", after: "of $150", right: { text: "$38 to spare", tone: "spare" } }, ...(over.list || {}) } }} />);

  test("Shopping list, Coming up, On deck tonight, in that order; no cards, no eyebrows", () => {
    const { container: c } = calmHome();
    expect(c.querySelector(".home.calm")).not.toBeNull();
    expect([...c.querySelectorAll(".calm-label")].map(text)).toEqual(["Shopping list", "Coming up", "On deck tonight"]);
    expect(c.querySelectorAll(".deck-eyebrow, .home-list-card, .deck-primary.hl-add")).toHaveLength(0);
  });
  test("the list: the count, the budget line as a status, Open list as the one action", () => {
    const { container: c } = calmHome();
    const s = c.querySelector(".calm-list");
    expect(text(s.querySelector(".calm-title"))).toBe("17 things to get");
    expect(text(s.querySelector(".calm-budget"))).toBe("~$112 of $150 · $38 to spare");
    expect(s.querySelector(".calm-budget button, .calm-budget a")).toBeNull();
    expect([...s.querySelectorAll("button")].map(text)).toEqual(["Open list"]);
  });
  test("Coming up: the name, the caps date line, the count, Open event list", () => {
    const { container: c } = calmHome();
    const s = c.querySelector(".calm-event");
    expect(text(s.querySelector(".calm-title"))).toBe("Christmas Eve");
    expect(text(s.querySelector(".calm-caps"))).toMatch(/^IN 5 DAYS · [A-Z]+DAY, [A-Z]{3} \d{1,2}$/);
    expect(text(s.querySelector(".calm-count"))).toBe("9 things to get");
    expect([...s.querySelectorAll("button")].map(text)).toEqual(["Open event list"]);
  });
  test("no upcoming event: no Coming up, no empty heading", () => {
    const { container: c } = calmHome({ event: false });
    expect([...c.querySelectorAll(".calm-label")].map(text)).toEqual(["Shopping list", "On deck tonight"]);
  });
  test("the new household: one filled button (+ Add items), the invite beside it, + Add a meal as an outline", () => {
    const { container: c } = calmHome({ event: false, list: { total: 0, open: 0, checked: 0, budget: null, onInvite: noop } });
    const s = c.querySelector(".calm-list");
    expect(text(s.querySelector(".calm-title"))).toBe("Let's build our list.");
    expect(text(s.querySelector(".calm-sub"))).toBe("Everyone in the house can add to it.");
    expect([...c.querySelectorAll(".calm-fill")].map(text)).toEqual(["+ Add items"]);
    expect(text(s.querySelector(".calm-link"))).toBe("Invite your household");
    expect(text(c.querySelector(".deck-primary.add"))).toBe("+ Add a meal");
    expect(text(c.querySelector(".deck-status"))).toBe("Choose a meal and what it needs goes on the list.");
    expect(text(c.querySelector(".hold-night-label"))).toBe("Or hold the night");
    expect([...c.querySelectorAll(".plan-noshop")].map(text)).toEqual(["Leftovers", "Eating out", "Something else"]);
  });
  test("no invite offered (a shared place): no invite link", () => {
    const { container: c } = calmHome({ event: false, list: { total: 0, open: 0, checked: 0, budget: null, onInvite: null } });
    expect(c.querySelectorAll(".calm-list .calm-link")).toHaveLength(0);
  });
  test("a meal on deck: Eating out instead? opens today's hold-a-night choices (Q3)", () => {
    const meal = { id: "m1", name: "creamy dill pickle pasta" };
    const deck = { ...DECK, boardMeals: [meal], boardCards: [meal], mealById: { m1: meal }, placements: { m1: { sortOrder: 0 } } };
    const { container: c } = render(<Home firstName="Test" ready deck={deck} list={{}} calm={{ list: LIST }} />);
    const link = [...c.querySelectorAll(".calm-link")].find((b) => text(b) === "Eating out instead?");
    expect(link).toBeTruthy();
    expect(c.querySelector(".hold-night")).toBeNull();
    fireEvent.click(link);
    expect(link.getAttribute("aria-expanded")).toBe("true");
    fireEvent.click([...c.querySelectorAll(".plan-noshop")].find((b) => text(b) === "Eating out"));
    expect(DECK.onOut).toHaveBeenCalledTimes(1);
  });
});
