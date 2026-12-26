// lib/pollPace (Dan 2026-12-25): no reads while hidden, one list check a minute after 30 untouched minutes, one refresh on
// return, sends never slowed.
const fs = require("fs");
const path = require("path");

const MIN = 60 * 1000;
let pace, visibility, online;
const flushAsync = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };
const advance = async (ms) => { jest.advanceTimersByTime(ms); await flushAsync(); };
const show = async () => { visibility = "visible"; document.dispatchEvent(new Event("visibilitychange")); await flushAsync(); };
const hide = async () => { visibility = "hidden"; document.dispatchEvent(new Event("visibilitychange")); await flushAsync(); };
const touch = async (type = "pointerdown") => { window.dispatchEvent(new Event(type)); await flushAsync(); };
const mouse = async (x, y) => { window.dispatchEvent(new MouseEvent("mousemove", { screenX: x, screenY: y })); await flushAsync(); };

// every listener a loaded copy of the modules adds, so one test's copy doesn't hear the next one's events
let added;
beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date("2026-12-25T15:00:00Z"));
  jest.resetModules();
  visibility = "visible"; online = true; added = [];
  jest.spyOn(document, "visibilityState", "get").mockImplementation(() => visibility);
  jest.spyOn(window.navigator, "onLine", "get").mockImplementation(() => online);
  for (const target of [window, document]) {
    const add = target.addEventListener.bind(target);
    jest.spyOn(target, "addEventListener").mockImplementation((t, fn, o) => { added.push([target, t, fn, o]); add(t, fn, o); });
  }
  pace = require("./pollPace");
});
afterEach(() => {
  added.forEach(([target, t, fn, o]) => target.removeEventListener(t, fn, o));
  jest.restoreAllMocks();
  jest.useRealTimers();
});
const poll = () => {
  const calls = { flush: 0, list: 0, cycle: 0 };
  const p = pace.makeListPoll({ flush: () => { calls.flush += 1; }, readList: () => { calls.list += 1; }, readCycle: () => { calls.cycle += 1; } });
  const id = setInterval(p.tick, 2000);
  return { calls, p, stop: () => clearInterval(id) };
};

describe("the rule", () => {
  test("29 min 59 s is normal, 30 min is slow, hidden is stopped whatever the time", () => {
    expect(pace.paceFor({ hidden: false, sinceTouchMs: 30 * MIN - 1000 })).toBe("normal");
    expect(pace.paceFor({ hidden: false, sinceTouchMs: 30 * MIN })).toBe("slow");
    expect(pace.paceFor({ hidden: true, sinceTouchMs: 0 })).toBe("stopped");
    expect(pace.paceFor({ hidden: true, sinceTouchMs: 90 * MIN })).toBe("stopped");
  });
  test("visible but not focused is normal", () => {
    window.dispatchEvent(new Event("blur"));
    expect(pace.pollPace()).toBe("normal");
    expect(pace.readsOpen()).toBe(true);
  });
  test("offline closes the reads as before", () => {
    online = false;
    expect(pace.readsOpen()).toBe(false);
  });
});

describe("hidden", () => {
  test("the reads stop and the flush goes on", async () => {
    const { calls } = poll();
    await advance(10000);
    expect(calls).toEqual({ flush: 5, list: 5, cycle: 5 });
    await hide();
    await advance(2 * MIN);
    expect(calls).toEqual({ flush: 65, list: 5, cycle: 5 });
    expect(pace.readsOpen()).toBe(false);
  });
  test("return: one refresh of everything, the token first, and no tick reads ahead of it", async () => {
    const order = [];
    let gotToken;
    pace.setTokenRenewal(() => { order.push("token"); return new Promise((r) => { gotToken = r; }); });
    pace.subscribeRefresh(() => { order.push("list"); });
    pace.subscribeRefresh(() => { order.push("presence"); });
    const { calls } = poll();
    await hide(); await advance(2 * MIN); await show();
    expect(order).toEqual(["token"]);
    await advance(4000);
    expect(calls.list).toBe(0);
    expect(pace.readsOpen()).toBe(false);
    gotToken("t"); await flushAsync();
    expect(order).toEqual(["token", "list", "presence"]);
    expect(pace.readsOpen()).toBe(true);
    await advance(2000);
    expect(calls.list).toBe(1);
  });
  test("a token that never comes holds the reads 8 s at most; one that fails doesn't hold them", async () => {
    const read = jest.fn();
    pace.subscribeRefresh(read);
    pace.setTokenRenewal(() => new Promise(() => {}));
    await hide(); await advance(5000); await show();
    await advance(7900); expect(read).not.toHaveBeenCalled();
    await advance(200); expect(read).toHaveBeenCalledTimes(1);
    pace.setTokenRenewal(() => { throw new Error("no radio"); });
    await hide(); await advance(5000); await show();
    expect(read).toHaveBeenCalledTimes(2);
  });
  test("ten quick hides and shows: two refreshes, never two at once", async () => {
    let live = 0, most = 0;
    const read = jest.fn(() => { live += 1; most = Math.max(most, live); return new Promise((r) => setTimeout(() => { live -= 1; r(); }, 300)); });
    pace.subscribeRefresh(read);
    for (let i = 0; i < 10; i++) { await hide(); await advance(50); await show(); await advance(50); }
    await advance(10000);
    expect(read).toHaveBeenCalledTimes(2);
    expect(most).toBe(1);
  });
  test("hidden again before the refresh is due: it waits for the next return", async () => {
    const read = jest.fn();
    pace.subscribeRefresh(read);
    await hide(); await show();               // the first
    await hide(); await show(); await hide();   // the second is waiting out the gap
    await advance(5000);
    expect(read).toHaveBeenCalledTimes(1);
    await show();
    expect(read).toHaveBeenCalledTimes(2);
  });
  test("a return with no signal refreshes when the signal does", async () => {
    const read = jest.fn();
    pace.subscribeRefresh(read);
    await hide(); online = false; window.dispatchEvent(new Event("offline"));
    await advance(MIN); await show();
    expect(read).not.toHaveBeenCalled();
    online = true; window.dispatchEvent(new Event("online")); await flushAsync();
    expect(read).toHaveBeenCalledTimes(1);
  });
  test("a poll that has been unmounted isn't refreshed", async () => {
    const read = jest.fn();
    pace.subscribeRefresh(read)();
    await hide(); await advance(5000); await show();
    expect(read).not.toHaveBeenCalled();
  });
});

describe("untouched", () => {
  test("after 30 minutes one list check a minute, the trip and the rest stop, the flush goes on", async () => {
    const { calls } = poll();
    await advance(30 * MIN - 1000);
    expect(pace.pollPace()).toBe("normal");
    await advance(1000);
    expect(pace.pollPace()).toBe("slow");
    expect(pace.readsOpen()).toBe(false);
    const at = { ...calls };
    await advance(10 * MIN);
    expect(calls.list - at.list).toBe(10);
    expect(calls.cycle - at.cycle).toBe(0);
    expect(calls.flush - at.flush).toBe(300);
  });
  test("a touch at 29 min 59 s starts the 30 minutes again, with no refresh", async () => {
    const read = jest.fn();
    pace.subscribeRefresh(read);
    await advance(30 * MIN - 1000); await touch();
    expect(read).not.toHaveBeenCalled();
    await advance(30 * MIN - 1000);
    expect(pace.pollPace()).toBe("normal");
  });
  test.each(["pointerdown", "touchstart", "wheel", "keydown", "input"])("a %s at 30 min refreshes at once and is normal again", async (type) => {
    const read = jest.fn();
    pace.subscribeRefresh(read);
    await advance(30 * MIN); await touch(type);
    expect(read).toHaveBeenCalledTimes(1);
    expect(pace.pollPace()).toBe("normal");
  });
  test("a mouse move counts; the browser's own move under a still mouse, and the app's own scroll, don't", async () => {
    const read = jest.fn();
    pace.subscribeRefresh(read);
    await mouse(10, 10);
    await advance(30 * MIN);
    await mouse(10, 10); await touch("scroll");
    expect(pace.pollPace()).toBe("slow");
    await mouse(11, 10);
    expect(pace.pollPace()).toBe("normal");
    expect(read).toHaveBeenCalledTimes(1);
  });
  test("hidden past 30 minutes, then visible: the return counts as a touch", async () => {
    const read = jest.fn();
    pace.subscribeRefresh(read);
    await advance(20 * MIN); await hide(); await advance(45 * MIN);
    expect(pace.pollPace()).toBe("stopped");
    await show();
    expect(pace.pollPace()).toBe("normal");
    expect(read).toHaveBeenCalledTimes(1);
  });
});

describe("every poll asks here", () => {
  const src = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8").replace(/\r\n/g, "\n");
  test("list, trip, catalog, asks, meals, placements, photos, family news, presence, version", () => {
    const hook = src("hooks/useProvisions.js"), app = src("App.js"), place = src("contexts/ActiveHouseholdContext.js"), ver = src("hooks/useVersionCheck.js");
    expect(hook).toContain("const listTick = listPoll.tick;");
    expect(hook).toContain("const catalogTick = () => { if (!readsOpen()) return; refreshCatalogRef.current(); refreshAsksRef.current(); refreshGoalRef.current(); };");
    expect(hook).toContain("subscribeRefresh(() => Promise.all([listPoll.refresh(), refreshCatalogRef.current(), refreshAsksRef.current(), refreshGoalRef.current()]))");
    expect(app).toContain("if (!readsOpen()) return;");
    expect(app).toContain("subscribeRefresh(() => Promise.all([refreshMeals(), loadMealPhotosRef.current()]))");
    expect(app).toContain("setInterval(() => { if (readsOpen()) read(); }, FAMILY_NEWS_POLL_MS)");
    expect(place).toContain('setInterval(() => { if (readsOpen()) checkPresence("poll"); }, 30000)');
    expect(ver).toContain('pollPace() === "normal"');
  });
  test("no other setInterval in the app: a new one is added to this list with its pace", () => {
    const count = (f) => (src(f).match(/setInterval\(/g) || []).length;
    // App.js: the Clerk activation check (no request) + meals + family news
    expect([count("App.js"), count("hooks/useProvisions.js"), count("contexts/ActiveHouseholdContext.js"), count("hooks/useVersionCheck.js")]).toEqual([3, 2, 1, 1]);
  });
});
