import { unknownContributors, catchUpDue, contributorName, memberCountDisagrees, CATCH_UP_GAP_MS, LEFT_LABEL } from "./memberCatchUp";

describe("memberCatchUp — the member list catches up (Dan's walk 2026-12-06)", () => {
  const members = [{ user_id: "dan", users: { full_name: "Dan Holmes" } }];
  test("a contributor nobody accounts for is unknown, once; members, named and unnamed ids are known", () => {
    const rows = [{ user_id: "dan" }, { user_id: "cisco" }, { user_id: "cisco" }, { user_id: "gone" }, { user_id: null }];
    expect(unknownContributors(rows, members)).toEqual(["cisco", "gone"]);
    expect(unknownContributors(rows, members, new Map([["cisco", "Cisco"]]), new Set(["gone"]))).toEqual([]);
    expect(unknownContributors([], members)).toEqual([]);
  });
  test("at most one catch-up per place per 10 s", () => {
    expect(CATCH_UP_GAP_MS).toBe(10000);
    expect(catchUpDue(0, 5000)).toBe(true);
    expect(catchUpDue(1000, 5000)).toBe(false);
    expect(catchUpDue(1000, 11000)).toBe(true);
  });
  test("the name: the member's, then a first name from the lookup, then someone who left; null while unknown", () => {
    expect(contributorName("dan", members[0])).toBe("Dan Holmes");
    expect(contributorName("cisco", null, new Map([["cisco", "Cisco"]]))).toBe("Cisco");
    expect(contributorName("gone", null, new Map(), new Set(["gone"]))).toBe(LEFT_LABEL);
    expect(LEFT_LABEL).toBe("someone who left");
    expect(contributorName("new", null)).toBeNull();
  });
  test("the presence read's member count against the members held here: once per new count, never against an absent one", () => {
    expect(memberCountDisagrees(2, 1, null)).toBe(true);    // a join
    expect(memberCountDisagrees(1, 2, null)).toBe(true);    // a join and a leave between two reads: the held list is stale
    expect(memberCountDisagrees(1, 1, null)).toBe(false);
    expect(memberCountDisagrees(2, 1, 2)).toBe(false);      // already chased this count: no refresh every 30 s
    expect(memberCountDisagrees(null, 1, null)).toBe(false); // before 097
  });
});
