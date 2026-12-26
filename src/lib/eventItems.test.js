// The first item on an event's list shows the event at home at once (E22, Dan 2026-12-26): lib/eventItems and its wiring.
import fs from "fs";
import path from "path";
import { ADD_LANDS_MS, createEventItems, withEventItems } from "./eventItems";
import { hostedLiveEvents } from "./events";

const SRC = path.join(__dirname, "..");
const read = (...p) => fs.readFileSync(path.join(SRC, ...p), "utf8").replace(/\r\n/g, "\n");
const home = { id: "h1", name: "Madbury", kind: "home" };
const dinner = (hasItems) => ({ id: "e1", name: "Dinner", kind: "event", hostHouseholdId: "h1", startsOn: "2027-01-05", endsOn: "2027-01-05", combinedView: "auto", hasItems });
const shown = (list) => hostedLiveEvents(list, "h1", "2026-12-26", true).map((e) => e.id);

test("the item just added marks the event, so the home shows it before any read", () => {
  const before = [home, dinner(false)];
  expect(shown(before)).toEqual([]);
  expect(shown(withEventItems(before, "e1"))).toEqual(["e1"]);
});

test("nothing to change: the same list back, so nothing re-renders", () => {
  const list = [home, dinner(true)];
  expect(withEventItems(list, "e1")).toBe(list);
  expect(withEventItems(list, "gone")).toBe(list);
  expect(withEventItems([], "e1")).toEqual([]);
});

test("a read that began before the add, or while it was on its way, can't take the pill off; a later one can", () => {
  let t = 1000;
  const items = createEventItems(() => t);
  const early = items.startRead();
  t = 5000; items.saw("e1", true);
  expect(shown(items.settle(early, [home, dinner(false)]))).toEqual(["e1"]);
  expect(shown(items.settle(5000 + ADD_LANDS_MS - 1, [home, dinner(false)]))).toEqual(["e1"]);
  expect(shown(items.settle(5000 + ADD_LANDS_MS, [home, dinner(false)]))).toEqual([]);   // someone removed it since
  expect(shown(items.settle(early, [home, dinner(false)]))).toEqual([]);                  // and the note is spent
});

test("the last item gone inside the event: the server's word from the next read on", () => {
  const items = createEventItems(() => 1000);
  items.saw("e1", true); items.saw("e1", false);
  expect(shown(items.settle(1000, [home, dinner(false)]))).toEqual([]);
});

test("other places pass through untouched", () => {
  const items = createEventItems(() => 1000);
  items.saw("e1", true);
  const rows = [home, dinner(true)];
  const out = items.settle(1000, rows);
  expect(out[0]).toBe(home); expect(out[1]).toBe(rows[1]);
});

test("wiring: App says it for the loaded event only; all three households reads settle through it", () => {
  const app = read("App.js"), ctx = read("contexts", "ActiveHouseholdContext.js");
  // both the lens and the loaded place: a switch empties the rows after the lens has moved, and must not take the note back
  expect(app).toContain("const eventHereId = openEvent && household?.id === openEvent.id ? openEvent.id : null;");
  expect(app).toContain("if (eventHereId) noteEventItems(eventHereId, eventHereLive);");
  expect(ctx.match(/itemsAt = eventItems\.startRead\(\);/g)).toHaveLength(3);
  expect(ctx.match(/eventItems\.settle\(itemsAt, placeNames\.settle\(readAt, /g)).toHaveLength(3);
});
