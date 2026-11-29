// Run: CI=true npx react-scripts test --watchAll=false src/lib/othersChanges
// Changes by others, in place (one add, 2026-11-28): the diff, the "Since you were here" line, the snapshot.
jest.mock("@splunk/otel-web", () => ({ __esModule: true, default: { init: () => {}, setGlobalAttributes: () => {} } }));
jest.mock("@splunk/otel-web-session-recorder", () => ({ __esModule: true, default: { init: () => {} } }));
const fs = require("fs");
const path = require("path");
const oc = require("./othersChanges");
const row = (id, name, addedBy = "me", status = "pending", category = "Produce") => ({ catalogItemId: id, name, category, status, addedBy });

describe("listDiff — another member's adds; removals this phone didn't make", () => {
  test("a new row added by someone else is theirs; one added by me (any phone) isn't", () => {
    const d = oc.listDiff([row("a", "Apples")], [row("a", "Apples"), row("b", "Bananas", "paige"), row("c", "Carrots", "me")], { me: "me" });
    expect(d.added.map((r) => r.name)).toEqual(["Bananas"]);
    expect(d.removed).toEqual([]);
  });
  test("a row gone is a removal — unless this phone took it off, or it was in the cart (a wrap up)", () => {
    const prev = [row("a", "Apples"), row("b", "Bananas"), row("m", "Milk", "me", "bought")];
    expect(oc.listDiff(prev, [], { me: "me", mine: new Set(["a"]) }).removed.map((r) => r.name)).toEqual(["Bananas"]);
  });
});

describe("the since line", () => {
  const nameOf = (u) => ({ paige: "Paige", sam: "Sam" }[u] || "");
  test("\"Since you were here: Paige added 3 · removed Milk\"; nothing → null", () => {
    const added = [row("a", "Apples", "paige"), row("b", "Bananas", "paige"), row("c", "Carrots", "paige")];
    expect(oc.sinceLine({ added, removed: [row("m", "Milk")] }, nameOf)).toBe("Since you were here: Paige added 3 · removed Milk");
    expect(oc.sinceLine({ added: [], removed: [] }, nameOf)).toBeNull();
  });
  test("two people; two removed → \"A and B\"; three → \"A + 2\"; an unknown member → Someone", () => {
    expect(oc.sinceLine({ added: [row("a", "Apples", "paige"), row("b", "Bananas", "sam")], removed: [row("m", "Milk"), row("e", "Eggs")] }, nameOf))
      .toBe("Since you were here: Paige added 1 · Sam added 1 · removed Milk and Eggs");
    expect(oc.sinceLine({ removed: [row("m", "Milk"), row("e", "Eggs"), row("f", "Flour")] }, nameOf)).toBe("Since you were here: removed Milk + 2");
    expect(oc.sinceLine({ added: [row("x", "Rice", "ghost")] }, nameOf)).toBe("Since you were here: Someone added 1");
  });
  test("the details: who added what, then what was removed", () => {
    expect(oc.sinceDetails({ added: [row("a", "Apples", "paige"), row("b", "Bananas", "paige")], removed: [row("m", "Milk")] }, nameOf))
      .toEqual(["Paige added Apples, Bananas", "Removed Milk"]);
  });
  test("the snapshot store, per household; blocked storage reads nothing", () => {
    const m = new Map(); const st = { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) };
    oc.sinceWrite(st, "h1", { at: 5, rows: oc.slimRows([{ catalogItemId: "a", name: "Apples", category: "Produce", status: "pending", addedBy: "me", quantity: 2 }]) });
    expect(oc.sinceRead(st, "h1")).toEqual({ at: 5, rows: [row("a", "Apples")] });
    expect(oc.sinceRead(st, "h2")).toBeNull();
    expect(oc.sinceRead({ getItem: () => { throw new Error("x"); } }, "h1")).toBeNull();
  });
  test("the timings: Added by for 4 s, a ghost for 3 s", () => {
    expect([oc.ARRIVAL_LABEL_MS, oc.GHOST_MS]).toEqual([4000, 3000]);
  });
});

describe("the app (flag on): in place, never a toast per change", () => {
  const APP = fs.readFileSync(path.join(__dirname, "..", "App.js"), "utf8");
  test("arrivals glow with \"Added by {name}\" + \"New\"; removals leave a live struck-through ghost reading \"Removed\"; no summary line", () => {
    expect(APP).toContain("if (added.length) glowArrivals(added.map((r) => r.catalogItemId));");
    expect(APP).toContain('<span className="op-by op-name">Added by {firstNameOf(othersFx.arrivals[item.catalogItemId]) || "someone"}</span><span className="op-new">New</span>');
    expect(APP).toContain('{provenanceLines(item, othersFx.arrivals[item.catalogItemId] && (item.contributors || []).length ? <span className="op-new">New</span> : null)}');
    expect(APP).toContain('<span className="op-ghost-by">Removed</span>');
    // 2026-11-29: the "Since you were here" line is gone; adds since the last view arrive in place, removals say nothing yet
    expect(APP).not.toContain("op-since");
    expect(APP).not.toMatch(/sinceLine\(|sinceDetails\(/);
    expect(APP).toContain("const fresh = added.filter((r) => !(st.shown || new Set()).has(r.catalogItemId));");
    expect(APP).toContain("if (!householdReady || !hh || prev.hh !== hh || !prev.rows || view !== \"list\") return;");
  });
  test("this phone's own removals are recorded (−1, a swipe, un-plan, a deleted meal) so they never read as someone else's", () => {
    expect(APP).toContain("adjustQty: adjustQtyRaw,");
    expect(APP).toContain("removeFromList: removeFromListRaw,");
    expect(APP).toContain("const skipMeal = useMemo(() => trackMine(skipMealRaw, _listRows, mineRef), [skipMealRaw, _listRows]);");
    expect(APP).toContain("const deleteMeal = useMemo(() => trackMine(deleteMealRaw, _listRows, mineRef), [deleteMealRaw, _listRows]);");
  });
  test("the In cart tray: someone else's check shows their first name", () => {
    const React = require("react");
    const { renderToStaticMarkup } = require("react-dom/server");
    const { InCartTray } = require("../App");
    const html = renderToStaticMarkup(React.createElement(InCartTray, { items: [{ name: "Milk", listItemId: "l1", qty: 1 }], count: 1, open: true, onToggle: () => {}, onUncheck: () => {},
      initialFor: () => "PT", nameFor: (id) => (id === "l1" ? "Paige" : null) }));
    expect(html).toContain('<span class="tray-by op-name">✓ Paige</span>');
    expect(html).not.toContain("tray-initial");
  });
});
