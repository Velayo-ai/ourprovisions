// Off grid and coming back (Dan 2026-12-25): with no reads while hidden, nothing had answered since a signal lost and found
// again meanwhile. The icon must not flash on return; a real loss still shows.
import { act, render, screen } from "@testing-library/react";
import { ConnectivityProvider, useConnectivity } from "./ConnectivityContext";
import { OFFLINE_HOLD_MS, RETURN_GRACE_MS } from "../lib/offlineMode";

let visibility, online, api;
const Probe = () => { api = useConnectivity(); return <p>{api.offline ? "off grid" : "on"}</p>; };
const turn = (v) => act(() => { visibility = v; document.dispatchEvent(new Event("visibilitychange")); });
const signal = (on) => act(() => { online = on; window.dispatchEvent(new Event(on ? "online" : "offline")); });
const advance = (ms) => act(() => { jest.advanceTimersByTime(ms); });
const fail = () => act(() => { api.reportTransientFailure(); });
const answer = () => act(() => { api.reportSuccess(); });

beforeEach(() => {
  jest.useFakeTimers();
  visibility = "visible"; online = true;
  jest.spyOn(document, "visibilityState", "get").mockImplementation(() => visibility);
  jest.spyOn(window.navigator, "onLine", "get").mockImplementation(() => online);
  render(<ConnectivityProvider><Probe /></ConnectivityProvider>);
  advance(10); answer(); advance(10);
});
afterEach(() => { signal(true); jest.restoreAllMocks(); jest.useRealTimers(); });
const shown = (t) => expect(screen.getByText(t)).toBeInTheDocument();

test("on screen, a failed request shows Off grid at once, as before", () => {
  fail(); shown("off grid");
});
test("signal lost and found while hidden: no Off grid on return, before or after the first answer", () => {
  turn("hidden"); signal(false); advance(60000); signal(true); advance(60000);
  turn("visible"); shown("on");
  advance(300); answer(); advance(20000); shown("on");
});
test("a read cut off by the hiding fails on return: nothing shows if the refresh answers", () => {
  turn("hidden"); advance(60000); turn("visible");
  fail(); shown("on");
  advance(500); answer(); advance(RETURN_GRACE_MS + 1000); shown("on");
});
test("back with no answer at all: Off grid after the grace; the device's own offline shows at once", () => {
  turn("hidden"); advance(60000); turn("visible"); fail();
  advance(RETURN_GRACE_MS - 100); shown("on");
  advance(200); shown("off grid");
});
test("back with the device offline: Off grid at once", () => {
  turn("hidden"); signal(false); advance(1000); turn("visible"); shown("off grid");
});
test("already off grid when hidden, signal back meanwhile: the first answer clears it, without another 10 s", () => {
  signal(false); shown("off grid");
  turn("hidden"); advance(60000); signal(true); advance(OFFLINE_HOLD_MS);
  turn("visible"); shown("off grid");   // what was on screen stays until an answer
  answer(); shown("on");
});
test("a short trip away doesn't cut the 10 s hold", () => {
  signal(false); turn("hidden"); advance(1000); signal(true); advance(1000); turn("visible");
  answer(); shown("off grid");
  advance(OFFLINE_HOLD_MS + 100); shown("on");
});
