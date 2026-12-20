import fs from "fs";
import path from "path";
import { askHandoverKey, readAskHandovers, recordAskHandover, orderAsks, freezeAskOrder, askRailLayout, ASK_PILL_CAP } from "./askRail";

// Browse's ask pills at 3+ asks (SPEC_ask_slice2 C4.2; Dan's rail ruling 2026-11-07).
const ask = (id, label) => ({ id, label });
const EASTON = ask("a1", "Easton");
const EVERETT = ask("a2", "Everett");
const NINA = ask("a3", "nina");
const BO = ask("a4", "Bo");
const labels = (list) => list.map((a) => a.label);

function memoryStorage(seed = {}) {
  const m = new Map(Object.entries(seed));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), m };
}

describe("ordering", () => {
  test("last hand-over first, most recent first; never-handed-over after, A–Z (case-insensitive)", () => {
    const order = orderAsks([EASTON, EVERETT, NINA, BO], { a2: 100, a3: 300 });
    expect(labels(order)).toEqual(["nina", "Everett", "Bo", "Easton"]);
  });
  test("no hand-overs at all → alphabetical", () => {
    expect(labels(orderAsks([NINA, EVERETT, EASTON, BO], {}))).toEqual(["Bo", "Easton", "Everett", "nina"]);
  });
  test("a recorded hand-over is read back per household + ask id", () => {
    const s = memoryStorage();
    recordAskHandover("hh-1", "a3", 500, s);
    recordAskHandover("hh-2", "a1", 900, s);                  // another household's time
    expect(readAskHandovers("hh-1", ["a1", "a3"], s)).toEqual({ a3: 500 });
    expect([...s.m.keys()]).toEqual([askHandoverKey("hh-1", "a3"), askHandoverKey("hh-2", "a1")]);
    expect([...s.m.keys()].join(" ")).not.toMatch(/nina|Easton/);   // ids only, never a label (K3)
  });
  test("a missing or junk time is 'never'", () => {
    const s = memoryStorage({ [askHandoverKey("hh", "a1")]: "soon", [askHandoverKey("hh", "a2")]: "0" });
    expect(readAskHandovers("hh", ["a1", "a2", "a3"], s)).toEqual({});
  });
});

describe("storage failure falls back to alphabetical", () => {
  const throwing = { getItem: () => { throw new Error("SecurityError"); }, setItem: () => { throw new Error("QuotaExceeded"); } };
  test("reads that throw → no times → A–Z", () => {
    const h = readAskHandovers("hh", ["a1", "a2", "a3", "a4"], throwing);
    expect(h).toEqual({});
    expect(labels(orderAsks([NINA, EVERETT, EASTON, BO], h))).toEqual(["Bo", "Easton", "Everett", "nina"]);
  });
  test("a write that throws is swallowed; no storage at all reads as never", () => {
    expect(() => recordAskHandover("hh", "a1", 1, throwing)).not.toThrow();
    expect(readAskHandovers("hh", ["a1"], null)).toEqual({});
    expect(() => recordAskHandover("hh", "a1", 1, null)).not.toThrow();
  });
});

describe("no re-sort while Browse is open", () => {
  test("a hand-over after the order is set does not move anything", () => {
    const first = freezeAskOrder([], [EASTON, EVERETT, NINA], {});
    expect(first).toEqual(["a1", "a2", "a3"]);                          // A–Z
    const again = freezeAskOrder(first, [EASTON, EVERETT, NINA], { a3: Date.now() });   // nina just handed over
    expect(again).toBe(first);                                          // same array: nothing changed
  });
  test("asks loaded after Browse opened, or made mid-session, follow the placed ones; deleted ones drop out", () => {
    expect(freezeAskOrder([], [], {})).toEqual([]);                     // Browse open before asks load
    const loaded = freezeAskOrder([], [NINA, EASTON], { a3: 10 });
    expect(loaded).toEqual(["a3", "a1"]);
    const withNew = freezeAskOrder(loaded, [NINA, EASTON, BO], { a3: 10 });
    expect(withNew).toEqual(["a3", "a1", "a4"]);                       // Bo would sort first; placed last
    expect(freezeAskOrder(withNew, [NINA, BO], { a3: 10 })).toEqual(["a3", "a4"]);
  });
});

describe("the cap", () => {
  test("at most two pills; the rest behind '+N more'; nothing else on the layout", () => {
    expect(ASK_PILL_CAP).toBe(2);
    const four = askRailLayout([NINA, EVERETT, BO, EASTON]);
    expect(labels(four.pills)).toEqual(["nina", "Everett"]);
    expect(labels(four.more)).toEqual(["Bo", "Easton"]);                // same order, in the sheet
    expect(askRailLayout([NINA, EVERETT, BO]).more).toHaveLength(1);
    const two = askRailLayout([NINA, EVERETT]);
    expect(two.pills).toHaveLength(2);
    expect(two.more).toEqual([]);
    // No "+ New shelf" on the rail (2026-11-13): the layout has no slot for one, with or without asks.
    expect(Object.keys(askRailLayout([]))).toEqual(["pills", "more"]);
    expect(Object.keys(askRailLayout([EASTON]))).toEqual(["pills", "more"]);
  });
});

// The rail in App.js draws from askRailLayout (source check: the rail is inline in a 13k-line file).
test("the rail renders the layout: Staples, two people pills, '+N more', the ghost, a divider, categories; no New shelf chip", () => {
  const app = fs.readFileSync(path.join(__dirname, "..", "App.js"), "utf8");
  expect(app).toMatch(/\{askRail\.pills\.map\(ask => \(/);
  expect(app).toMatch(/<span className="cat-em"><AskIcon \/><\/span>\+\{askRail\.more\.length\} more/);
  expect(app).not.toMatch(/newShelfAt/);
  expect(app).not.toMatch(/ASK_GLYPH/);                                       // no emoji on any Ask pill
  // Order (C4.2, restored 2026-11-14): Staples → Ask pills → +N more → (ghost, with no asks) → divider →
  // categories. The pills are people pills, never filters: no selectedAsks, no data-active, pressed
  // only for the running / edited Ask.
  const at = (re) => app.search(re);
  const staples = at(/\{categoryGlyph\("Staples"\)\}<\/span>Staples/);
  const pills = at(/askRail\.pills\.map/);
  const more = at(/\+\{askRail\.more\.length\} more/);
  const ghost = app.indexOf('className="cat-pill people-pill people-pill-ghost" onClick={() => openNewAsk("rail")}', more);
  const divider = app.indexOf('{(askRail.pills.length > 0 || canMakeShelf) && <span className="cat-rail-divider" aria-hidden="true" />}', ghost);
  const cats = app.indexOf("{categories.map(cat => {", divider);
  expect(staples).toBeGreaterThan(0);
  expect([staples < pills, pills < more, more < ghost, ghost < divider, divider < cats]).toEqual([true, true, true, true, true]);
  // The ghost: only with zero asks, only where an ask can be made; "Ask someone…" is fixed copy.
  const ghostBlock = app.slice(ghost - 120, divider);
  expect(ghostBlock).toContain("{askRail.pills.length === 0 && canMakeShelf && (");
  expect(ghostBlock).toContain("Ask someone…");
  expect(app).toContain(".people-pill-ghost { background: transparent; border-style: dashed; }");
  const railAsks = app.slice(pills, more);
  // eslint-disable-next-line no-template-curly-in-string -- the source text under test
  expect(railAsks).toContain('className={`cat-pill people-pill${activeAskId === ask.id ? " on" : ""}`}');
  expect(railAsks).toContain("onClick={() => handoverAsk(ask.id)}");
  expect(railAsks).not.toMatch(/selectedAsks|data-active|toggleAsk/);
  expect(app).toContain('className="cat-pill people-pill cat-pill-more"');
  expect(app).toContain("const activeAskId = runAskId || editAskId || null;");
  // The rail itself carries no "+ New ask": its one home is View & organize's Asks section, which
  // opens the full-screen New ask screen.
  const rail = app.slice(staples, cats);
  expect(rail).not.toMatch(/<\/span>New (shelf|ask)|>New (shelf|ask)</);   // rendered text; the comment may name the screen
  expect(app).not.toMatch(/>New shelf</);                                      // rendered text; comments may still tell the history
  expect(app.match(/<span className="cat-em">\+<\/span>New ask/g)).toHaveLength(1);
  expect(app.match(/className="cat-pill cat-pill-new" style=\{\{ marginTop: "10px" \}\} onClick=\{\(\) => openNewAsk\("organize"\)\}/g)).toHaveLength(1);
  // Every hand-over — a pill, a "+N more" row, a block's "Hand it to" — is the one handoverAsk, which
  // records its time; nothing else does. The run opens once the asks are read again (SPEC_ask_shelf_sync
  // A1), so it starts on the fresh shelf; the time is recorded at the tap.
  // SPEC_ask_offline O4: it also resumes a run kept after a real error (lib/askRun handoverResume).
  expect(app).toMatch(/const handoverAsk = \(askId\) => \{\r?\n    recordAskHandover\(household\?\.id, askId\);\r?\n    const resume = handoverResume\(loadHeldAsk\(\), asks, askId\);\r?\n    if \(!resume\) storeHeldAsk\(null\);\r?\n    setRunResume\(resume\);\r?\n    openAfterAskRefresh\(\(\) => setRunAskId\(askId\)\);\r?\n  \};/);
  expect(app).toContain("onClick={() => handoverAsk(block.id)}");
  expect(app).toContain("onOpen={(askId) => { setMoreAsksOpen(false); handoverAsk(askId); }}");
  expect(app.match(/recordAskHandover\(/g)).toHaveLength(1);
  // The tokens, once, with the rule beside them.
  expect(app.match(/:root \{ --people-soft: #DFF3EF; --people-border: #A8DCD2; --people-strong: #0A776D; --people-ink: #13695B; \}/g)).toHaveLength(1);
  expect(app).toContain("Turquoise means people");
});

// View & organize (2026-11-13): the funnel opens it; Organize items, then Your categories, then Asks —
// the old Manage sheet's two sections, with their managers; no other entry point.
test("the funnel opens View & organize: Organize items, Your categories, Asks, in that order, with the managers", () => {
  const app = fs.readFileSync(path.join(__dirname, "..", "App.js"), "utf8");
  expect(app).toContain('<BrowseFilterButton phase={browsePhase} on={browsePhase !== 0 || askBlocksShown.length > 0} onOpen={() => setBrowseFilterOpen(true)} />');
  const sheet = app.slice(app.indexOf("{browseFilterOpen && ("), app.indexOf("{/* \"+N more\" (C4.2): a row behaves"));
  expect(sheet).toContain('aria-label="View and organize"');
  expect(sheet).toContain("<h2>View &amp; organize</h2>");
  const organize = sheet.indexOf('<span className="modal-label" id="browse-view">Organize items</span>');
  const cats = sheet.indexOf('<span className="modal-label" id="manage-categories">Your categories</span>');
  const asks = sheet.indexOf('<span className="modal-label" id="manage-asks">Asks</span>');
  expect(organize).toBeGreaterThan(0);
  expect(cats).toBeGreaterThan(organize);
  expect(asks).toBeGreaterThan(cats);
  expect(sheet).toContain("Built-in categories like Produce and Dairy stay as they are.");
  // Where it sits (2026-11-14): above the chrome, top-anchored under the inset, the one scroller; the page locked.
  expect(sheet).toContain('style={{ zIndex: 1000, paddingTop: "calc(20px + var(--op-inset-top, 0px))", overflowY: "hidden" }}');
  expect(sheet).toContain('className="modal op-anchor-top op-pinned-head" role="dialog" aria-modal="true" aria-label="View and organize"');   // + the pinned head (2026-12-15)
  // the frame's height on a desktop (2026-11-30); the sheet no longer scrolls itself, its .sheet-body does (2026-12-15);
  // (VF_SHEET_MAX, 12-20, is gone again: New category and Rename are the Category sheet, so no field here, prompt 11922e9)
  expect(sheet).toContain('style={{ maxHeight: "calc(var(--op-frame-h, 100dvh) - 40px - var(--op-inset-top, 0px))" }}>');
  // + New category and a row's tap open the Category sheet, never a field in this sheet
  expect(sheet).toContain('onClick={() => setCategorySheet({ mode: "new", from: "organize" })}');
  expect(sheet).toContain('onClick={() => setCategorySheet({ mode: "rename", from: "organize", oldName: cat.rawName })}');
  expect(sheet).not.toMatch(/<input[^>]*aria-label="(New category|Category)/);
  expect(sheet).toContain('<div className="sheet-body">');
  expect(app).toContain("useScrollLock(!!runAskId || newAskOpen || !!editAskId || browseFilterOpen, scrollRootRef);");
  expect(sheet).toContain("Pick-lists for family and guests, like a kids’ snack shelf.");
  // The managers, reused: rename + delete (with the move picker) per custom category, + New category;
  // edit + delete per ask, + New ask.
  expect(sheet).toContain('aria-label="Rename this category"');
  expect(sheet).toContain('aria-label="Delete this category"');
  expect(sheet).toContain("setDeleteMoveTarget(defaultMoveTarget(categories, cat.rawName, CATEGORY_ORDER));");   // with items (empty deletes at once, 2026-12-17)
  expect(sheet).toContain('<span className="cat-em">+</span>New category');
  expect(sheet).toContain('aria-label="Edit this ask"');
  expect(sheet).toContain("<span>{row.summary}</span>");                           // "Pick {n} of {count} · {look}" (askManage.manageRow)
  expect(sheet).toContain("{row.needMore && <span>{row.needMore}</span>}");        // "Add {k} more item(s) so they can finish", short asks only
  // eslint-disable-next-line no-template-curly-in-string -- the source text under test
  expect(sheet).toContain('<span className={`cat-pill people-pill${activeAskId === row.id ? " on" : ""}`} style={{ flex: "0 0 auto" }}>');   // the Ask's pill, under the Asks header
  expect(sheet).toContain('aria-label="Delete this ask"');
  expect(sheet).toContain('<span className="cat-em">+</span>New ask');
  expect(sheet.indexOf('<span className="cat-em">+</span>New category')).toBeLessThan(asks);
  expect(sheet.indexOf('<span className="cat-em">+</span>New ask')).toBeGreaterThan(asks);
  // No label in an attribute (K3); the old sheet and its Browse entry are gone (rendered text — the
  // comments still tell the history).
  expect(sheet).not.toMatch(/aria-label=\{[^}]*label/);
  expect(app).not.toMatch(/>Manage categories|"Manage categories/);
  expect(app).not.toContain("showManageCategoriesModal");
});
