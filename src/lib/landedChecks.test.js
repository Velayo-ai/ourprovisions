import { noteLanded, retireLanded, eventStatus, syncedStatus } from "./landedChecks";
const fs = require("fs"), path = require("path");
const SRC = fs.readFileSync(path.join(__dirname, "../hooks/useProvisions.js"), "utf8").replace(/\r\n/g, "\n");
// what the poll does with one event row: retire, then show
const read = (landed, readNo, status, pending = new Map()) => { retireLanded(landed, readNo); return eventStatus({ id: "butter", status }, pending, landed); };

test("THE FLIP: a read begun before the check landed (no. 7) doesn't show it undone", () => {
  const landed = new Map(); noteLanded(landed, "butter", "bought", true, 7);
  expect(read(landed, 7, "pending")).toBe("bought");
});
test("the first read begun after it (no. 8) is shown as it is: someone else's uncheck isn't hidden", () => {
  const landed = new Map(); noteLanded(landed, "butter", "bought", true, 7);
  expect(read(landed, 8, "pending")).toBe("pending");
  expect(landed.size).toBe(0);
});
test("a newer tap still being sent wins over what landed; other rows are the read's", () => {
  const landed = new Map(); noteLanded(landed, "butter", "bought", true, 7);
  expect(read(landed, 7, "pending", new Map([["butter", "pending"]]))).toBe("pending");
  expect(eventStatus({ id: "eggs", status: "pending" }, new Map(), landed)).toBe("pending");
});
test("useProvisions: retired before the rows are shown; noted on both event paths and never for a refusal", () => {
  const inner = SRC.slice(SRC.indexOf("async function loadListItemsInner"), SRC.indexOf("setEventRowsReadFor(polledEvents"));
  expect(inner.indexOf("retireLanded(landedChecksRef.current, readNo)")).toBeGreaterThan(-1);
  expect(inner.indexOf("retireLanded(landedChecksRef.current, readNo)")).toBeLessThan(inner.indexOf("eventStatus(r, pending, landedChecksRef.current)"));
  const tap = SRC.slice(SRC.indexOf("const toggleEventChecked ="), SRC.indexOf("const adjustEventQty ="));
  expect(tap).toMatch(/if \(!res\.queued && !res\.refused\) noteLanded\(/);
  const flush = SRC.slice(SRC.indexOf("async function sendQueuedEventChecks"), SRC.indexOf("const wrapUpEvents ="));
  expect(flush).toMatch(/if \(!res\.refused\) noteLanded\(/);
});

test("a tap with no signal is compared with what just landed, not the older read; unknown when the server changed nothing", () => {
  const landed = new Map(); noteLanded(landed, "butter", "bought", true, 7);
  expect(syncedStatus("butter", landed, false)).toBe(true);
  noteLanded(landed, "butter", "bought", false, 7);
  expect(syncedStatus("butter", landed, false)).toBe(null);
  retireLanded(landed, 8);
  expect(syncedStatus("butter", landed, false)).toBe(false);
});
