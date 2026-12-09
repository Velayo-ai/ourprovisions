import { mergeName, mergedRowId, mergeGroups, listsLine, mergedChecked } from "./mergedRows";

const home = (id, name, cid) => ({ list: "home", id, name, catalogItemId: cid });
const ev = (list, id, name, cid) => ({ list, id, name, catalogItemId: cid });

describe("E23 matching rule (exact only)", () => {
  test("the same catalog item merges", () => {
    const g = mergeGroups([home("h1", "Apples", "c1"), ev("e1", "x1", "Apples", "c1")]);
    expect(g).toHaveLength(1);
    expect(g[0].parts.map((p) => p.id)).toEqual(["h1", "x1"]);
    expect(g[0].id).toBe(mergedRowId(["x1", "h1"]));
  });

  test("an event's copy of a host custom item (another catalog row, the same name) merges", () => {
    const g = mergeGroups([home("h1", "Grandma's stuffing", "c-home"), ev("e1", "x1", "Grandma's stuffing", "c-event")]);
    expect(g).toHaveLength(1);
    expect(g[0].parts).toHaveLength(2);
  });

  test("case and spaces are ignored", () => {
    expect(mergeName("  Green   Beans ")).toBe("green beans");
    const g = mergeGroups([home("h1", "Green Beans", "a"), ev("e1", "x1", "  green   beans", "b")]);
    expect(g).toHaveLength(1);
  });

  test("Apple and Apples never merge", () => {
    expect(mergeGroups([home("h1", "Apples", "a"), ev("e1", "x1", "Apple", "b")])).toEqual([]);
  });

  test("three-way, with two events live: one row over all three lists", () => {
    const g = mergeGroups([home("h1", "Apples", "c1"), ev("e1", "x1", "Apples", "c1"), ev("e2", "y1", "apples", "c9")]);
    expect(g).toHaveLength(1);
    expect(g[0].parts.map((p) => p.list)).toEqual(["home", "e1", "e2"]);
  });

  test("two events alone (no home row) still merge", () => {
    expect(mergeGroups([ev("e1", "x1", "Ice", "c1"), ev("e2", "y1", "Ice", "c1")])).toHaveLength(1);
  });

  test("a row alone, or rows on one list only, never form a group", () => {
    expect(mergeGroups([home("h1", "Milk", "c1")])).toEqual([]);
    expect(mergeGroups([ev("e1", "x1", "Milk", "c1"), ev("e1", "x2", "milk", "c2")])).toEqual([]);
  });

  test("a second same-named row on one list stays its own row; one row per list in a group", () => {
    const g = mergeGroups([home("h1", "Milk", "c1"), home("h2", "milk", "c2"), ev("e1", "x1", "Milk", "c1")]);
    expect(g).toHaveLength(1);
    expect(g[0].parts.map((p) => p.id)).toEqual(["h1", "x1"]);
  });

  test("a chain links by catalog item and by name together", () => {
    // home Apples (c1) ~ event "apples" (c2) by name; event 2 has c2 under another name: linked through the catalog
    const g = mergeGroups([home("h1", "Apples", "c1"), ev("e1", "x1", "apples", "c2"), ev("e2", "y1", "Apples (bag)", "c2")]);
    expect(g).toHaveLength(1);
    expect(g[0].parts).toHaveLength(3);
  });

  test("unrelated rows are untouched; empty and missing input are safe", () => {
    expect(mergeGroups([home("h1", "Milk", "c1"), ev("e1", "x1", "Bread", "c2")])).toEqual([]);
    expect(mergeGroups([])).toEqual([]);
    expect(mergeGroups(undefined)).toEqual([]);
  });

  test("the merged id is stable whatever the order", () => {
    expect(mergedRowId(["b", "a"])).toBe(mergedRowId(["a", "b"]));
    expect(mergedRowId(["a", "b"]).startsWith("m:")).toBe(true);
  });
});

describe("E25 lists line and the never-half-checked rule", () => {
  test("home first, joined with +", () => {
    expect(listsLine(["Madbury", "Christmas Eve"])).toBe("Madbury + Christmas Eve");
    expect(listsLine(["Madbury", null, "Thanksgiving"])).toBe("Madbury + Thanksgiving");
  });
  test("checked only when every part is", () => {
    const parts = [{ id: "h1" }, { id: "x1" }];
    expect(mergedChecked(parts, (id) => id === "h1")).toBe(false);
    expect(mergedChecked(parts, () => true)).toBe(true);
    expect(mergedChecked([], () => true)).toBe(false);
  });
});
