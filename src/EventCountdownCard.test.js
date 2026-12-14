/* eslint-disable testing-library/no-node-access, testing-library/no-container --
   the card is audited as raw DOM: its line, its button and what a tap reaches. */
// Run: CI=true npx react-scripts test --watchAll=false src/EventCountdownCard
//
// Home polish (prompt dc1e776, 2026-12-13): the E26 countdown card drops "at <host>" (it is always the place you're
// on); the title stays the event's name; the line is "<Weekday, Month D> · Ready to start the list?" when its list is
// empty, else "<Weekday, Month D> · <n> thing(s) to get" (the Home list card's words); the button "Start the list" /
// "Open list". Home's order and the deck's lighter pill + the focus ring are read from the source.
import { render, fireEvent } from "@testing-library/react";
import fs from "fs";
import path from "path";

jest.mock("@splunk/otel-web", () => ({ __esModule: true, default: { init: () => {}, setGlobalAttributes: () => {} } }));
jest.mock("@splunk/otel-web-session-recorder", () => ({ __esModule: true, default: { init: () => {} } }));
const { EventCountdownCard } = require("./App");

const EV = { id: "e1", kind: "event", hostHouseholdId: "h1", name: "Christmas on the Cape", startsOn: "2026-12-24", endsOn: "2026-12-26" };
const APP = fs.readFileSync(path.join(__dirname, "App.js"), "utf8");

function card(count, more = 0) {
  const h = { onOpen: jest.fn(), onMore: jest.fn() };
  const utils = render(<EventCountdownCard ev={EV} countdown="In 5 days" count={count} more={more} onOpen={h.onOpen} onMore={h.onMore} />);
  const c = utils.container;
  return { c, h, title: c.querySelector(".deck-title").textContent, line: c.querySelector(".deck-status").textContent, button: c.querySelector(".deck-primary").textContent };
}

describe("EventCountdownCard (E26, Home polish)", () => {
  test("empty list: the date, \"Ready to start the list?\" and \"Start the list\"", () => {
    const { title, line, button } = card(0);
    expect(title).toBe("Christmas on the Cape");
    expect(line).toBe("Thursday, December 24 · Ready to start the list?");
    expect(button).toBe("Start the list");
  });
  test("with items: \"<n> thing(s) to get\" and \"Open list\"", () => {
    expect(card(3).line).toBe("Thursday, December 24 · 3 things to get");
    expect(card(1).line).toBe("Thursday, December 24 · 1 thing to get");
    expect(card(3).button).toBe("Open list");
  });
  test("still reading the count: the date alone, \"Open list\"", () => {
    const { line, button } = card(undefined);
    expect(line).toBe("Thursday, December 24");
    expect(button).toBe("Open list");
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

describe("Home polish in the source", () => {
  test("Home's order: the event card above the list card when eventCardFirst, below it otherwise", () => {
    expect(APP).toContain("{eventCard && (!listCard || eventCardFirst(eventCard.ev, eventCard.count)) && <EventCountdownCard {...eventCard} />}");
    expect(APP).toContain("{eventCard && listCard && !eventCardFirst(eventCard.ev, eventCard.count) && <EventCountdownCard {...eventCard} />}");
  });
  test("the deck pill: 36 px to the eye, 1 px, Lato 700, 18 px sides, a 44 px ::before", () => {
    const rule = APP.match(/\.deck-primary \{[^}]*\}/)[0];
    expect(rule).toMatch(/min-height: 36px/);
    expect(rule).toMatch(/padding: 0 18px/);
    expect(rule).toMatch(/border: 1px solid #6f5a45/);
    expect(rule).toMatch(/font-weight: 700/);
    expect(rule).toMatch(/position: relative/);
    expect(APP).toContain('.deck-primary::before { content: ""; position: absolute; inset: -4px 0; }');
  });
  test("the focus ring: turquoise on :focus-visible only, none on mouse or touch focus", () => {
    expect(APP).toContain("button:focus:not(:focus-visible) { outline: none; }");
    expect(APP).toContain("button:focus-visible { outline: 2px solid #0D9488; outline-offset: 2px; }");
  });
});
