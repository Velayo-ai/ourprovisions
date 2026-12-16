// A place lost while the app is open (Dan 2026-12-16): the Edit sheet bound to the id it opened for, Save and Delete
// guarded, the notice naming what happened.
jest.mock("@splunk/otel-web", () => ({ __esModule: true, default: { init: () => {}, setGlobalAttributes: () => {} } }));
jest.mock("@splunk/otel-web-session-recorder", () => ({ __esModule: true, default: { init: () => {} } }));
const fs = require("fs");
const path = require("path");
const { editTargetLost, editTargetIsOpen, lossNotice } = require("./placeLoss");

const SRC = path.join(__dirname, "..");
const APP = fs.readFileSync(path.join(SRC, "App.js"), "utf8");
const PROV = fs.readFileSync(path.join(SRC, "hooks", "useProvisions.js"), "utf8");

describe("the Edit sheet is bound to the id it opened for", () => {
  const mine = [{ id: "home" }, { id: "sac" }, { id: "ev" }];
  test("still mine, loaded and the lens: not lost", () => {
    expect(editTargetLost("ev", { myHouseholds: mine, loadedId: "ev", activeId: "ev" })).toBe(false);
  });
  test("gone from my places (deleted, or access lost): lost", () => {
    expect(editTargetLost("ev", { myHouseholds: mine.filter((h) => h.id !== "ev"), loadedId: "ev", activeId: "ev" })).toBe(true);
  });
  test("the app fell back to another place (the lens or the loaded place moved): lost — never re-targeted", () => {
    expect(editTargetLost("ev", { myHouseholds: mine, loadedId: "sac", activeId: "sac" })).toBe(true);
    expect(editTargetLost("ev", { myHouseholds: mine, loadedId: "ev", activeId: "sac" })).toBe(true);
    expect(editTargetLost("ev", { myHouseholds: mine, loadedId: "sac", activeId: "ev" })).toBe(true);
  });
  test("no target: lost; an empty places list alone says nothing", () => {
    expect(editTargetLost(null, { myHouseholds: mine, loadedId: "ev", activeId: "ev" })).toBe(true);
    expect(editTargetLost("ev", { myHouseholds: [], loadedId: "ev", activeId: "ev" })).toBe(false);
  });
  test("Save and Delete: only when the target, the loaded place and the lens are one id", () => {
    expect(editTargetIsOpen("ev", "ev", "ev")).toBe(true);
    expect(editTargetIsOpen("ev", "sac", "sac")).toBe(false);
    expect(editTargetIsOpen("ev", "ev", "sac")).toBe(false);
    expect(editTargetIsOpen(null, null, null)).toBe(false);
  });
  test("wired: the target set on open and cleared on close; the sheet renders only while not lost; lost → close", () => {
    expect(APP).toContain("setEdTargetId(household?.id || null);\n    setShowEditHousehold(true);");
    expect(APP).toContain("setShowEditHousehold(false);\n    setEdTargetId(null);");
    expect(APP).toContain("const edTargetLost = showEditHousehold && editTargetLost(edTargetId, { myHouseholds, loadedId: household?.id, activeId: activeHouseholdId });");
    expect(APP).toContain("if (edTargetLost) closeEditHousehold();");
    expect(APP).toContain("{showEditHousehold && !edTargetLost && (");
  });
  test("Save writes only to the target: the guard first, the dates, the photo and the banner all carry it", () => {
    const save = APP.slice(APP.indexOf("const saveEditHousehold = async () => {"), APP.indexOf("const shoppingList = useMemo("));
    expect(save).toContain("if (!editTargetIsOpen(target, household?.id, activeHouseholdId)) { closeEditHousehold(); return; }");
    expect(save).toContain('supabase.rpc("update_event_dates", { p_household_id: target,');
    expect(save).toContain("await uploadHouseholdPhoto(edFile, target);");
    expect(save).toContain("await updateHouseholdBanner(patch, target);");
    expect(save).not.toContain("p_household_id: household.id");
    expect(PROV).toContain("if (expectId && hh.id !== expectId) { console.error(\"[photo upload] refused");
    expect(PROV).toContain("if (expectId && hh.id !== expectId) { console.error(\"[banner] refused");
  });
  test("Delete deletes only the target, never the lens alone", () => {
    const del = APP.slice(APP.indexOf("const handleDeleteHousehold = async () => {"), APP.indexOf("// ── Edit household sheet (OurBanner) ──"));
    expect(del).toContain("const deletedId = edTargetId;");
    expect(del).toContain("if (!editTargetIsOpen(deletedId, household?.id, activeHouseholdId)) { closeEditHousehold(); return; }");
    expect(del).not.toContain("const deletedId = activeHouseholdId;");
  });
});

describe("the notice for a place lost", () => {
  test("a deleted event names it and who deleted it", () => {
    const n = lossNotice({ name: "Test2", kind: "event", deleted: true, deleterFirst: "Cody" });
    expect(n.lead + n.tail).toBe("Test2 was deleted by Cody.");
  });
  test("a deleted event, the deleter unknown", () => {
    const n = lossNotice({ name: "Test2", kind: "event", deleted: true, deleterFirst: null });
    expect(n.lead + n.tail).toBe("Test2 was deleted.");
  });
  test("removed from a place (or an event not deleted) keeps No longer a member of <place>", () => {
    const a = lossNotice({ name: "Madbury_Dev", kind: "home", deleted: false });
    expect(a.lead + a.name + a.tail).toBe("No longer a member of Madbury_Dev.");
    const b = lossNotice({ name: "Test2", kind: "event", deleted: false });
    expect(b.lead + b.name + b.tail).toBe("No longer a member of Test2.");
    const c = lossNotice({});
    expect(c.lead + c.name + c.tail).toBe("No longer a member of that place.");
  });
});

describe("the households context names the place actually lost (why the notice said Madbury_Dev)", () => {
  const CTX = fs.readFileSync(path.join(SRC, "contexts", "ActiveHouseholdContext.js"), "utf8");
  const check = CTX.slice(CTX.indexOf("const checkPresence = async"), CTX.indexOf("const intervalId = setInterval("));
  test("the place and its entry are captured before any await; a check whose lens moved meanwhile stands down", () => {
    const capture = check.indexOf("const watchedId = activeHouseholdIdRef.current;");
    const entry = check.indexOf("const lostEntry = myHouseholdsRef.current.find((h) => h.id === watchedId) || null;");
    const read = check.indexOf('await db.rpc("get_my_households")');
    expect(capture).toBeGreaterThan(0);
    expect(entry).toBeGreaterThan(capture);
    expect(read).toBeGreaterThan(entry);
    expect(check).toContain("if (activeHouseholdIdRef.current !== watchedId) return;");
    expect(check).toContain("const lostId = watchedId;");
  });
  test("it resolves the captured id, never the lens read after the awaits, and asks get_place_loss why", () => {
    expect(check).not.toContain("await resolveAfterHouseholdLoss(activeHouseholdIdRef.current");
    expect(check).toContain('await db.rpc("get_place_loss", { p_household_id: lostId });');
    expect(check).toContain("await resolveAfterHouseholdLoss(lostId, true, {");
    expect(check).toContain("deleterFirst: why?.deleted && !why.creator_is_me ? why.creator_first || null : null,");
  });
  test("the sticky name is keyed by id: it labels a loss only when it is that place", () => {
    expect(CTX).toContain("activeHouseholdNameRef.current = { id: activeHouseholdResolved.id, name: activeHouseholdResolved.name, kind: activeHouseholdResolved.kind };");
    expect(CTX).toContain("name: lost ?? (sticky && sticky.id === lostId ? sticky.name : null)");
    expect(CTX).not.toContain("const lostLabel = lostName ?? activeHouseholdNameRef.current;");
  });
  test("if the lens already rests on a place I keep, the loss notices without switching again", () => {
    expect(CTX).toContain("if (!lensElsewhere) switchHousehold(remaining[0].id);");
  });
  test("the app-level notice renders lossNotice: a deleted event names the deleter (masked), else No longer a member of", () => {
    expect(APP).toContain("notice: lossNotice(typeof lost === 'object' && lost !== null ? lost : { name: lost }),");
    expect(APP).toContain('? <> was deleted by <span className="op-name">{systemMessage.notice.who}</span>.</>');
    expect(APP).toContain("{systemMessage.notice?.name ?? 'that place'}");
  });
});

describe("099 get_place_loss", () => {
  const SQL = fs.readFileSync(path.join(SRC, "..", "migrations", "099_place_loss.sql"), "utf8");
  test("SECURITY DEFINER, search_path pinned, read-only; revoked from everyone, EXECUTE to authenticated only", () => {
    expect(SQL).toContain("create or replace function public.get_place_loss(p_household_id uuid)");
    expect(SQL).toMatch(/stable security definer\n set search_path to 'public'/);
    expect(SQL).toContain("revoke all on function public.get_place_loss(uuid) from public, anon, authenticated, service_role;");
    expect(SQL).toContain("grant execute on function public.get_place_loss(uuid) to authenticated;");
    expect(SQL).not.toMatch(/\b(insert into|update|delete from)\s+(public\.)?households\b/);
  });
});
