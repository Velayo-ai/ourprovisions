// event-dates-walk.js — Edit event's two days, saved together (lib/editPlace, Dan 2026-12-24). Events builds only, phone
// view, one house. The other person is a REST call: the server moves while this phone still shows the old days.
//   1  the start is moved here, the end is moved there: both stay (this phone's old end doesn't go up over the new one)
//   2  the start is moved here to after the end someone just set: "It ends on or after the day it starts.", the sheet
//      stays open showing both days, and nothing is saved
//   3  the end put right in the same sheet: saved
//   4  a rename alone sends no days
// Clean-up, always: the event deleted, read back.
//   OP_HOUSE="Harness B" OP_USER=B node -r ./local/use-local.js walks/event-dates-walk.js
const lib = require("../lib");
const houses = require("../houses");
const { restFor } = require("../local/rest");
const { log, sleep, connect, firstPage, applyView } = lib;
const BASE = lib.DEV_URL;
const plus = (n) => { const t = new Date(); t.setHours(12, 0, 0, 0); t.setDate(t.getDate() + n); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`; };
let pass = 0, total = 0;
const check = (name, ok, detail = "") => { total++; if (ok) pass++; log(`${ok ? "PASS" : "FAIL"}  ${name}${!ok && detail ? "  — " + String(detail).slice(0, 400) : ""}`); };
const waitFor = async (fn, ms = 10000, step = 200) => { const t0 = Date.now(); let v; while (Date.now() - t0 < ms) { v = await fn(); if (v) return v; await sleep(step); } return v; };

(async () => {
  const h = houses.current();
  if (!h || !h.id) throw new Error(`OP_HOUSE must name a pool house (got ${process.env.OP_HOUSE})`);
  const b = await connect(); const p = await firstPage(b); await applyView(p);
  const go = async () => {
    await p.goto(`${BASE}?evdt=${Date.now()}#/home`, { waitUntil: "networkidle2" });
    await p.waitForFunction(() => window.Clerk && window.Clerk.user, { timeout: 30000 });
    await p.waitForSelector('button[aria-label="Manage place"]', { visible: true, timeout: 30000 });
  };
  await go();
  if ((await p.evaluate(() => document.querySelector(".app-root")?.getAttribute("data-op-events"))) !== "op-events:on") throw new Error("not an events build");
  const { rest, rpc } = restFor(p);
  const name = `EVDT ${Date.now().toString(36)}`;
  let id = null;
  const row = async () => (await rest("GET", `households?select=name,starts_on,ends_on&id=eq.${id}`))[0];
  const there = (s, e) => rpc("update_event_dates", { p_household_id: id, p_starts_on: s, p_ends_on: e });
  const dates = () => p.evaluate(() => [...document.querySelectorAll('.op-edit-event-dates input[type="date"]')].map((i) => i.value));
  const err = () => p.evaluate(() => [...document.querySelectorAll('.field-error[role="alert"]')].map((x) => x.textContent.trim()).join(" | "));
  const setDay = (i, v) => p.evaluate((n, x) => {
    const el = document.querySelectorAll('.op-edit-event-dates input[type="date"]')[n];
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(el, x);
    el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true }));
  }, i, v);
  const save = () => p.evaluate(() => [...document.querySelectorAll("button")].find((x) => x.textContent.trim() === "Save" && x.offsetParent)?.click());
  const closed = () => waitFor(async () => (await dates()).length === 0, 10000);
  const openEdit = async () => {
    if (!(await p.$(".op-places-sheet"))) await p.evaluate(() => document.querySelector('button[aria-label="Manage place"]').click());
    await waitFor(() => p.evaluate(() => !!document.querySelector('button[aria-labelledby^="hh-verb-edit"], .op-places-sheet')), 6000); await sleep(500);
    await p.evaluate((x) => (document.querySelector(`button[aria-labelledby="hh-verb-edit hh-name-${x}"]`) || [...document.querySelectorAll(".op-places-sheet button")].find((y) => y.querySelector(`#hh-name-${CSS.escape(x)}`)))?.click(), id);
    return waitFor(async () => (await dates()).length === 2, 6000);
  };
  const rpcs = [];
  p.on("request", (r) => { if (/rpc\/update_event_dates/.test(r.url()) && r.method() === "POST") rpcs.push(r.postData()); });
  try {
    const made = await rpc("create_event", { p_name: name, p_starts_on: plus(10), p_ends_on: plus(12), p_host_household_id: h.id });
    id = typeof made === "string" ? made : made?.household_id || made?.id || (await rest("GET", `households?select=id&name=eq.${encodeURIComponent(name)}&deleted_at=is.null`))[0].id;
    await p.evaluate((x) => localStorage.setItem(`activeHouseholdId:${window.Clerk.user.id}`, x), id);
    await go();

    check("the Edit event sheet opens with its two days", !!(await openEdit()) && JSON.stringify(await dates()) === JSON.stringify([plus(10), plus(12)]), JSON.stringify(await dates()));
    await there(plus(10), plus(15));                       // someone moves the end; this phone still shows the old one
    await setDay(0, plus(11)); await save(); await closed();
    let r = await row();
    check("1: my new start and their new end both stay", r.starts_on === plus(11) && r.ends_on === plus(15), JSON.stringify(r));

    await waitFor(async () => { await openEdit(); return (await dates())[1] === plus(15); }, 8000);
    await there(plus(11), plus(12));                       // someone brings the end in
    await setDay(0, plus(14));
    const n = rpcs.length;
    await save(); await waitFor(async () => !!(await err()), 8000);
    r = await row();
    check('2: together they would end before they start: "It ends on or after the day it starts."', (await err()) === "It ends on or after the day it starts.", await err());
    check("2: the sheet stays open with both days as they'd be", JSON.stringify(await dates()) === JSON.stringify([plus(14), plus(12)]), JSON.stringify(await dates()));
    check("2: nothing was sent or saved", rpcs.length === n && r.starts_on === plus(11) && r.ends_on === plus(12), JSON.stringify(r));

    await setDay(1, plus(16)); await save(); await closed();
    r = await row();
    check("3: the end put right in the same sheet: saved", r.starts_on === plus(14) && r.ends_on === plus(16), JSON.stringify(r));

    await openEdit();
    const m = rpcs.length;
    await p.evaluate((from, to) => {
      const i = [...document.querySelectorAll("input")].find((x) => x.value === from && x.offsetParent);
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(i, to); i.dispatchEvent(new Event("input", { bubbles: true }));
    }, name, `${name} b`);
    await sleep(300); await save(); await closed();
    r = await row();
    check("4: a rename alone sends no days", r.name === `${name} b` && rpcs.length === m && r.starts_on === plus(14), JSON.stringify(r));
  } finally {
    if (id) {
      await rpc("delete_household", { p_household_id: id }).catch((e) => log(`delete: ${e.message}`));
      const left = await rest("GET", `households?select=id&id=eq.${id}&deleted_at=is.null`).catch(() => ["?"]);
      check("tidy: the event is deleted", left.length === 0, JSON.stringify(left));
    }
    await p.evaluate((x) => localStorage.setItem(`activeHouseholdId:${window.Clerk.user.id}`, x), h.id).catch(() => {});
    await p.goto("about:blank").catch(() => {}); b.disconnect();
  }
  log(`${pass}/${total} ${pass === total ? "ALL PASS" : "FAIL"}`);
  process.exit(pass === total ? 0 : 1);
})().catch((e) => { log(`FAIL  event-dates: ${e.message.split("\n")[0]}`); log(`${pass}/${total + 1} FAIL`); process.exit(1); });
