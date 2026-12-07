/* eslint-disable testing-library/no-node-access, testing-library/no-container --
   the guide is audited as raw DOM: its rows and their copy. */
// Run: CI=true npx react-scripts test --watchAll=false src/ListGuide
// SPEC_one_list R10 (the guide, mockup screen 1).
import { render, screen, fireEvent } from "@testing-library/react";

jest.mock("@splunk/otel-web", () => ({ __esModule: true, default: { init: () => {}, setGlobalAttributes: () => {} } }));
jest.mock("@splunk/otel-web-session-recorder", () => ({ __esModule: true, default: { init: () => {} } }));
const { ListGuide } = require("./App");
// One add (SPEC_results_feeder_standard R1, the exp/one-add experiment): with REACT_APP_FEATURE_ONE_ADD=on the
// guide is Add items and Plan a meal ("Browse our staples" retires: Browse lives inside + Add). Each test below states both builds; the flag-off expectations are today's, untouched.
const { ONE_ADD_ENABLED } = require("./lib/featureFlags");

const rows = () => [...document.querySelectorAll(".list-guide-row")].map((b) => [b.querySelector(".list-guide-label").textContent, b.querySelector(".list-guide-sub").textContent]);

test("the ask, three rows named by intention (Add items first, in teal), and the footer", () => {
  render(<ListGuide hasStaples={false} onAdd={jest.fn()} onBrowse={jest.fn()} onPlan={jest.fn()} />);
  expect(screen.getByText("What do we need?")).toBeInTheDocument();
  expect(rows()).toEqual(ONE_ADD_ENABLED ? [
    ["Add items", "Search, or pick from our aisles and staples."],
    ["Plan a meal", "Build or choose a meal, then add what it needs to the list."],
  ] : [
    ["Add items", "I know what we need."],
    ["Browse the aisles", "Remind me what we might need."],
    ["Plan a meal", "I know what I want to cook."],
  ]);
  expect(document.querySelector(".list-guide-row")).toHaveClass("teal");
  expect(document.querySelectorAll(".list-guide-row.teal")).toHaveLength(1);
  expect(document.querySelectorAll(".list-guide-chev")).toHaveLength(ONE_ADD_ENABLED ? 2 : 3);
  expect(document.querySelector(".list-guide-foot").textContent).toBe("One list for everyone in your household.At the store, check things off here.");
});

test("the Browse row adapts: a household with staples reads 'Browse our staples'", () => {
  render(<ListGuide hasStaples onAdd={jest.fn()} onBrowse={jest.fn()} onPlan={jest.fn()} />);
  expect(rows()[1][0]).toBe(ONE_ADD_ENABLED ? "Plan a meal" : "Browse our staples");
});

test("each row runs its own handler", () => {
  const onAdd = jest.fn(); const onBrowse = jest.fn(); const onPlan = jest.fn();
  render(<ListGuide hasStaples={false} onAdd={onAdd} onBrowse={onBrowse} onPlan={onPlan} />);
  const rowsEls = [...document.querySelectorAll(".list-guide-row")];
  rowsEls.forEach((r) => fireEvent.click(r));
  expect([onAdd.mock.calls.length, onBrowse.mock.calls.length, onPlan.mock.calls.length]).toEqual(ONE_ADD_ENABLED ? [1, 0, 1] : [1, 1, 1]);
});

test("on the source: Add items opens the picker in the tap; Browse carries Staples through the door switch; Plan opens the library", () => {
  const app = require("fs").readFileSync(require("path").join(__dirname, "App.js"), "utf8");
  expect(app).toMatch(/const guideAdd = \(\) => \{ openPicker\("guide"\); listGuideCta\("add", null, household\?\.id\); \};/);   // the picker first: the focus stays in the tap
  expect(app).toMatch(/const guideBrowse = \(\) => \{ listGuideCta\("browse", hasStaples \? "staples" : "aisles", household\?\.id\); pendingStaplesRef\.current = hasStaples; goToDoor\("input"\); \};/);
  expect(app).toMatch(/setStapleFilter\(view === "input" && pendingStaplesRef\.current\);\s*pendingStaplesRef\.current = false;/);
  // Plan: the library screen without one add; with it, the Meals feeder opened inside the tap (after the door switch).
  expect(app).toMatch(/const guidePlan = \(\) => \{\s*listGuideCta\("plan", null, household\?\.id\);\s*if \(ONE_ADD_ENABLED\) \{ goToDoor\("plan"\); openMealsFeeder\(\); \} else \{ setPlanScreen\("library"\); goToDoor\("plan"\); \}\s*\};/);
  // one add passes the landscape tip (flag on only; without it the element is as before)
  expect(app).toMatch(/<ListGuide hasStaples=\{hasStaples\} onAdd=\{guideAdd\} onBrowse=\{guideBrowse\} onPlan=\{guidePlan\} \{\.\.\.\(ONE_ADD_ENABLED \? \{ tip: <ListLandscapeTip eligible=\{tipEligible\} \/> \} : \{\}\)\} \/>/);
  expect(app).not.toMatch(/Your list is empty/);
});

// ── The new member welcome is retired (Dan's iPhone 2026-12-07; SPEC_logbook retires it too) ──
describe("the welcome card is gone", () => {
  const fs = require("fs"), path = require("path");
  const app = fs.readFileSync(path.join(__dirname, "App.js"), "utf8");
  test("no card, no trigger, no storage lib: first adds never open it, on a home or an event, flag on or off", () => {
    expect(require("./App").ListWelcome).toBeUndefined();
    expect(fs.existsSync(path.join(__dirname, "lib", "listWelcome.js"))).toBe(false);
    expect(app).not.toMatch(/list-welcome|listWelcomeOpen|shouldShowWelcome|markWelcomeSeen/);
  });
  test("its old memory is swept from the phone once (op_list_welcome_seen:*)", () => {
    expect(app).toContain('k.startsWith("op_list_welcome_seen:")');
  });
});

// V13 for Slice 3: the guide's rows are allow-listed (the welcome and its Got it are retired).
describe("V13 privacy (prod config) — the guide", () => {
  const unmask = (() => {
    const src = require("fs").readFileSync(require("path").join(__dirname, "rum.js"), "utf8");
    const block = src.slice(src.indexOf("const CHROME_ALLOW_LIST = ["), src.indexOf("];", src.indexOf("const CHROME_ALLOW_LIST = [")));
    return [...block.matchAll(/^\s*'([^']+)',/gm)].map((m) => m[1]);
  })();
  const under = (el) => unmask.filter((sel) => el.closest(sel));
  test("every guide row label and line sits under .list-guide-row (fixed copy)", () => {
    render(<ListGuide hasStaples onAdd={jest.fn()} onBrowse={jest.fn()} onPlan={jest.fn()} />);
    document.querySelectorAll(".list-guide-label, .list-guide-sub").forEach((el) => expect(under(el)).toEqual([".list-guide-row"]));
  });
});
