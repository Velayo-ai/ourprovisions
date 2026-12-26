// Run: CI=true npx react-scripts test --watchAll=false src/lib/events
// Events slice 1 (SPEC_events rev 5 §7.1): the pure rules, flag off = today's app, and the source gates.
jest.mock("@splunk/otel-web", () => ({ __esModule: true, default: { init: () => {}, setGlobalAttributes: () => {} } }));
jest.mock("@splunk/otel-web-session-recorder", () => ({ __esModule: true, default: { init: () => {} } }));
const fs = require("fs");
const path = require("path");
const ev = require("./events");
const { cleanEntryUrl, readHeld, heldInviteIsEvent, INVITE_KEY, INVITE_MAX_AGE_MS } = require("./preRum");

const SRC = path.join(__dirname, "..");
const APP = fs.readFileSync(path.join(SRC, "App.js"), "utf8");
const CTX = fs.readFileSync(path.join(SRC, "contexts", "ActiveHouseholdContext.js"), "utf8");

const cassy = { id: "e1", name: "Cassy's Bachelorette", kind: "event", startsOn: "2027-06-11", endsOn: "2027-06-13" };

describe("dates", () => {
  test("formatEventDates: one month, two months, two years, one day, unknown", () => {
    expect(ev.formatEventDates("2027-06-11", "2027-06-13")).toBe("Jun 11–13");
    expect(ev.formatEventDates("2027-06-30", "2027-07-02")).toBe("Jun 30 – Jul 2");
    expect(ev.formatEventDates("2026-12-30", "2027-01-02")).toBe("Dec 30, 2026 – Jan 2, 2027");
    expect(ev.formatEventDates("2027-11-26", "2027-11-26")).toBe("Nov 26");
    expect(ev.formatEventDates(null, "2027-06-13")).toBe("");
  });
  test("a date column is a calendar day: no time zone moves it", () => {
    expect(ev.formatDay("2027-06-13")).toBe("Jun 13");
    expect(ev.addDays("2027-06-30", 2)).toBe("2027-07-02");
    expect(ev.addDays("2027-12-31", 1)).toBe("2028-01-01");
  });
});

describe("the event header's dates (prompt 81d72ec): years only outside this year and the next", () => {
  test.each([
    ["2026-12-31", "2027-01-02", "2026-12-09", "Dec 31 – Jan 2"],
    ["2027-06-11", "2027-06-13", "2026-12-09", "Jun 11–13"],
    ["2027-12-30", "2028-01-02", "2026-12-09", "Dec 30, 2027 – Jan 2, 2028"],
    ["2028-06-11", "2028-06-13", "2026-12-09", "Jun 11–13, 2028"],
    ["2028-06-30", "2028-07-02", "2026-12-09", "Jun 30 – Jul 2, 2028"],
    ["2028-11-26", "2028-11-26", "2026-12-09", "Nov 26, 2028"],
    ["2025-12-30", "2026-01-02", "2026-12-09", "Dec 30, 2025 – Jan 2, 2026"],
  ])("%s → %s, today %s → %s", (a, b, today, want) => {
    expect(ev.formatEventDates(a, b, { today })).toBe(want);
  });
  test("an invite (no today) keeps the years across a new year", () => {
    expect(ev.formatEventDates("2026-12-31", "2027-01-02")).toBe("Dec 31, 2026 – Jan 2, 2027");
  });
});

describe("E26: the countdown card (device's local day)", () => {
  const xmas = { id: "x", kind: "event", hostHouseholdId: "h1", startsOn: "2026-12-24", endsOn: "2026-12-26", name: "Christmas" };
  const oneDay = { id: "o", kind: "event", hostHouseholdId: "h1", startsOn: "2026-12-31", endsOn: "2026-12-31", name: "NYE" };
  test.each([
    ["2026-12-09", null],            // 15 days out: not yet
    ["2026-12-10", "In 2 weeks"],    // 14 days out
    ["2026-12-11", "In 13 days"],
    ["2026-12-14", "In 10 days"],
    ["2026-12-18", "In 6 days"],
    ["2026-12-23", "Tomorrow"],
    ["2026-12-24", "Today"],
    ["2026-12-25", "Day 2 of 3"],    // mid-event
    ["2026-12-26", "Day 3 of 3"],
    ["2026-12-27", null],            // the day after the end: gone
  ])("today %s → %s", (today, want) => {
    expect(ev.eventCountdown(xmas, today)).toBe(want);
  });
  test("a one-day event: Tomorrow, Today, then gone", () => {
    expect(ev.eventCountdown(oneDay, "2026-12-30")).toBe("Tomorrow");
    expect(ev.eventCountdown(oneDay, "2026-12-31")).toBe("Today");
    expect(ev.eventCountdown(oneDay, "2027-01-01")).toBe(null);
  });
  test("the date with its weekday, spelled out (Home's date line form)", () => {
    expect(ev.formatCardDay("2026-12-24")).toBe("Thursday, December 24");
    expect(ev.formatCardDay("2027-01-02")).toBe("Saturday, January 2");
    expect(ev.formatCardDay(null)).toBe("");
  });
  // The card's date line: Thursday Dec 24 – Saturday Dec 26 (xmas), and a one-day Thursday Dec 31 (oneDay).
  test.each([
    ["5 days out", xmas, "2026-12-19", "Thursday, December 24"],
    ["tomorrow", xmas, "2026-12-23", "Thursday, December 24"],
    ["day 1 of 3", xmas, "2026-12-24", "Through Saturday, December 26"],
    ["day 2 of 3", xmas, "2026-12-25", "Through Saturday, December 26"],
    ["day 3 of 3", xmas, "2026-12-26", "Last day today"],
    ["a one-day event on its day", oneDay, "2026-12-31", "Thursday, December 31"],
    ["the day after (no card)", xmas, "2026-12-27", null],
    ["a one-day event, the day after (no card)", oneDay, "2027-01-01", null],
  ])("the card's date line: %s", (_, e, today, want) => {
    expect(ev.eventCardDateLine(e, today)).toBe(want);
    expect(ev.eventCountdown(e, today) === null).toBe(want === null);   // the line and the card share one window
  });
  // Home's order (an experiment; design review 2026-12-14): the event card first from 2 days out, or when its list was
  // never started; a shopped list doesn't move up; an unknown state (still reading) is not "new".
  test.each([
    ["5 days out, live rows → the list card first", "2026-12-19", "live", false],
    ["5 days out, never started → the event first", "2026-12-19", "new", true],
    ["5 days out, shopped → the list card first (a shopped list doesn't move up)", "2026-12-19", "shopped", false],
    ["5 days out, still reading → not \"new\"", "2026-12-19", null, false],
    ["3 days out, live", "2026-12-21", "live", false],
    ["2 days out, live", "2026-12-22", "live", true],
    ["2 days out, shopped", "2026-12-22", "shopped", true],
    ["2 days out, still reading (no state needed)", "2026-12-22", null, true],
    ["Tomorrow, live", "2026-12-23", "live", true],
    ["Day 2 of 3, shopped", "2026-12-25", "shopped", true],
  ])("Home's order: %s", (_, today, state, first) => {
    expect(ev.homeEventCardFirst(xmas, state, today)).toBe(first);
  });
  test("only events this place hosts, in the window, nearest first; standalone never; any Show-on-list setting", () => {
    const standalone = { ...xmas, id: "s", hostHouseholdId: null };
    const other = { ...xmas, id: "y", hostHouseholdId: "h2" };
    const never = { ...oneDay, id: "n", combinedView: "never" };
    const far = { ...xmas, id: "f", startsOn: "2027-02-01", endsOn: "2027-02-02" };
    const home = { id: "h1", kind: "home", name: "Madbury" };
    const list = [home, never, standalone, other, far, xmas];
    expect(ev.countdownEvents(list, "h1", "2026-12-20", true).map((e) => e.id)).toEqual(["x", "n"]);
    expect(ev.countdownEvents(list, "h1", "2026-12-20", false)).toEqual([]);
    expect(ev.countdownEvents(list, null, "2026-12-20", true)).toEqual([]);
  });
  // The card's three states (design review 2026-12-14). A: live rows. B: never started (no live rows, no closed trip),
  // before the event and while it runs. C: shopped (no live rows, a closed trip), by when.
  const at = (y, m, d, h = 15) => new Date(y, m - 1, d, h, 0, 0);   // the device's local time
  test.each([
    ["A, live rows (3)", xmas, 3, null, at(2026, 12, 19), "live", "3 things to get", "Open list"],
    ["A, one live row", xmas, 1, "2026-12-18T20:00:00Z", at(2026, 12, 19), "live", "1 thing to get", "Open list"],
    ["A, live rows decide before the trip read lands", xmas, 2, undefined, at(2026, 12, 19), "live", "2 things to get", "Open list"],
    ["B before (5 days out)", xmas, 0, null, at(2026, 12, 19), "new", "Ready to start the list?", "Start the list"],
    ["B before (tomorrow)", xmas, 0, null, at(2026, 12, 23), "new", "Ready to start the list?", "Start the list"],
    ["B during (Today)", xmas, 0, null, at(2026, 12, 24), "new", "Anything you still need?", "Add to the list"],
    ["B during (Day 3 of 3)", xmas, 0, null, at(2026, 12, 26), "new", "Anything you still need?", "Add to the list"],
    ["B during (a one-day event on its day)", oneDay, 0, null, at(2026, 12, 31), "new", "Anything you still need?", "Add to the list"],
    ["C today", xmas, 0, at(2026, 12, 19, 9).toISOString(), at(2026, 12, 19), "shopped", "All set · shopped today", "Add to the list"],
    ["C yesterday", xmas, 0, at(2026, 12, 18, 23).toISOString(), at(2026, 12, 19, 8), "shopped", "All set · shopped yesterday", "Add to the list"],
    ["C a weekday (2 days ago)", xmas, 0, at(2026, 12, 17).toISOString(), at(2026, 12, 19), "shopped", "All set · shopped Thursday", "Add to the list"],
    ["C a weekday (6 days ago)", xmas, 0, at(2026, 12, 13).toISOString(), at(2026, 12, 19), "shopped", "All set · shopped Sunday", "Add to the list"],
    ["C older (7 days ago)", xmas, 0, at(2026, 12, 12).toISOString(), at(2026, 12, 19), "shopped", "All set · shopped Dec 12", "Add to the list"],
    ["C older, last year", xmas, 0, at(2025, 11, 28).toISOString(), at(2026, 12, 19), "shopped", "All set · shopped Nov 28", "Add to the list"],
    ["C while it runs", xmas, 0, at(2026, 12, 24, 10).toISOString(), at(2026, 12, 25), "shopped", "All set · shopped yesterday", "Add to the list"],
    ["unknown: the count still reading", xmas, undefined, null, at(2026, 12, 19), null, null, "Open list"],
    ["unknown: empty, the trip read not landed", xmas, 0, undefined, at(2026, 12, 19), null, null, "Open list"],
  ])("the card's state and copy: %s", (_, e, count, shoppedAt, now, state, status, button) => {
    expect(ev.eventCardState(count, shoppedAt)).toBe(state);
    // Add to the list opens the add picker; every other button opens the list.
    expect(ev.eventCardCopy(e, count, shoppedAt, now)).toEqual({ state, status, button, action: button === "Add to the list" ? "add" : "open" });
  });
  test("shopped <when>: a time ahead of the device's clock reads today; a bad time reads nothing", () => {
    expect(ev.shoppedWhen(at(2026, 12, 19, 18).toISOString(), at(2026, 12, 19, 9))).toBe("today");
    expect(ev.shoppedWhen(at(2026, 12, 20, 1).toISOString(), at(2026, 12, 19, 23))).toBe("today");
    expect(ev.shoppedWhen("not a time", at(2026, 12, 19))).toBe(null);
  });
});

describe("ended (E11): ends_on + 2 days of grace", () => {
  test.each([
    ["2027-06-13", false], ["2027-06-15", false], ["2027-06-16", true], ["2027-09-01", true], ["2027-06-01", false],
  ])("today %s → ended %s", (today, want) => {
    expect(ev.isEventEnded(cassy, today)).toBe(want);
  });
  test("a household never ends; the label names the last day", () => {
    expect(ev.isEventEnded({ id: "h", kind: "home" }, "2099-01-01")).toBe(false);
    expect(ev.endedLabel(cassy)).toBe("Ended Jun 13");
  });
});

describe("the Places split (E14)", () => {
  const list = [
    { id: "h1", name: "Madbury", kind: "home" },
    { id: "e3", name: "Golf Weekend", kind: "event", startsOn: "2026-10-02", endsOn: "2026-10-04" },
    { id: "e2", name: "Thanksgiving", kind: "event", startsOn: "2027-11-25", endsOn: "2027-11-26" },
    cassy,
    { id: "h2", name: "Camp", kind: "home" },
  ];
  test("places first in their order; events by date; ended folded apart", () => {
    const s = ev.splitPlaces(list, "2027-06-01");
    expect(s.places.map((h) => h.id)).toEqual(["h1", "h2"]);
    expect(s.events.map((h) => h.id)).toEqual(["e1", "e2"]);
    expect(s.ended.map((h) => h.id)).toEqual(["e3"]);
  });
  test("an event-only newcomer has no places (mockup row 2, 3)", () => {
    expect(ev.splitPlaces([cassy], "2027-06-01").places).toEqual([]);
  });
});

describe("flag off = today's app", () => {
  const row = { household_id: "h1", name: "Madbury", role: "owner", kind: "event", starts_on: "2027-06-11", ends_on: "2027-06-13", host_household_id: null };
  test("householdFromRow off: exactly { id, name, role } + memberCount (097, the member catch-up: today's app)", () => {
    expect(ev.householdFromRow(row, false)).toEqual({ id: "h1", name: "Madbury", role: "owner", memberCount: null });
    expect(ev.householdFromRow({ ...row, member_count: 2 }, false).memberCount).toBe(2);
  });
  test("householdFromRow on: + kind and dates; a pre-093 row is a home", () => {
    expect(ev.householdFromRow(row, true)).toEqual({ id: "h1", name: "Madbury", role: "owner", kind: "event", startsOn: "2027-06-11", endsOn: "2027-06-13", memberCount: null, hostHouseholdId: null, combinedView: "auto", hasItems: false });
    expect(ev.householdFromRow({ household_id: "h", name: "x", role: "member" }, true).kind).toBe("home");
  });
  test("activeEvent is null with the flag off, even on an event", () => {
    expect(ev.activeEvent([cassy], "e1", false)).toBeNull();
    expect(ev.activeEvent([cassy], "e1", true)).toBe(cassy);
  });
  test("endedGuard off hands back the handler itself", () => {
    const fn = () => 1;
    expect(ev.endedGuard(fn, { current: true }, undefined, false)).toBe(fn);
  });
  test("endedGuard on: refuses with the fallback while ended, passes through otherwise", async () => {
    const ref = { current: true };
    const g = ev.endedGuard(async (x) => x * 2, ref, 0, true);
    await expect(g(4)).resolves.toBe(0);
    ref.current = false;
    await expect(g(4)).resolves.toBe(8);
  });
  test("the context maps all three get_my_households reads through householdFromRow", () => {
    expect(CTX.match(/householdFromRow\(row\)/g)).toHaveLength(3);
    expect(CTX).not.toMatch(/id: row\.household_id/);
  });
  test("App: every events surface sits behind EVENTS_ENABLED or a value that is null with it off", () => {
    expect(APP).toContain("const placesSplit = EVENTS_ENABLED ? splitPlaces(myHouseholds) : null;");
    expect(APP).toContain("const openEvent = activeEvent(myHouseholds, activeHouseholdId);");
    expect(APP).toContain("{EVENTS_ENABLED && createEventOpen && (");
    expect(APP).toContain("data-op-events={EVENTS_ENABLED ? EVENTS_FLAG_MARKER : undefined}");
    expect(APP).toContain('data-op-event-ended={eventEnded ? "1" : undefined}');
    // The marker literal never appears in the source, so a flag-off bundle can't carry it.
    expect(APP).not.toContain("op-events:on");
  });
});

describe("Home's List card (empty) names who can add", () => {
  const oa = require("./oneAdd");
  test("an event: \"Everyone aboard can add to it.\"; a home keeps today's line", () => {
    expect(oa.HOME_LIST_EMPTY_SUB_EVENT).toBe("Everyone aboard can add to it.");
    expect(oa.HOME_LIST_EMPTY_SUB).toBe("Everyone in the house can add to it.");
  });
  test("isEvent comes from openEvent, which is null with the flag off and on a home", () => {
    expect(APP).toContain("tipEligible, isEvent: !!openEvent,");
    expect(APP).toContain("export function HomeListCard({ total, open, checked, onAdd, onOpen, tipEligible = false, isEvent = false }) {");
  });
  test("rendered: the event line on an event, today's line on a home", () => {
    const React = require("react");
    const { renderToStaticMarkup } = require("react-dom/server");
    const { HomeListCard } = require("../App");
    const props = { total: 0, open: 0, checked: 0, onAdd: () => {}, onOpen: () => {} };
    expect(renderToStaticMarkup(React.createElement(HomeListCard, { ...props, isEvent: true }))).toContain("Everyone aboard can add to it.");
    const homeHtml = renderToStaticMarkup(React.createElement(HomeListCard, props));
    expect(homeHtml).toContain("Everyone in the house can add to it.");
    expect(homeHtml).not.toContain("aboard");
  });
});

describe("Edit event (the Edit place sheet on an event; flag off and homes unchanged)", () => {
  test("title, field label, footnote and delete read for an event, and keep today's words otherwise", () => {
    expect(APP).toContain('{openEvent ? "Edit event" : "Edit place"}');
    expect(APP).toContain('{openEvent ? "Event" : "Place"}');   // no "name" for iOS AutoFill to read (2026-12-20, prompt 11922e9)
    expect(APP).toContain('{openEvent ? "Anyone aboard can change the photo, the name, the dates and the wordmark." : "Anyone in the place can change the photo, the name, and the wordmark."}');
    expect(APP).toContain('{openEvent ? "Delete event" : "Delete place"}');
    expect(APP).toContain("Deletes {household?.name || (openEvent ? \"this event\" : \"this place\")} for everyone aboard. This can't be undone.");
  });
  test("Starts / Ends only on an event; seeded from it; Save checks them and calls update_event_dates only when they changed", () => {
    expect(APP).toContain('{openEvent && (\n                <div className="op-edit-event-dates op-date-pair"');
    expect(APP).toContain("editPlaceOpened(household, openEvent)");   // seeded from the event (lib/editPlace)
    expect(APP).toContain('setEdStartsOn(o.startsOn); setEdEndsOn(o.endsOn); setEdDatesErr("");');
    expect(APP).toContain("const daysEdited = !!openEvent && editedDays(edOpenedRef.current, days);");
    expect(APP).toContain("const datesProblem = daysEdited ? createEventProblem(edName, edStartsOn, edEndsOn) : null;");
    // the event's days as they are now, the pair checked, and only then the write (Dan 2026-12-24)
    const save = APP.slice(APP.indexOf("const saveEditHousehold = async"), APP.indexOf("const ok = await updateHouseholdBanner(patch, target);"));
    const at = ["if (daysEdited) {", 'select("starts_on, ends_on").eq("id", target)', "if (dates && dates.problem) {", "setEdSaving(false); return;", "!dates.changed ? { error: null }",
      'supabase.rpc("update_event_dates", { p_household_id: target, p_starts_on: dates.startsOn, p_ends_on: dates.endsOn })'].reduce((acc, x) => [...acc, save.indexOf(x, acc.length ? acc[acc.length - 1] : 0)], []);
    expect(at.every((x, n) => x >= 0 && (n === 0 || x > at[n - 1]))).toBe(true);
  });
});

describe("Starts / Ends side by side (E21; Dan's iPhone walk 2026-12-06)", () => {
  test("two equal grid columns with a gap; cells and inputs may shrink; iOS's intrinsic date width neutralised; left-aligned", () => {
    const css = APP.slice(APP.indexOf("export const EVENT_DATES_CSS = `"), APP.indexOf("`;", APP.indexOf("export const EVENT_DATES_CSS = `")));
    expect(css).toContain("display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); column-gap: 12px;");
    expect(css).toContain(".op-date-pair > label { display: flex; flex-direction: column; gap: 6px; min-width: 0; }");
    expect(css).toMatch(/input\[type="date"\] \{ display: block; width: 100%; max-width: 100%; min-width: 0; -webkit-appearance: none; appearance: none; text-align: left;/);
    expect(css).toContain('::-webkit-date-and-time-value { text-align: left; margin: 0; }');
  });
  test("both sheets use it, inside the sheet only (a flag-off DOM never carries it)", () => {
    expect(APP).toContain('<style>{EVENT_DATES_CSS}</style>\n        <div className="op-date-pair">');
    expect(APP).toContain('<div className="op-edit-event-dates op-date-pair" style={{ marginTop: "14px" }}>\n                  <style>{EVENT_DATES_CSS}</style>');
    expect(APP.split("{EVENT_DATES_CSS}").length - 1).toBe(2);
  });
  test("Create: setting Starts sets Ends when Ends is empty or earlier; Ends' min is Starts", () => {
    expect(APP).toContain("onChange={(e) => { setStartsOn(e.target.value); if (!endsOn || e.target.value > endsOn) setEndsOn(e.target.value); }}");
    expect(APP).toContain("min={startsOn || undefined}");
  });
});

describe("joining an event (Dan's walk 2026-12-06): one calm state, then You're aboard", () => {
  const mem = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
  const NOW = Date.UTC(2026, 11, 6, 12);
  test("an event invite's hold (it carries until) is an event's; a home invite's, none, or a stale one is not", () => {
    const a = mem(); cleanEntryUrl("https://x.test/?invite=ABC123&until=2027-05-25", a, NOW, true);
    expect(heldInviteIsEvent(a, NOW)).toBe(true);
    const b = mem(); cleanEntryUrl("https://x.test/?invite=ABC123", b, NOW, true);
    expect(heldInviteIsEvent(b, NOW)).toBe(false);
    expect(heldInviteIsEvent(mem(), NOW)).toBe(false);
    expect(heldInviteIsEvent(null, NOW)).toBe(false);
    const c = mem(); cleanEntryUrl("https://x.test/?invite=ABC123&until=2026-12-01", c, NOW - 30 * 864e5, true);
    expect(heldInviteIsEvent(c, NOW)).toBe(false);   // past its until and its 7 days
    const off = mem(); cleanEntryUrl("https://x.test/?invite=ABC123&until=2027-05-25", off, NOW, false);
    expect(heldInviteIsEvent(off, NOW)).toBe(false);   // flag off never writes until
  });
  test("the words", () => {
    expect(ev.joiningEventLine("Golf Weekend Spring 2027")).toBe("Joining Golf Weekend Spring 2027…");
    expect(ev.joiningEventLine(null)).toBe("Joining the event…");
    expect(ev.aboardBanner("Golf Weekend Spring 2027")).toBe("You're aboard Golf Weekend Spring 2027.");
  });
  test("starts only on a flag-on event hold; the shell stays mounted but hidden; never while signed out", () => {
    expect(APP).toContain("const [eventJoin, setEventJoin] = useState(() => (EVENTS_ENABLED && heldInviteIsEvent(heldStore()) ? { id: null, name: null } : null));");
    expect(APP).toContain("const joiningEvent = eventJoinOn && (isSignedIn || !isLoaded);");
    expect(APP).toContain("{joiningEvent && <JoiningEvent name={eventJoin.name} />}");
    expect(APP).toContain('color: "#2C1A0E", ...(joiningEvent ? { display: "none" } : null) }}>');
  });
  test("ends when the lens and the loaded household are the event, then the banner; ends at once on a failed invite", () => {
    expect(APP).toContain("if (!loading && activeHouseholdId === id && household?.id === id) {");
    expect(APP).toContain("if (!loading && !heldInviteIsEvent(heldStore())) setEventJoin(null);");
    expect(APP.indexOf("const id = eventJoin.id || sessionStorage.getItem(\"just_joined_household_id\");"))
      .toBeLessThan(APP.indexOf("const justJoined = sessionStorage.getItem(\"just_joined_household\");"));   // reads before the banner effect consumes
  });
  test("the banner: an event reads You're aboard <name>. (no emoji); a home keeps today's words", () => {
    expect(APP).toContain("? <span>You're aboard <strong>{joinBanner}</strong>.</span>");
    expect(APP).toContain(": <span>🎉 You joined <strong>{joinBanner}</strong>! Your list is now shared.</span>}");
    expect(APP).toContain("{openEvent && openEvent.name === joinBanner");
  });
  test("the rendered line", () => {
    const React = require("react");
    const { renderToStaticMarkup } = require("react-dom/server");
    const { JoiningEvent } = require("../App");
    const html = renderToStaticMarkup(React.createElement(JoiningEvent, { name: "Golf Weekend Spring 2027" }));
    expect(html).toContain('class="op-joining"');
    expect(html).toContain('role="status"');
    expect(html).toContain("Joining Golf Weekend Spring 2027…");
  });
});

describe("the header is one place's (Dan 2026-12-06: no mixed header on a home ↔ event switch)", () => {
  test("its event, dates and ended state key on the loaded household's id, not the lens", () => {
    expect(APP).toContain("const headerEvent = household?.id ? activeEvent(myHouseholds, household.id) : null;");
    expect(APP).toContain("const headerEnded = isEventEnded(headerEvent);");
    expect(APP).toContain("{headerEvent ? (\n                // Events: the event's name");
    expect(APP).toContain("{headerEnded ? endedLabel(headerEvent) : formatEventDates(headerEvent.startsOn, headerEvent.endsOn, { today: localToday() })}");
    // prompt 81d72ec: the header drops "· N aboard"; an event's members sheet heading carries it.
    expect(APP).not.toContain("` · ${householdMembers.length} aboard`");
    expect(APP).toContain("{(household?.name || \"This place\")} · {openEvent && membersLoaded ? `${householdMembers.length} aboard` : \"Members\"}");
  });
});

describe("invites (E8, E18)", () => {
  const url = "https://dev.ourprovisions.velayo.ai?invite=ABC123";
  test("the share text names the occasion and keeps the code line", () => {
    expect(ev.eventInviteShareText("Cassy", cassy, url))
      .toBe("Cassy invited you to plan Cassy's Bachelorette · Jun 11–13. Code ABC123 if the link doesn't open the app.");
    expect(ev.eventInviteShareText("", cassy, url)).toMatch(/^You're invited to plan Cassy's Bachelorette · Jun 11–13\./);
    expect(ev.eventInviteShareTitle(cassy)).toBe("Cassy's Bachelorette · Jun 11–13");
  });
  test("the link carries until = ends_on + 2", () => {
    expect(new URL(ev.withInviteUntil(url, cassy)).searchParams.get("until")).toBe("2027-06-15");
    expect(ev.withInviteUntil(url, null)).toBe(url);
  });
  test("the hold keeps an event code through until (flag on), and clears the param", () => {
    const store = new Map();
    const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) };
    const heldAt = Date.UTC(2027, 4, 1);   // May 1, six weeks ahead
    const cleaned = cleanEntryUrl(`${url}&until=2027-06-15`, storage, heldAt, true);
    expect(cleaned).not.toMatch(/invite=|until=/);
    expect(readHeld(INVITE_KEY, INVITE_MAX_AGE_MS, storage, Date.UTC(2027, 5, 15, 23))).toBe("ABC123");   // Jun 15, late
    expect(readHeld(INVITE_KEY, INVITE_MAX_AGE_MS, storage, Date.UTC(2027, 5, 16, 0, 1))).toBeNull();     // Jun 16: gone
  });
  test("flag off: the hold is today's {code, heldAt}, 7 days, and until is left alone", () => {
    const store = new Map();
    const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) };
    const heldAt = Date.UTC(2027, 4, 1);
    const cleaned = cleanEntryUrl(`${url}&until=2027-06-15`, storage, heldAt, false);
    expect(cleaned).toMatch(/until=2027-06-15/);
    expect(Object.keys(JSON.parse(store.get(INVITE_KEY)))).toEqual(["code", "heldAt"]);
    expect(readHeld(INVITE_KEY, INVITE_MAX_AGE_MS, storage, heldAt + INVITE_MAX_AGE_MS + 1)).toBeNull();
  });
});

describe("Create event checks", () => {
  test("a name, both days, and an end on or after the start", () => {
    expect(ev.createEventProblem("", "2027-06-11", "2027-06-13")).toBe("Give it a name.");
    expect(ev.createEventProblem("x", "", "2027-06-13")).toBe("Pick when it starts and ends.");
    expect(ev.createEventProblem("x", "2027-06-13", "2027-06-11")).toBe("It ends on or after the day it starts.");
    expect(ev.createEventProblem("x", "2027-06-11", "2027-06-11")).toBeNull();
  });
});

describe("slice 2: household events (E5, E14, E17, E19, E20)", () => {
  const home = { id: "h1", name: "Madbury", kind: "home" };
  const home2 = { id: "h2", name: "Sacandaga", kind: "home" };
  const tg = { id: "e1", name: "Thanksgiving", kind: "event", startsOn: "2027-11-25", endsOn: "2027-11-26", hostHouseholdId: "h1" };
  const solo = { id: "e2", name: "Golf", kind: "event", startsOn: "2027-11-20", endsOn: "2027-11-21", hostHouseholdId: null };

  test("a household event has a host; a standalone one has none", () => {
    expect(ev.isHouseholdEvent(tg)).toBe(true);
    expect(ev.isHouseholdEvent(solo)).toBe(false);
    expect(ev.isHouseholdEvent(home)).toBe(false);
  });

  test("E20: the picker defaults to the open place when it is a home, else the first home", () => {
    expect(ev.defaultHostId([home, home2], "h2")).toBe("h2");
    expect(ev.defaultHostId([home, home2], "e1")).toBe("h1");
    expect(ev.defaultHostId([], "h1")).toBeNull();
  });

  test("E19: the confirmation names who comes aboard and who leaves", () => {
    expect(ev.hostChangeLine("Christmas Eve 2026", null, "Madbury_Dev")).toBe("Everyone in Madbury_Dev will be aboard Christmas Eve 2026.");
    expect(ev.hostChangeLine("Christmas Eve 2026", "Madbury_Dev", null)).toBe("Madbury_Dev's members will leave Christmas Eve 2026 unless they were invited as guests.");
    expect(ev.hostChangeLine("X", "A", "B")).toBe("Everyone in B will be aboard X. A's members will leave X unless they were invited as guests.");
    expect(ev.hostChangeLine("X", "A", "A")).toBeNull();
  });

  test("E5: an event shows on its host's list while its own list has something on it, until it has ended", () => {
    const tgi = { ...tg, hasItems: true };
    ["2027-06-01", "2027-11-10", "2027-11-11", "2027-11-26"].forEach((day) => {   // the last one is its last day
      expect(ev.inCombinedWindow(tg, day)).toBe(false);    // no date brings it in (Dan 2026-12-26)
      expect(ev.inCombinedWindow(tgi, day)).toBe(true);
    });
    expect(ev.inCombinedWindow(tg, "2027-11-28")).toBe(false);   // the grace, nothing on its list (Dan 2026-12-25)
    expect(ev.inCombinedWindow({ ...tg, hasItems: true }, "2027-11-28")).toBe(true);
    expect(ev.inCombinedWindow({ ...tg, hasItems: true }, "2027-11-29")).toBe(false);
    expect(ev.inCombinedWindow(solo, "2027-11-20")).toBe(false);
    expect(ev.hostedLiveEvents([home, tgi, solo], "h1", "2027-11-20", true).map((e) => e.id)).toEqual(["e1"]);
    expect(ev.hostedLiveEvents([home, tg, solo], "h1", "2027-11-20", true)).toEqual([]);
    expect(ev.hostedLiveEvents([home, tgi], "h1", "2027-11-20", false)).toEqual([]);
    expect(ev.hostedLiveEvents([home, tgi], "h2", "2027-11-20", true)).toEqual([]);
  });

  describe("E22 past the last day (Dan 2026-12-25): a one-day Dec 24 event stays only while its list has something on it", () => {
    const eve = (combinedView, hasItems) => ({ ...tg, startsOn: "2026-12-24", endsOn: "2026-12-24", combinedView, hasItems });
    test.each(["auto", "always"])("%s", (mode) => {
      const shows = (day) => [false, true].map((items) => ev.inCombinedWindow(eve(mode, items), day));   // [empty, with items]
      expect(shows("2026-12-24")).toEqual([mode === "always", true]);
      expect(shows("2026-12-25")).toEqual([false, true]);
      expect(shows("2026-12-26")).toEqual([false, true]);
      expect(shows("2026-12-27")).toEqual([false, false]);
    });
    test("never: hidden throughout", () => {
      ["2026-12-24", "2026-12-25", "2026-12-26", "2026-12-27"].forEach((day) => [false, true].forEach((items) => expect(ev.inCombinedWindow(eve("never", items), day)).toBe(false)));
    });
    test("the event itself, its grace and its place in Places don't change", () => {
      expect(ev.isEventEnded(eve("auto", false), "2026-12-26")).toBe(false);
      expect(ev.isEventEnded(eve("auto", false), "2026-12-27")).toBe(true);
      expect(ev.splitPlaces([eve("auto", false)], "2026-12-26").events).toHaveLength(1);
    });
    test("the last item in the cart, the next presence read in: Wrap up on All still has the event to close", () => {
      // has_items counts a row in the cart (walk: event-pill-grace), so the read 30 s later still says true
      const row = { household_id: "e1", name: "Christmas Eve", role: "via_host", kind: "event", starts_on: "2026-12-24", ends_on: "2026-12-24", host_household_id: "h1", combined_view: "auto", has_items: true };
      expect(ev.hostedLiveEvents([ev.householdFromRow(row, true)], "h1", "2026-12-25", true).map((x) => x.id)).toEqual(["e1"]);
      expect(ev.hostedLiveEvents([ev.householdFromRow({ ...row, has_items: false }, true)], "h1", "2026-12-25", true)).toEqual([]);   // wrapped up
    });
    test("a picked pill that goes away: the List shows All", () => {
      expect(APP).toContain('const listFilter = !hostedEvents.length ? "home"\n    : combinedPick.for === household?.id && (combinedPick.filter === "home" || hostedEvents.some((e) => e.id === combinedPick.filter)) ? combinedPick.filter : "all";');
    });
  });

  test("E22 (096): the event's own setting — auto (only with items), always, never; all end with the event", () => {
    // Christmas Eve on Dec 24, seen on Dec 6 (Dan's walk): auto with items shows; auto empty never does
    const xmas = { ...tg, startsOn: "2026-12-24", endsOn: "2026-12-24" };
    expect(ev.inCombinedWindow({ ...xmas, combinedView: "auto", hasItems: true }, "2026-11-24")).toBe(true);
    expect(ev.inCombinedWindow({ ...xmas, combinedView: "auto", hasItems: false }, "2026-11-24")).toBe(false);
    expect(ev.inCombinedWindow({ ...xmas, combinedView: "auto", hasItems: false }, "2026-12-14")).toBe(false);   // 10 days out: the 2-week rule is gone (Dan 2026-12-26)
    expect(ev.inCombinedWindow({ ...xmas, combinedView: "auto", hasItems: false }, "2026-12-24")).toBe(false);
    expect(ev.inCombinedWindow({ ...xmas, combinedView: "always", hasItems: false }, "2026-11-24")).toBe(true);
    expect(ev.inCombinedWindow({ ...xmas, combinedView: "never", hasItems: true }, "2026-12-24")).toBe(false);
    expect(ev.inCombinedWindow({ ...xmas, combinedView: "always", hasItems: true }, "2026-12-27")).toBe(false);   // ended (2-day grace)
    expect(ev.inCombinedWindow({ ...solo, combinedView: "always" }, "2027-11-20")).toBe(false);   // standalone: no host view
    // each event follows its own setting
    const a = { ...xmas, id: "ea", combinedView: "always" }, b = { ...xmas, id: "eb", combinedView: "never" };
    expect(ev.hostedLiveEvents([home, a, b], "h1", "2026-11-24", true).map((e) => e.id)).toEqual(["ea"]);
    // rows from get_my_households: before 096 (no columns) read as auto / no items
    expect(ev.householdFromRow({ household_id: "e9", kind: "event", host_household_id: "h1", starts_on: "2026-12-24", ends_on: "2026-12-24" }, true)).toMatchObject({ combinedView: "auto", hasItems: false });
    expect(ev.householdFromRow({ household_id: "e9", kind: "event", combined_view: "never", has_items: true }, true)).toMatchObject({ combinedView: "never", hasItems: true });
    // host members only: the host home in my places; a guest (no host row) can't set it
    expect(ev.canSetCombinedView(xmas, [home, xmas])).toBe(true);
    expect(ev.canSetCombinedView(xmas, [xmas])).toBe(false);
    expect(ev.canSetCombinedView(solo, [home, solo])).toBe(false);
    expect(ev.COMBINED_CHOICES.map((c) => c.label)).toEqual(["Automatically", "Always", "Never"]);
    expect(ev.COMBINED_CHOICES[0].line).toBe("When it has items");
  });

  test("E14 / E17: host members join as via_host rows of their own; two groups", () => {
    const members = [{ id: "m1", user_id: "u1", role: "member" }];
    const profiles = [
      { user_id: "u1", clerk_id: null, full_name: "Sue", email: null, via_host: false, place_name: null },
      { user_id: "u2", clerk_id: null, full_name: "Elly", email: null, via_host: true, place_name: "Madbury" },
    ];
    const merged = ev.mergeHostMembers(members, profiles);
    expect(merged.map((m) => [m.user_id, !!m.viaHost])).toEqual([["u1", false], ["u2", true]]);
    expect(merged[1].role).toBe("via_host");
    const g = ev.memberGroups(merged);
    expect(g.fromHost.map((m) => m.user_id)).toEqual(["u2"]);
    expect(g.guests.map((m) => m.user_id)).toEqual(["u1"]);
    expect(ev.hostNameFor(tg, [], merged)).toBe("Madbury");
    expect(ev.hostNameFor(tg, [home], [])).toBe("Madbury");
    expect(ev.hostNameFor(solo, [home], merged)).toBeNull();
  });

  test("source gates: flag off keeps today's member merge and the single-id list RPC", () => {
    const HOOK = fs.readFileSync(path.join(SRC, "hooks", "useProvisions.js"), "utf8");
    expect(HOOK).toContain("EVENTS_ENABLED ? mergeHostMembers(members, profiles) : (members || []).map(m => ({");
    expect(HOOK).toContain('const hostedIds = EVENTS_ENABLED ? hostedLiveEvents(');
    expect(HOOK).toContain('await db.rpc("get_list_items_for_household", { p_household_id: householdId });');
    expect(APP).toContain("{!isMe && m.role !== 'owner' && !m.viaHost && (");
    // a refused combined read (an event no longer reachable) reads the home alone and never holds the polls
    expect(HOOK).toContain('if (plural && plural.error && (plural.error.code === "42501" || plural.status === 403)) {');
  });
});

describe("Edit event / Edit place: who created it (Dan 2026-12-15)", () => {
  const noon = "2026-12-11T17:00:00Z";
  const firstOf = (uid) => ({ u2: "Evie" }[uid] || "");
  test("mine: You created this {event|place} · {Mon D}", () => {
    expect(ev.creatorLine({ isEvent: true, createdBy: "u1", createdAt: noon, myUserId: "u1", firstOf })).toEqual({ mine: true, noun: "event", date: "Dec 11" });
    expect(ev.creatorLine({ isEvent: false, createdBy: "u1", createdAt: noon, myUserId: "u1", firstOf })).toEqual({ mine: true, noun: "place", date: "Dec 11" });
  });
  test("someone else's: their first name and the date; no name, no date or no creator read → nothing", () => {
    expect(ev.creatorLine({ isEvent: true, createdBy: "u2", createdAt: noon, myUserId: "u1", firstOf })).toEqual({ mine: false, noun: "event", date: "Dec 11", first: "Evie" });
    expect(ev.creatorLine({ isEvent: true, createdBy: "u9", createdAt: noon, myUserId: "u1", firstOf })).toBeNull();
    expect(ev.creatorLine({ isEvent: true, createdBy: null, createdAt: noon, myUserId: "u1", firstOf })).toBeNull();
    expect(ev.creatorLine({ isEvent: true, createdBy: "u2", createdAt: null, myUserId: "u1", firstOf })).toBeNull();
  });
  test("it renders under the footer, the name masked; the household read carries created_by and created_at", () => {
    const at = APP.indexOf('"Anyone in the place can change the photo, the name, and the wordmark."}');
    const line = APP.indexOf("const cr = creatorLine({ isEvent: !!openEvent, createdBy: household?.created_by, createdAt: household?.created_at, myUserId: _internalUserId?.current, firstOf: firstNameOf });");
    expect(at).toBeGreaterThan(0);
    expect(line).toBeGreaterThan(at);
    expect(line).toBeLessThan(APP.indexOf("{/* Creator-only Delete danger zone (spec D3/D4) */}"));
    expect(APP).toContain("{cr.mine ? `You created this ${cr.noun} · ${cr.date}`");
    expect(APP).toContain(': <>Created by <span className="op-name">{cr.first}</span> · {cr.date}. Only <span className="op-name">{cr.first}</span> can delete it.</>}');
    const PROV = fs.readFileSync(path.join(__dirname, "..", "hooks", "useProvisions.js"), "utf8");
    expect(PROV).toContain('const BANNER_COLS = "photo_path, photo_position_x, photo_position_y, photo_zoom, banner_wordmark, created_by, created_at";');
  });
});
