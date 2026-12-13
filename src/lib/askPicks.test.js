import { landAskPicksArgs, askCompletedAttributes, joinPickLabels, swipeRemoveBy, swipeRemovedToast, provenanceClayLine, pickInitials, pickLabelPool } from "./askPicks";

describe("landAskPicksArgs (A22: ids only, never the label)", () => {
  test("carries exactly the household, the ask and the ids", () => {
    const args = landAskPicksArgs("hh-1", "ask-1", ["c1", "c2", "c3"]);
    expect(Object.keys(args).sort()).toEqual(["p_ask_id", "p_catalog_item_ids", "p_household_id"]);
    expect(args).toEqual({ p_household_id: "hh-1", p_ask_id: "ask-1", p_catalog_item_ids: ["c1", "c2", "c3"] });
  });

  test("copies the ids, so the held wagon can't be mutated through the request", () => {
    const ids = ["c1"];
    const args = landAskPicksArgs("hh-1", "ask-1", ids);
    args.p_catalog_item_ids.push("x");
    expect(ids).toEqual(["c1"]);
  });

  test("no label travels, whatever the caller has in hand", () => {
    const serialized = JSON.stringify(landAskPicksArgs("hh-1", "ask-1", ["c1"]));
    expect(serialized).not.toMatch(/label|Easton|picked/i);
  });

  test("089: the run id on a send, and the tap time on a replay; neither when not given", () => {
    expect(landAskPicksArgs("hh-1", "ask-1", ["c1"], "run-1")).toEqual({
      p_household_id: "hh-1", p_ask_id: "ask-1", p_catalog_item_ids: ["c1"], p_run_id: "run-1",
    });
    expect(landAskPicksArgs("hh-1", "ask-1", ["c1"], "run-1", "2026-11-24T20:10:00.000Z")).toEqual({
      p_household_id: "hh-1", p_ask_id: "ask-1", p_catalog_item_ids: ["c1"], p_run_id: "run-1", p_tapped_at: "2026-11-24T20:10:00.000Z",
    });
    expect(Object.keys(landAskPicksArgs("hh-1", "ask-1", ["c1"], null, null)).sort()).toEqual(["p_ask_id", "p_catalog_item_ids", "p_household_id"]);
  });
});

describe("askCompletedAttributes (A24 / R5: the count only, named as a Custom Event)", () => {
  test("the workflow name, pick_count and ask.style, nothing else", () => {
    expect(askCompletedAttributes(3, "simple")).toEqual({ "workflow.name": "ask_completed", pick_count: 3, "ask.style": "explorer" });
    expect(askCompletedAttributes(3, "standard")).toEqual({ "workflow.name": "ask_completed", pick_count: 3, "ask.style": "shopper" });
    expect(Object.keys(askCompletedAttributes(1))).toEqual(["workflow.name", "pick_count", "ask.style"]);
  });

  test("anything that isn't a positive integer reads 0, never a passed-through value", () => {
    expect(askCompletedAttributes(null)).toEqual({ "workflow.name": "ask_completed", pick_count: 0, "ask.style": "shopper" });
    expect(askCompletedAttributes("Easton")).toEqual({ "workflow.name": "ask_completed", pick_count: 0, "ask.style": "shopper" });
    expect(askCompletedAttributes(2.5)).toEqual({ "workflow.name": "ask_completed", pick_count: 0, "ask.style": "shopper" });
    expect(askCompletedAttributes(-1)).toEqual({ "workflow.name": "ask_completed", pick_count: 0, "ask.style": "shopper" });
  });
});

describe("joinPickLabels", () => {
  test("one, two, three names", () => {
    expect(joinPickLabels(["Easton"])).toBe("Easton");
    expect(joinPickLabels(["Easton", "Everett"])).toBe("Easton & Everett");
    expect(joinPickLabels(["Easton", "Everett", "Nina"])).toBe("Easton, Everett & Nina");
  });

  test("null, empty and blank read as no picker", () => {
    expect(joinPickLabels(null)).toBe("");
    expect(joinPickLabels([])).toBe("");
    expect(joinPickLabels(["", "  "])).toBe("");
  });
});

describe("swipeRemoveBy — who the swipe's toast names (SPEC_swipe_remove_undo D3; was swipeRemoveConfirm, R3)", () => {
  const me = "user_me";
  const mine = { clerkId: me, fullName: "Dan Holmes" };
  const paige = { clerkId: "user_paige", fullName: "Paige" };

  test("a picked row with no contributors names the picker", () => {
    expect(swipeRemoveBy({ pickedByLabels: ["Easton"], contributors: [] }, me))
      .toEqual({ verb: "picked", byName: "Easton" });
  });

  test("a picked row names the picker even for the member who ran the ask — no account is the picker", () => {
    expect(swipeRemoveBy({ pickedByLabels: ["Easton"], contributors: [mine] }, me))
      .toEqual({ verb: "picked", byName: "Easton" });
  });

  test("two pickers are both named", () => {
    expect(swipeRemoveBy({ pickedByLabels: ["Easton", "Everett"] }, me))
      .toEqual({ verb: "picked", byName: "Easton & Everett" });
  });

  test("my own item names no one", () => {
    expect(swipeRemoveBy({ pickedByLabels: null, contributors: [mine] }, me)).toBeNull();
    expect(swipeRemoveBy({ contributors: [] }, me)).toBeNull();
    expect(swipeRemoveBy({}, me)).toBeNull();
  });

  test("someone else's item names them", () => {
    expect(swipeRemoveBy({ contributors: [mine, paige] }, me)).toEqual({ verb: "added", byName: "Paige" });
    expect(swipeRemoveBy({ addedBy: "Paige H", contributors: [paige] }, me)).toEqual({ verb: "added", byName: "Paige H" });
    expect(swipeRemoveBy({ contributors: [{ clerkId: "user_x" }] }, me)).toEqual({ verb: "added", byName: "someone else" });
  });
});

describe("swipeRemovedToast — the swipe's toast copy (D3)", () => {
  test("your own item: \"{Item} off the list\"", () => {
    expect(swipeRemovedToast("Milk", null)).toBe("Milk off the list");
  });
  test("someone else's: their first name; an Ask pick: the picker's label as given", () => {
    expect(swipeRemovedToast("Milk", { verb: "added", byName: "Helen Holmes" })).toBe("Milk off the list · added by Helen");
    expect(swipeRemovedToast("Milk", { verb: "added", byName: "someone else" })).toBe("Milk off the list · added by someone else");
    expect(swipeRemovedToast("Gum", { verb: "picked", byName: "Easton & Everett" })).toBe("Gum off the list · picked by Easton & Everett");
  });
});

describe("the swipe in App.js: no confirmation, the details sheet's remove, a toast with Undo (SPEC_swipe_remove_undo)", () => {
  const APP = require("fs").readFileSync(require("path").join(__dirname, "..", "App.js"), "utf8");
  const body = APP.slice(APP.indexOf("const handleSwipeRemove = async (item) => {"), APP.indexOf("// ── Meals (add-path, migration 025)"));
  test("the dialog is gone (D2)", () => {
    expect(APP).not.toContain("removeConfirmItem");
    expect(APP).not.toContain("Remove from list?");
  });
  test("event and merged rows still open their details (D8)", () => {
    expect(body).toContain("if (item.eventHouseholdId || item.merged) { openRowDetails(item, true); return; }");
  });
  test("one row through removeListRows (guarded), then one 6 s toast whose Undo is undoListRemoval (D1, D3)", () => {
    expect(body).toMatch(/swipeRemoveRows\(\[\{ listItemId: item\.listItemId, householdId: null, catalogItemId: item\.catalogItemId,/);
    expect(body).toContain('showToast(swipeRemovedToast(item.name, by), { label: "Undo", onClick: () => { undoListRemoval(recs); } }, { ms: 6000, name: !!by });');
    expect(body).not.toContain("removeFromList");
  });
  test("a toast that names someone wears .op-name (RUM masking)", () => {
    expect(APP).toContain('<span className={toastMessage.name ? "op-name" : undefined}>');
  });
});

describe("undoListRemoval: an Undo is not a revive — undo_list_removal, not a direct un-delete (A1, 098)", () => {
  const HOOK = require("fs").readFileSync(require("path").join(__dirname, "..", "hooks", "useProvisions.js"), "utf8");
  const body = HOOK.slice(HOOK.indexOf("const undoListRemoval = useCallback("), HOOK.indexOf("async function sendQueuedRemovals()"));
  test("a sent removal comes back through the RPC, on the row's own household, at its quantity", () => {
    expect(body).toContain('db.rpc("undo_list_removal", {');
    expect(body).toContain("p_list_item_id: r.id, p_household_id: r.hhId, p_quantity: r.qty,");
    expect(body).not.toMatch(/\.update\(\{ deleted_at: null/);
  });
  test("false: the existing failure line, the hold let go and the list read again", () => {
    expect(body).toContain("if (upErr || back !== true) {");
    expect(body).toContain("if (!upErr) { reload = true; if (r.home) releaseRemoval(r.cid, r.hold); else eventRemovedRef.current.delete(r.id); }");
    expect(body).toContain("if ((revived || reload) && db) loadListItems(db, hh.id);");
    expect(body).toContain('setError("Could not put it back. Check your connection.")');
  });
  test("a queued removal is still just taken out of the queue (nothing reached the server)", () => {
    expect(body).toContain('if (r.state === "queued" && q.entries[r.id]) {');
  });
});

describe("provenanceClayLine — one line, Added by then Picked by (C4)", () => {
  test("either facet alone, both joined by ' · ', or nothing", () => {
    expect(provenanceClayLine(["you"], null)).toBe("Added by you");
    expect(provenanceClayLine([], ["Easton"])).toBe("Picked by Easton");
    expect(provenanceClayLine(["you"], ["Easton"])).toBe("Added by you · Picked by Easton");
    expect(provenanceClayLine(["you", "Paige"], ["Easton", "Everett"])).toBe("Added by you & Paige · Picked by Easton & Everett");
    expect(provenanceClayLine([], [])).toBeNull();
    expect(provenanceClayLine(null, null)).toBeNull();
  });
  test("repeated or blank names collapse", () => {
    expect(provenanceClayLine(["you", "you"], ["Easton", " ", "Easton"])).toBe("Added by you · Picked by Easton");
  });
});

describe("pickInitials — the tray's picker initials (A19; two-E ruling C4.1, household-wide C4.3)", () => {
  test("one letter per distinct picker, in order, when no one shares a letter", () => {
    expect(pickInitials(["Easton"])).toEqual(["E"]);
    expect(pickInitials(["nina", "Easton", "nina"])).toEqual(["N", "E"]);
    expect(pickInitials(null)).toEqual([]);
    expect(pickInitials([" ", ""])).toEqual([]);
  });
  test("pickers on the same row who share a first letter show two letters", () => {
    expect(pickInitials(["Easton", "Everett"])).toEqual(["Ea", "Ev"]);
    expect(pickInitials(["easton", "Nina", "everett"])).toEqual(["Ea", "N", "Ev"]);   // Nina keeps one
  });
  test("a non-colliding pair stays single letters", () => {
    expect(pickInitials(["Easton", "Nina"])).toEqual(["E", "N"]);
  });
  test("a two-letter collision shows both as-is, no further rule", () => {
    expect(pickInitials(["Eva", "Evan"])).toEqual(["Ev", "Ev"]);
    expect(pickInitials(["E", "Easton"])).toEqual(["E", "Ea"]);                      // a one-letter label has no second letter
  });
  // C4.3: the check runs over the household's names, not the row's.
  test("Easton alone on a row while Everett exists in the household → Ea", () => {
    const pool = pickLabelPool(["Easton", "Everett", "Gus"], []);
    expect(pickInitials(["Easton"], pool)).toEqual(["Ea"]);
    expect(pickInitials(["Everett"], pool)).toEqual(["Ev"]);
  });
  test("a unique G stays G", () => {
    expect(pickInitials(["Gus"], pickLabelPool(["Easton", "Everett", "Gus"], []))).toEqual(["G"]);
  });
  test("a label only on rows (its ask deleted) still participates", () => {
    const rows = [{ pickedByLabels: ["Elsie"] }, { pickedByLabels: null }, {}];
    const pool = pickLabelPool(["Easton"], rows);
    expect(pool).toEqual(["Easton", "Elsie"]);
    expect(pickInitials(["Easton"], pool)).toEqual(["Ea"]);
  });
  test("the same name in another case or with spaces is one picker, not a collision", () => {
    const pool = pickLabelPool(["Easton"], [{ pickedByLabels: ["easton ", " Easton"] }]);
    expect(pickInitials(["Easton"], pool)).toEqual(["E"]);
  });
});
