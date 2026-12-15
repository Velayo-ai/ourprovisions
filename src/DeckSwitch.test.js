/* eslint-disable testing-library/no-node-access, testing-library/no-container --
   the deck's buttons are audited as raw DOM: their spans, their measured row. */
// Run: CI=true npx react-scripts test --watchAll=false src/DeckSwitch
//
// Home's On Deck swap, named (Dan 2026-12-14): the button trades meals 1 and 2 (handleSwitchDeck, D8), so it reads
// "{meal 2} instead" — the title cut with an ellipsis to fit beside the card's other buttons; where not even its first
// few letters fit, "Swap meals". aria-label "Swap {meal 1} and {meal 2} on the plan". The title is household text on
// an allow-listed button: rum.js masks .deck-switch-title again on prod. jsdom has no layout, so the fit is driven
// here by stubbed widths (the walk, meal-auto-add, reads the real one).
import { render, fireEvent } from "@testing-library/react";
import fs from "fs";
import path from "path";

jest.mock("@splunk/otel-web", () => ({ __esModule: true, default: { init: () => {}, setGlobalAttributes: () => {} } }));
jest.mock("@splunk/otel-web-session-recorder", () => ({ __esModule: true, default: { init: () => {} } }));
const { OnDeckCard, deckSwitchMin, DECK_SWITCH_MIN_CHARS } = require("./App");

const APP = fs.readFileSync(path.join(__dirname, "App.js"), "utf8");
const RUM = fs.readFileSync(path.join(__dirname, "rum.js"), "utf8");
const noop = () => {};
const meal = (id, name, ings = [1]) => ({ id, name, kind: "meal", meal_ingredients: ings.map((x) => ({ id: x })) });
const deck = (meals, more = {}) => {
  const placements = Object.fromEntries(meals.map((m, i) => [m.id, { sortOrder: i }]));
  return render(<OnDeckCard boardMeals={meals} boardCards={meals} placements={placements} rows={{}} mealById={{}} cookedIds={new Set()}
    busyMealId={null} switching={false} holdNight={false} onAdd={noop} onView={noop} onLockIn={noop} onCooked={noop} onSkip={noop}
    onSwitch={noop} onLeftovers={noop} onOut={noop} onOther={noop} {...more} />);
};
const sw = (c) => c.querySelector("button.deck-switch");
const label = (c) => sw(c).textContent.replace(/ /g, " ");

describe("Home's On Deck swap: \"{meal 2} instead\"", () => {
  test("names the meal it brings in; the aria-label names both", () => {
    const { container: c } = deck([meal("a", "Tacos"), meal("b", "Lemon Chicken")]);
    expect(label(c)).toBe("Lemon Chicken instead");
    expect(sw(c).querySelector(".deck-switch-title").textContent).toBe("Lemon Chicken");
    expect(sw(c).querySelector(".deck-switch-tail").textContent).toBe(" instead");     // a no-break space: never lost at a flex item's edge
    expect(sw(c).getAttribute("aria-label")).toBe("Swap Tacos and Lemon Chicken on the plan");
    expect(c.textContent).not.toMatch(/Change meal|Switch|Swap meals/);
  });
  test("titles as the deck shows them: display casing for a meal, a held night's label", () => {
    const left = { id: "l", kind: "leftovers", name: "", meal_ingredients: [] };
    const { container: c } = deck([meal("a", "Chicken With Rice"), left]);
    expect(label(c)).toBe("Leftovers instead");
    expect(sw(c).getAttribute("aria-label")).toBe("Swap Chicken with Rice and Leftovers on the plan");
  });
  test("one card: no swap", () => {
    const { container: c } = deck([meal("a", "Tacos")]);
    expect(sw(c)).toBeNull();
  });
  test("the tap swaps (onSwitch); busy: disabled, no tap", () => {
    const onSwitch = jest.fn();
    const { container: c } = deck([meal("a", "Tacos"), meal("b", "Soup")], { onSwitch });
    fireEvent.click(sw(c));
    expect(onSwitch).toHaveBeenCalledTimes(1);
    const { container: d } = deck([meal("a", "Tacos"), meal("b", "Soup")], { onSwitch, switching: true });
    expect(sw(d).disabled).toBe(true);
    fireEvent.click(sw(d));
    expect(onSwitch).toHaveBeenCalledTimes(1);
  });
  test("the shortest named form (the measure): the first few letters and an ellipsis, a short title whole", () => {
    expect(DECK_SWITCH_MIN_CHARS).toBe(4);
    expect(deckSwitchMin("Auto Three 1x2y with roasted garlic")).toBe("Auto…");
    expect(deckSwitchMin("Tacos")).toBe("Tacos");
    expect(deckSwitchMin("Soup")).toBe("Soup");
    expect(deckSwitchMin("Crème brûlée")).toBe("Crèm…");
    const { container: c } = deck([meal("a", "Tacos"), meal("b", "Lemon Chicken")]);
    const m = c.querySelector(".deck-switch-measure");
    expect(m.getAttribute("aria-hidden")).toBe("true");
    expect(m.textContent).toBe("Lemo… instead");
  });
});

describe("the fit: named while a few letters fit beside the other buttons, else \"Swap meals\"", () => {
  // Stubbed layout: the row's width, and each element's by class (the primary, the measure).
  let widths;
  const proto = HTMLElement.prototype;
  const origRect = proto.getBoundingClientRect;
  const origClient = Object.getOwnPropertyDescriptor(proto, "clientWidth");
  const of = (el) => Object.entries(widths).find(([cls]) => el.classList.contains(cls))?.[1] ?? 0;
  beforeEach(() => {
    proto.getBoundingClientRect = function () { const w = of(this); return { width: w, height: 0, top: 0, left: 0, right: w, bottom: 0, x: 0, y: 0 }; };
    Object.defineProperty(proto, "clientWidth", { configurable: true, get() { return of(this); } });
  });
  afterEach(() => {
    proto.getBoundingClientRect = origRect;
    if (origClient) Object.defineProperty(proto, "clientWidth", origClient); else delete proto.clientWidth;
  });
  // Tacos is planned, not on the list: its primary is "Add to list" (one add and not).
  const two = () => deck([meal("a", "Tacos"), meal("b", "Auto Three 1x2y with roasted garlic lemon and thyme")]);
  test("room beside the primary: the named form (the ellipsis is CSS's)", () => {
    widths = { "deck-actions": 300, "deck-primary": 110, "deck-switch-measure": 90 };
    const { container: c } = two();
    expect(c.querySelector(".deck-primary").textContent).toBe("Add to list");
    expect(label(c)).toBe("Auto Three 1x2y with roasted garlic lemon and thyme instead");
    expect(sw(c).classList.contains("swap")).toBe(false);
  });
  test("less room than the shortest named form: \"Swap meals\", same aria-label", () => {
    widths = { "deck-actions": 180, "deck-primary": 110, "deck-switch-measure": 90 };
    const { container: c } = two();
    expect(label(c)).toBe("Swap meals");
    expect(sw(c).classList.contains("swap")).toBe(true);
    expect(sw(c).querySelector(".deck-switch-title")).toBeNull();
    expect(sw(c).getAttribute("aria-label")).toBe("Swap Tacos and Auto Three 1x2y with roasted garlic lemon and thyme on the plan");
  });
  test("exactly enough: named", () => {
    widths = { "deck-actions": 200, "deck-primary": 110, "deck-switch-measure": 90 };
    expect(label(two().container)).toBe("Auto Three 1x2y with roasted garlic lemon and thyme instead");
  });
  test("no layout (a 0-wide row): named", () => {
    widths = { "deck-primary": 110, "deck-switch-measure": 90 };
    expect(sw(two().container).classList.contains("swap")).toBe(false);
  });
});

describe("the source: CSS and the RUM mask", () => {
  test("the title gives way with an ellipsis on the primary's line; \"instead\" never does; Swap meals sizes to itself", () => {
    expect(APP).toContain(".deck-switch { flex: 1 1 0; min-width: 0; max-width: max-content; display: inline-flex;");
    expect(APP).toContain(".deck-switch-title { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }");
    expect(APP).toContain(".deck-switch-tail { flex: none; }");
    expect(APP).toContain(".deck-switch.swap { flex: none; max-width: 100%; }");
    expect(APP).toContain(".deck-switch-measure { position: absolute; visibility: hidden; pointer-events: none;");
    expect(APP).not.toContain(">Change meal</button>");
  });
  test("prod click text: .deck-switch is allow-listed, its title masked again AFTER the allow-list", () => {
    expect(RUM).toContain("{ rule: 'mask', selector: '.deck-switch-title' }");
    const unmask = RUM.indexOf("...(isProd ? CHROME_ALLOW_LIST.map((selector) => ({ rule: 'unmask', selector })) : []),");
    const mask = RUM.indexOf("...(isProd ? CHROME_MASK_RULES : []),");
    expect(unmask).toBeGreaterThan(0);
    expect(mask).toBeGreaterThan(unmask);
  });
});
