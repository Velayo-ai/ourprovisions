// Run: CI=true npx react-scripts test --watchAll=false src/lib/othersChanges
// Changes by others, in place (one add, 2026-11-28; removals by person, 090, 2026-11-29): the diff, who removed
// what (the ghost, the arrival line), the snapshot.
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

describe("removals by person (090 deleted_by)", () => {
  const nameOf = (u) => ({ paige: "Paige", sam: "Sam" }[u] || "");
  const rm = (id, name, deletedBy) => ({ catalogItemId: id, name, category: "Produce", deletedBy, deletedAt: "2026-11-29T23:00:00Z" });
  test("only someone else's, of rows this phone showed, still off, not this phone's own; one per item", () => {
    const rs = [rm("m", "Milk", "paige"), rm("e", "Eggs", "me"), rm("f", "Flour", null), rm("x", "Rice", "paige"), rm("b", "Bread", "sam"), rm("a", "Apples", "paige"), rm("m", "Milk", "sam")];
    const out = oc.othersRemovals(rs, { me: "me", seen: new Set(["m", "e", "f", "b", "a"]), live: new Set(["b"]), mine: new Set(["a"]) });
    // Eggs: mine (another device) · Flour: no name (before 090) · Rice: never shown here · Bread: back on the list ·
    // Apples: this phone took it off · the second Milk: one per item
    expect(out.map((r) => `${r.name}:${r.deletedBy}`)).toEqual(["Milk:paige"]);
  });
  test("the line: one item names it, several count them (· see), per person; unknown → Someone; nothing → null", () => {
    expect(oc.removedLine([rm("m", "Milk", "paige")], nameOf)).toEqual({ line: "Paige removed Milk", see: false, details: ["Paige: Milk"] });
    expect(oc.removedLine([rm("m", "Milk", "paige"), rm("e", "Eggs", "paige"), rm("f", "Flour", "paige")], nameOf))
      .toEqual({ line: "Paige removed 3", see: true, details: ["Paige: Milk, Eggs, Flour"] });
    expect(oc.removedLine([rm("m", "Milk", "sam"), rm("e", "Eggs", "paige"), rm("f", "Flour", "paige")], nameOf).line).toBe("Sam removed Milk · Paige removed 2");
    expect(oc.removedLine([rm("m", "Milk", "ghost")], nameOf).line).toBe("Someone removed Milk");
    expect(oc.removedLine([], nameOf)).toBeNull();
  });
  test("the live ghost: someone else's removal names them; mine (any device), unnamed or unknown → no ghost", () => {
    const rs = [rm("m", "Milk", "paige"), rm("e", "Eggs", "me"), rm("f", "Flour", null)];
    expect(oc.ghostRemover(rs, "m", "me")).toBe("paige");
    expect(oc.ghostRemover(rs, "e", "me")).toBeNull();
    expect(oc.ghostRemover(rs, "f", "me")).toBeNull();
    expect(oc.ghostRemover(rs, "z", "me")).toBeNull();
    expect(oc.ghostRemover(null, "m", "me")).toBeNull();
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

describe("the removals read (090 get_list_removals)", () => {
  const HOOK = fs.readFileSync(path.join(__dirname, "..", "hooks", "useProvisions.js"), "utf8");
  test("one add only (a flag-off build never calls it); quiet on failure; mapped to camelCase", () => {
    const i = HOOK.indexOf("const fetchListRemovals = useCallback(async (sinceMs) => {");
    expect(i).toBeGreaterThan(-1);
    const body = HOOK.slice(i, HOOK.indexOf("}, []);", i));
    expect(body).toContain("if (!ONE_ADD_ENABLED) return null;");
    expect(body).toContain('db.rpc("get_list_removals", {');
    expect(body).toContain("if (err) { console.warn(\"[list] removals read failed (non-fatal):\", err.code); return null; }");
    expect(body).toContain("deletedBy: r.deleted_by || null");
  });
});

describe("the app (flag on): in place, never a toast per change", () => {
  const APP = fs.readFileSync(path.join(__dirname, "..", "App.js"), "utf8");
  test("arrivals glow with \"Added by {name}\" + \"New\"; someone else's removal leaves a ghost naming them; the arrival line", () => {
    expect(APP).toContain("glowArrivals(added.map((r) => r.catalogItemId));");
    expect(APP).toContain('{arrivalBy(item) && <span className="op-by op-name">{arrivalBy(item)}</span>}<span className="op-new">New</span>');
    // E25 revised (prompt 81d72ec): the row's own lines, or a merged row's home part's (src); the same New rule.
    expect(APP).toContain('provenanceLines(src, othersFx.arrivals[src.catalogItemId] && (src.contributors || []).length ? <span className="op-new">New</span> : null)');
    // 090: the ghost names the remover (deleted_by), and only someone else's removal gets one
    expect(APP).toContain('<span className="op-ghost-by op-name">{firstNameOf(g.by) || "Someone"} removed this</span>');
    expect(APP).not.toContain('<span className="op-ghost-by">Removed</span>');
    expect(APP).toContain("const ghosts = removed.map((r) => ({ ...r, by: ghostRemover(rs, r.catalogItemId, me), at: Date.now() })).filter((g) => g.by);");
    // the arrival line: other people's removals since this phone last showed the List; dismissible; "see" for counts
    expect(APP).toContain("const rows = othersRemovals(rs, { me: _internalUserId?.current || null, seen,");
    expect(APP).toContain("{ONE_ADD_ENABLED && removedNoteText && (");
    expect(APP).toContain('<button type="button" className="op-since-x" aria-label="Dismiss" onClick={() => setRemovedNote(null)}>×</button>');
    expect(APP).not.toMatch(/Since you were here: /);
    expect(APP).toContain("const fresh = added.filter((r) => !(st.shown || new Set()).has(r.catalogItemId));");
    expect(APP).toContain("if (!householdReady || !hh || prev.hh !== hh || !prev.rows || view !== \"list\") return;");
  });
  test("this phone's own removals are recorded (−1, a swipe, un-plan, a deleted meal) so they never read as someone else's", () => {
    // Events slice 1: the hook's handlers arrive as *Unguarded and pass through endedGuard (flag off: the same
    // function) before the mine-recording wrappers, so −1 and a swipe are still recorded.
    expect(APP).toContain("adjustQty: adjustQtyUnguarded,");
    expect(APP).toContain("const adjustQtyRaw = useMemo(() => endedGuard(adjustQtyUnguarded, eventEndedRef, null), [adjustQtyUnguarded]);");
    // The swipe (SPEC_swipe_remove_undo, 2026-12-13): the details sheet's removeListRows through endedGuard, recorded as mine.
    expect(APP).toContain("const swipeRemoveRows = useMemo(() => endedGuard(removeListRows, eventEndedRef, []), [removeListRows]);");
    expect(APP).toContain("return adjustQtyRaw(name, delta, ...rest);");
    expect(APP).toContain("mineRef.current.set(item.catalogItemId, Date.now());   // this phone's own removal");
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

// 2026-12-01: others.js's arrival marks missing 3/3 — the revived row still named its FIRST adder (added_by).
describe("currentAdder — the newest contribution names who put the row on the list now", () => {
  test("THE MISS: added_by says me (I added Bananas once); A2's add revived it — the ledger says A2", () => {
    expect(oc.currentAdder([{ user_id: "a2", added_at: "2026-12-01T10:00:00Z" }], "me")).toBe("a2");
  });
  test("several contributions: the newest one", () => {
    expect(oc.currentAdder([
      { user_id: "a2", added_at: "2026-12-01T10:00:05Z" },
      { user_id: "me", added_at: "2026-11-30T09:00:00Z" },
    ], "me")).toBe("a2");
  });
  test("no ledger rows (an older row, or the read failed): added_by", () => {
    expect(oc.currentAdder([], "me")).toBe("me");
    expect(oc.currentAdder(null, null)).toBe(null);
  });
  test("so the diff sees another member's arrival", () => {
    const addedBy = oc.currentAdder([{ user_id: "a2", added_at: "2026-12-01T10:00:00Z" }], "me");
    expect(oc.listDiff([], [row("c1", "Bananas", addedBy)], { me: "me" }).added.map((r) => r.name)).toEqual(["Bananas"]);
  });
  test("the hook builds addedBy from the ledger, not added_by alone", () => {
    const hook = fs.readFileSync(path.join(__dirname, "../hooks/useProvisions.js"), "utf8");
    expect(hook).toMatch(/addedBy: currentAdder\(contributorRows\.filter\(\(c\) => c\.list_item_id === item\.id\), item\.added_by\)/);
  });
});

// Dan's phone 2026-12-26: Bananas on Christmas Eve, removed and added back by another member, read "Added by someone".
describe("eventAdder / addedByLine — who added an event's row, on the host's list", () => {
  const A = "user-a", B = "user-b";
  const names = { [A]: "Dan", [B]: "Paige" };
  const bananas = { id: "li1", added_by: A };   // A made the row on Dec 7; added_by never moves
  const ledger = (rows, ids = ["li1", "li2"]) => ({ ids: new Set(ids), rows });
  const line = (l, row, me) => { const u = oc.eventAdder(l, row); return oc.addedByLine(u, me, names[u]); };
  const back = ledger([{ list_item_id: "li1", user_id: B, added_at: "2026-12-26T14:48:45Z" }]);

  test("A adds, removes; B adds it back: A sees B's name, B sees you", () => {
    expect(line(back, bananas, A)).toBe("Added by Paige");
    expect(line(back, bananas, B)).toBe("Added by you");
  });
  test("the same with another of A's items on that event: still B, never A", () => {
    const l = ledger([...back.rows, { list_item_id: "li2", user_id: A, added_at: "2026-12-26T15:00:00Z" }]);
    expect(line(l, bananas, A)).toBe("Added by Paige");
    expect(line(l, bananas, B)).toBe("Added by you");
    expect(line(l, { id: "li2", added_by: A }, B)).toBe("Added by Dan");
  });
  test("two contributions: the newest, as the home's rows", () => {
    const l = ledger([...back.rows, { list_item_id: "li1", user_id: A, added_at: "2026-12-26T15:00:00Z" }]);
    expect(line(l, bananas, B)).toBe("Added by Dan");
  });
  test("not known: no line — before the read, a row it didn't cover, no contribution, no name", () => {
    expect(line(null, bananas, A)).toBeNull();
    expect(line(ledger([], ["li2"]), bananas, A)).toBeNull();
    expect(line(ledger([]), bananas, A)).toBeNull();
    expect(oc.addedByLine(B, A, null)).toBeNull();
    expect(oc.addedByLine(B, A, "  ")).toBeNull();
    expect(oc.addedByLine(null, null, "Paige")).toBeNull();
  });
  test("the first name only", () => { expect(oc.addedByLine(B, A, "Paige Holmes")).toBe("Added by Paige"); });
  test("what makes an empty home read again: a row in, out or a new quantity, not a quiet poll", () => {
    const p = (rows, hh = "h1") => oc.eventRowsPrint(hh, rows);
    const x = { id: "x", quantity: 1 }, y = { id: "y", quantity: 2 };
    expect(p([x, y])).toBe(p([y, x]));
    expect(p([x])).not.toBe(p([x, y]));
    expect(p([x])).not.toBe(p([{ ...x, quantity: 2 }]));
    expect(p([x])).not.toBe(p([x], "h2"));
  });
  test("wiring: one contributions request, the events' rows in it; nothing in the app says someone as an adder", () => {
    const read = (...q) => fs.readFileSync(path.join(__dirname, "..", ...q), "utf8").replace(/\r\n/g, "\n");
    const hook = read("hooks", "useProvisions.js"), app = read("App.js");
    expect(hook).toContain('.in("list_item_id", [...listItemIds, ...eventIds]);');
    expect(hook).toContain("if (listItemIds.length > 0 || (eventIds.length > 0 && eventLedgerRef.current?.print !== eventPrint)) {");
    expect(hook).toContain("addedBy: eventAdder(eventLedgerRef.current, r),");
    expect(app).toContain("if (p.eventHouseholdId) return addedByLine(p.addedBy, me, (eventAdderNames[p.eventHouseholdId] || {})[p.addedBy]);");
    for (const src of [app, read("lib", "askPicks.js"), read("lib", "memberCatchUp.js")]) {
      expect(src).not.toMatch(/[Aa]dded by (\{[^}]*\|\| )?["']?someone|\|\| "someone( else)?"|= "someone who left"/);
    }
  });
});
