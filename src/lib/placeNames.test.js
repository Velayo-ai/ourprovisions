import { createPlaceNames, openPlaceRenamed } from "./placeNames";

const rows = (name) => [{ id: "a", name, role: "member" }, { id: "b", name: "Cabin", role: "owner" }];

describe("openPlaceRenamed: the header follows the households read", () => {
  test("another member's rename: the open place takes the new name and keeps everything else", () => {
    const open = { id: "a", name: "Home", budget_goal: 120, photoUrl: "x" };
    expect(openPlaceRenamed(open, rows("The Nest"))).toEqual({ id: "a", name: "The Nest", budget_goal: 120, photoUrl: "x" });
  });
  test("nothing to change: same name, not in the list, no name, no place open", () => {
    expect(openPlaceRenamed({ id: "a", name: "Home" }, rows("Home"))).toBeNull();
    expect(openPlaceRenamed({ id: "gone", name: "Home" }, rows("The Nest"))).toBeNull();
    expect(openPlaceRenamed({ id: "a", name: "Home" }, [{ id: "a", name: null }])).toBeNull();
    expect(openPlaceRenamed(null, rows("Home"))).toBeNull();
    expect(openPlaceRenamed({ id: "a", name: "Home" }, undefined)).toBeNull();
  });
});

describe("placeNames: newest wins", () => {
  test("a presence check sent before this phone's rename and answered after it can't bring the old name back", () => {
    const names = createPlaceNames();
    const check = names.startRead();            // the 30 s check goes out
    names.renamedHere("a", "The Nest");         // the rename lands while it's on its way
    const households = names.settle(check, rows("Home"));   // and it answers with the old name
    expect(households).toEqual(rows("The Nest"));           // Places keeps the new name
    expect(openPlaceRenamed({ id: "a", name: "The Nest" }, households)).toBeNull();   // so does the header
  });
  test("a check sent after the rename is believed, also when someone renamed it again", () => {
    const names = createPlaceNames();
    names.renamedHere("a", "The Nest");
    expect(names.settle(names.startRead(), rows("The Nest"))[0].name).toBe("The Nest");
    expect(names.settle(names.startRead(), rows("Lake House"))[0].name).toBe("Lake House");
  });
  test("two reads answering out of order: the one sent later stands", () => {
    const names = createPlaceNames();
    const first = names.startRead(), second = names.startRead();
    expect(names.settle(second, rows("The Nest"))[0].name).toBe("The Nest");
    expect(names.settle(first, rows("Home"))[0].name).toBe("The Nest");
  });
  test("only the name is held back: a late read still says who is a member, and other places keep their own answer", () => {
    const names = createPlaceNames();
    const check = names.startRead();
    names.renamedHere("a", "The Nest");
    expect(names.settle(check, [{ id: "b", name: "Cabin 2" }])).toEqual([{ id: "b", name: "Cabin 2" }]);
    expect(names.settle(check, null)).toEqual([]);
  });
});
