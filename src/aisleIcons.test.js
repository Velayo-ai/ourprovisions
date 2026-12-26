// AISLE ICONS, ONE SOURCE (Dan 2026-12-15): the List's aisle headers (aisleTitle) and the aisle sheet, rail and picker
// (categoryGlyph) used to disagree: headers showed Other 🛒 and a household's own aisle 🏷️, the rest fell back to 📦.
// Now categoryGlyph is the one source: "other" → 🛒 (OTHER_AISLE_ICON), 📦 for any aisle not in its table, and
// aisleTitle builds its icon from it.
jest.mock("@splunk/otel-web", () => ({ __esModule: true, default: { init: () => {}, setGlobalAttributes: () => {} } }));
jest.mock("@splunk/otel-web-session-recorder", () => ({ __esModule: true, default: { init: () => {} } }));
const fs = require("fs");
const path = require("path");
const { typicalPrice } = require("./lib/estimate");
const { aisleTitle, builtInOf, categoryGlyph, OTHER_AISLE_ICON, kbCap, PLACES_SHEET_MAX, BOTTOM_SHEET_MAX, KB_MODAL_STYLE, KB_SHEET_MAX } = require("./App");

const APP = fs.readFileSync(path.join(__dirname, "App.js"), "utf8");
const icon = (title) => title.split(" ")[0];

describe("aisle icons: one source", () => {
  test("Other is 🛒 in a header and in the glyph the aisle sheet shows, whatever its case or spacing", () => {
    expect(OTHER_AISLE_ICON).toBe("🛒");
    for (const raw of ["Other", " other ", "OTHER"]) expect(categoryGlyph(raw)).toBe("🛒");
    expect(aisleTitle("Other")).toBe("🛒 Other");
    expect(icon(aisleTitle("Other"))).toBe(categoryGlyph("Other"));
  });
  test("a household's own aisle is 📦 in a header and in the aisle sheet (no 🏷️ anywhere)", () => {
    expect(categoryGlyph("Asian Mexican")).toBe("📦");
    expect(aisleTitle("Asian Mexican")).toBe("📦 Asian Mexican");
    expect(icon(aisleTitle("Asian Mexican"))).toBe(categoryGlyph("Asian Mexican"));
    expect(APP).not.toMatch(/CUSTOM_AISLE_ICON|🏷/u);
  });
  test("no 🏷️ (or CUSTOM_AISLE_ICON) left anywhere in src", () => {
    const self = path.basename(__filename);
    const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walk(path.join(dir, d.name)) : [path.join(dir, d.name)]));
    const hits = walk(__dirname).filter((f) => /\.(js|css)$/.test(f) && path.basename(f) !== self)
      .filter((f) => /CUSTOM_AISLE_ICON|🏷/u.test(fs.readFileSync(f, "utf8")));
    expect(hits).toEqual([]);
  });
  test("the other aisle labels drawn in the app take their icon from aisleTitle too (New item's unhide lines, Edit item's category)", () => {
    expect(APP).toContain("✓ {aisleTitle(newItemCategory)} items unhidden");
    expect(APP).toContain("hidden {aisleTitle(newItemCategory)} {");
    expect(APP).toContain("options={editCategoryOptions(categories, CATEGORY_ORDER, Object.fromEntries(CATEGORY_ORDER.map((raw) => [raw, aisleTitle(raw)])))}");
    expect(APP).toContain("currentLabel={aisleTitle(editModalItem.category)}");
    expect(APP).toMatch(/<span className="cat-em">\{categoryGlyph\(cat\.rawName\)\}<\/span>\{categoryRailLabel\(cat\.rawName\)\}/);   // View & filter's AISLES
  });
  test("the built-in aisles' headers read exactly as before (icon and words)", () => {
    const before = {
      "Produce": "🥦 Produce", "Meat & Seafood": "🥩 Meat & Seafood", "Dairy": "🥛 Dairy", "Pantry": "🥫 Pantry",
      "Beverages": "🧃 Beverages", "Household": "🧹 Household", "Bakery": "🍞 Bakery & Bread",
    };
    for (const [raw, title] of Object.entries(before)) {
      expect(aisleTitle(raw)).toBe(title);
      expect(icon(aisleTitle(raw))).toBe(categoryGlyph(raw));
    }
  });
  test("every header icon comes from categoryGlyph, and the aisle sheet's aisles (Other included) take theirs from it too", () => {
    expect(APP).toContain("export const aisleTitle = (raw) => `${categoryGlyph(raw)} ${categoryLabel(raw)}`;");
    expect(APP).toContain('"other": OTHER_AISLE_ICON,');
    expect(APP).toMatch(/\.map\(\(cat\) => \(\{ rawName: cat\.rawName, label: categoryLabel\(cat\.rawName\), glyph: categoryGlyph\(cat\.rawName\) \}\)\),\n\s*\.\.\.\(categories\.some\(\(cat\) => cat\.rawName === "Other"\) \? \[\] : \[\{ rawName: "Other", label: "Other", glyph: categoryGlyph\("Other"\) \}\]\),/);
    expect(APP).toContain('<span className="cat-em" aria-hidden="true">{cat.glyph}</span><span className="pick-aisle-opt-label">{cat.label}</span>');
  });
});

describe("View & filter: a pinned head (Dan's IMG_7166, 2026-12-15)", () => {
  test("the ✕ and the title sit in .sheet-head, outside .sheet-body, the one scroller", () => {
    expect(APP).toMatch(/<div className="modal op-anchor-top op-pinned-head" role="dialog" aria-modal="true" aria-label="View and organize"/);
    expect(APP).toMatch(/<div className="sheet-head">\s*<SheetClose onClose=\{closeOrganize\} \/>[\s\S]{0,800}?\{ONE_ADD_ENABLED \? <h2>View &amp; filter<\/h2> : <h2>View &amp; organize<\/h2>\}\s*<\/div>\s*<div className="sheet-body">/);
    // the sheet itself no longer scrolls (only its body does)
    // the sheet itself no longer scrolls (only its body does); its cap is the one it had before 51c77a8 (2026-12-20: it has no
    // text field left — New category and Rename are the Category sheet — so no keyboard cap)
    expect(APP).toContain('aria-label="View and organize" {...(ONE_ADD_ENABLED ? { "aria-label": "View and filter" } : {})} onClick={(e) => e.stopPropagation()}\n            style={{ maxHeight: "calc(var(--op-frame-h, 100dvh) - 40px - var(--op-inset-top, 0px))" }}>');
  });
  test("the CSS: the sheet clips, the head keeps the sheet's full top padding, the body scrolls with overscroll contained", () => {
    expect(APP).toContain(".modal-overlay > .modal.op-pinned-head { display: flex; flex-direction: column; overflow: hidden; padding: 0; }");
    expect(APP).toContain(".op-pinned-head > .sheet-head { flex: none; padding: 28px 24px 0; }");
    expect(APP).toContain(".op-pinned-head > .sheet-body { flex: 1 1 auto; min-height: 0; overflow-y: auto; overscroll-behavior: contain;");
  });
});

describe("New meal and New item: the same pinned head (2026-12-15)", () => {
  test("New meal (and Edit meal, the same sheet): ✕ and title in .sheet-head, the rest in .sheet-body; the sheet no longer scrolls itself", () => {
    expect(APP).toContain('<div className={fieldsHidden ? "modal op-anchor-top op-pinned-head" : "modal op-pinned-head"} role="dialog" aria-modal="true" aria-label={isEdit ? "Edit meal" : "New meal"} style={{ maxHeight: KB_SHEET_MAX }}>');
    expect(APP).toMatch(/<div className="sheet-head">\s*<SheetClose onClose=\{onCancel\} disabled=\{saving \|\| deleting\} \/>\s*<h2 style=\{\{ marginBottom: "20px" \}\}>\{isEdit \? "Edit Meal" : "New Meal"\}<\/h2>\s*<\/div>\s*<div className="sheet-body">/);
  });
  test("New item: ✕ and title in .sheet-head, the rest in .sheet-body; the sheet no longer scrolls itself", () => {
    expect(APP).toMatch(/<div className="modal op-pinned-head" role="dialog" aria-modal="true" aria-label="New item" onClick=\{\(e\) => e\.stopPropagation\(\)\}\s*style=\{\{ maxHeight: KB_SHEET_MAX \}\}>/);
    expect(APP).toMatch(/<div className="sheet-head">\s*<SheetClose onClose=\{closeAdd\} \/>\s*<h2>New item<\/h2>\s*<\/div>\s*<div className="sheet-body">/);
  });
});

// New item / New meal with the keyboard up (Dan 2026-12-16, 4+ custom categories): the sheet is capped to the visible
// area above the keyboard, so the scrim never scrolls and the pinned head stays at the top (as View & filter).
describe("New item and New meal stay above the keyboard (2026-12-16)", () => {
  test("one cap: 88% of the screen, or the visible area above the keyboard less the scrim's padding, whichever is smaller", () => {
    expect(APP).toContain('export const KB_SHEET_MAX = "calc(min(var(--op-frame-h, 100vh) * 0.88, var(--op-vv-h, 100vh) - 40px))";');
    // both sheets use it; neither keeps the full-screen-only cap
    expect(APP.match(/style=\{\{ maxHeight: KB_SHEET_MAX \}\}/g)).toHaveLength(2);
    expect(APP).not.toMatch(/aria-label="New item"[^>]*\s*style=\{\{ maxHeight: "calc\(var\(--op-frame-h, 100vh\) \* 0\.88\)" \}\}/);
  });
  test("--op-vv-h is the visible height that useKeyboardLift sets while a scrim's field has focus and the keyboard is up", () => {
    const LIFT = fs.readFileSync(path.join(__dirname, "hooks", "useKeyboardLift.js"), "utf8");
    expect(LIFT).toContain('root.style.setProperty("--op-vv-h", `${kb.height}px`);');
    expect(LIFT).toContain('if (n.classList.contains("modal-overlay")');
  });
  test("the item name is not a contact field (no AutoFill Contact on iPhone)", () => {
    // the ref (2026-12-21, prompt 23093b7): New item scrolls this field back into view after the Category card closes
    expect(APP).toContain('<input ref={newItemFieldRef} className="modal-input" placeholder="e.g. Kombucha" value={newItemName} autoFocus autoComplete="off"');
  });
  test("the meal name is not a contact field either", () => {
    expect(APP).toMatch(/<input\s+className="modal-input"\s+autoComplete="off"\s+value=\{name\}\s+onChange=\{\(e\) => \{ setName\(e\.target\.value\); setNameTouched\(true\); \}\}\s+placeholder="Taco Night"/);
  });
});

// Every other sheet with a text field (Dan 2026-12-20, View & filter's New category under the keyboard): capped to the
// visible area above the keyboard as New item is, each keeping its own cap with no keyboard, and no field in them
// offers to fill in a contact.
describe("every sheet with a text field stays above the keyboard (2026-12-20)", () => {
  test("kbCap: the sheet's own cap, or the visible height less its scrim's room, whichever is smaller", () => {
    expect(kbCap("A", "B")).toBe("calc(min(A, var(--op-vv-h, 9999px) - (B)))");
    expect(PLACES_SHEET_MAX).toBe("calc(min(var(--op-frame-h, 100vh) * 0.85, var(--op-vv-h, 9999px) - (40px + 2 * var(--op-inset-top, 0px))))");
    expect(BOTTOM_SHEET_MAX).toBe("calc(min(var(--op-frame-h, 100vh) * 0.94, var(--op-vv-h, 9999px) - (20px + var(--op-inset-top, 0px))))");
    expect(KB_MODAL_STYLE).toEqual({ maxHeight: KB_SHEET_MAX, overflowY: "auto" });
  });
  test("View & filter has no keyboard cap any more (no text field: prompt 11922e9); its scrim still never scrolls", () => {
    expect(APP).toContain('style={{ zIndex: 1000, paddingTop: "calc(20px + var(--op-inset-top, 0px))", overflowY: "hidden" }}');
    expect(APP).not.toMatch(/VF_SHEET_MAX/);
  });
  test("the plain sheets with a field: New event, No-shop, Budget, Edit item take the cap and scroll themselves", () => {
    expect(APP).toContain('aria-label="New event" onClick={(e) => e.stopPropagation()}\n        style={{ display: "flex", flexDirection: "column", gap: "14px", ...KB_MODAL_STYLE }}>');
    expect(APP).toContain('aria-label={NO_SHOP_LABELS[noShopSheet.kind] || "Something else"} onClick={(e) => e.stopPropagation()} style={KB_MODAL_STYLE}>');
    expect(APP).toContain('aria-label="Shopping budget" onClick={(e) => e.stopPropagation()} style={KB_MODAL_STYLE}>');   // SPEC_budget_line B6
    expect(APP).toContain('aria-label="Edit item" onClick={e => e.stopPropagation()} style={KB_MODAL_STYLE}>');
  });
  test("Places (centred) and Welcome / Edit place (bottom sheets) take theirs; no full-screen-only cap is left on them", () => {
    expect(APP.match(/maxHeight: PLACES_SHEET_MAX, overflowY: "auto"/g)).toHaveLength(1);
    expect(APP.match(/maxHeight: BOTTOM_SHEET_MAX, overflowY: "auto"/g)).toHaveLength(2);
    expect(APP).not.toContain('maxHeight: "calc(var(--op-frame-h, 100vh) * 0.85)"');
    expect(APP).not.toContain('maxHeight: "calc(var(--op-frame-h, 100vh) * 0.94)"');
  });
  test("no field in those sheets is a contact field: autocomplete off", () => {
    const off = (re) => expect(APP).toMatch(re);
    off(/placeholder="Cassy's Bachelorette" autoComplete="off"/);
    off(/className="noshop-input"\s+autoComplete="off"/);
    off(/className="modal-input-inner" autoComplete="off"\s+type="text" inputMode="decimal"/);   // the budget: a keypad with "." (prompt 23093b7)
    off(/value=\{editModalName\}[\s\S]{0,300}?autoFocus(?:=\{!editModalItem\.atPrice\})?\s+autoComplete="off"/);
    off(/type="tel"\s+inputMode="numeric"[^\n]*\s+autoComplete="off"\s+value=\{centsToDisplay\(editModalPrice\)\}/);   // numeric: prompt c75e58a
    off(/type="text" inputMode="numeric" autoComplete="off" placeholder="0\.00" value=\{centsToDisplay\(newItemPrice\)\}/);
    // New place types in the field card (prompt 23093b7): its one field, autocomplete / autocorrect off
    expect(fs.readFileSync(path.join(__dirname, "components", "FieldCard.js"), "utf8")).toMatch(/autoComplete="off" autoCorrect="off"/);
    off(/autoComplete="off"\s+value=\{welcomeName\}/);
    off(/autoComplete="off"\s+value=\{welcomeCode\}/);
    off(/autoComplete="off"\s+value=\{edName\}/);
    off(/autoComplete="off"\s+value=\{attribution\}/);
    off(/autoComplete="off"\s+value=\{query\}\s+onChange=\{\(e\) => \{ setQuery\(e\.target\.value\); setPickerOpen\(false\); \}\}/);
    off(/maxLength=\{200\} autoComplete="off" placeholder="Note \(optional\)"/);
  });
  // iOS ignores autocomplete="off" when it reads a field as a person's name — from its label, aria, placeholder, id / name
  // (2026-12-20, prompt 11922e9: "AutoFill Contact / Daniel Holmes" on New item's "ITEM NAME" and View & filter's New
  // category). Only Profile's own name keeps autofill.
  test("no \"name\" for iOS to read on a non-person field: the labels, placeholders and aria say what it is", () => {
    const SHELF = fs.readFileSync(path.join(__dirname, "components", "NewShelfSheet.js"), "utf8");
    expect(APP).toMatch(/<label className="modal-label">Item<\/label>[\s\S]{0,600}?placeholder="e\.g\. Kombucha" value=\{newItemName\} autoFocus autoComplete="off" autoCorrect="off"/);
    expect(APP).toMatch(/<label className="modal-label">Item<\/label>\s*<input\s+className="modal-input"\s+value=\{editModalName\}[\s\S]{0,300}?autoComplete="off"\s+autoCorrect="off"/);
    expect(APP).toContain('<label className="modal-label">Meal</label>');
    expect(APP).toContain("<span style={label}>Event</span>");
    expect(APP).toMatch(/NEW_PLACE_CARD = \{ title: "New place", placeholder: "e\.g\. Lake house"/);   // the New place card (prompt 23093b7)
    expect(APP).toMatch(/<FieldCard classPrefix="op-place"[^>]*label="Place"/);
    expect(APP).toContain('}}>Place</div>');
    expect(APP).toContain('{openEvent ? "Event" : "Place"}');
    expect(APP).toContain('<div className="store-field-label">Store</div>');
    expect(APP).toContain('aria-label="Store"\n              autoComplete="off" autoCorrect="off"');
    expect(SHELF).toContain('placeholder="e.g. Easton" autoCorrect="off" value={label}');
    expect(SHELF).toMatch(/id="new-shelf-label"[^>]*autoComplete="off"/);
    // none of the old wording is left on a field
    expect(APP).not.toMatch(/>(Item|Meal) Name<|"(Store|Place|Event) name"|>Store name<|>Place name<|placeholder="Place name"/);
    expect(SHELF).not.toContain("A first name");
  });
});

describe("More asks / Ask… chooser: the same pinned head (2026-12-15)", () => {
  const MORE = fs.readFileSync(path.join(__dirname, "components", "MoreAsksSheet.js"), "utf8");
  test("the host is a pinned-head sheet that no longer scrolls itself", () => {
    expect(APP).toContain('<div className="modal op-pinned-head" role="dialog" aria-modal="true" aria-label="More asks"');
    expect(APP).not.toContain('0.88)", overflowY: "auto" }}>');
  });
  test("the sheet's ✕ and title are .sheet-head and its rows .sheet-body (direct children of the host)", () => {
    expect(MORE).toMatch(/<>\s*<div className="sheet-head">\s*\{closeButton\}\s*<h2>\{title\}<\/h2>\s*<\/div>\s*<div className="sheet-body more-asks">/);
  });
});

// Two small fixes in Add to our list (Dan 2026-12-15): an empty household aisle gets its icon like every other aisle
// and a muted header; an aisle whose label starts with "New" gets the short link, never "New New item".
describe("an empty household aisle in Add to our list", () => {
  test("it is titled by aisleTitle (📦 for a household's own), like every other aisle", () => {
    // One list (SPEC_household_categories H2, 2026-12-17): every entry, empty or not, is titled by the title function App
    // passes — aisleTitle.
    expect(APP).toMatch(/buildCategoryList\(\{[^}]*title: aisleTitle/);
    expect(APP).not.toContain("sorted.push({ name: catKey, rawName: catKey, items: [] });");
    expect(aisleTitle("Camping")).toBe("📦 Camping");
  });
  test("its header is muted — icon and name in the secondary text colour — and its + New item stays", () => {
    expect(APP).toContain("empty={sec.items.length === 0} onNew={() => feeder.onNewItem(sec.rawName)} />");
    expect(APP).toContain('<div className={empty ? "pick-aisle is-empty" : "pick-aisle"} ref={ref}>');
    expect(APP).toContain(".pick-aisle.is-empty .pick-aisle-name { color: #8A5F3A; }");
    // the icon is the real emoji at 40%, never a shadow silhouette (it read as a brown hexagon, Dan 2026-12-16)
    expect(APP).toContain(".pick-aisle.is-empty .pick-aisle-glyph { opacity: 0.4; }");
    expect(APP).not.toContain("text-shadow: 0 0 0 #8A5F3A");
    expect(APP).toContain("<AisleHead name={sec.name} glyph={categoryGlyph(sec.rawName)} long=");
    expect(APP).toContain('? <><span className="pick-aisle-glyph">{glyph}</span>{name.slice(glyph.length)}</>');
    // the link is rendered for every aisle, empty or not
    expect(APP).toContain('<button type="button" className="pick-aisle-new" onClick={onNew}>{short ? shortLabel : long}</button>');
  });
});

describe("an aisle whose label starts with New", () => {
  const { newItemLink } = require("./lib/listPicker");
  test("gets the short + New item (any case); every other aisle keeps + New {aisle} item", () => {
    expect(newItemLink("New")).toBe("＋ New item");
    expect(newItemLink("new stuff")).toBe("＋ New item");
    expect(newItemLink("  NEW  ")).toBe("＋ New item");
    expect(newItemLink("Produce")).toBe("＋ New Produce item");
    expect(newItemLink("Bakery")).toBe("＋ New Bakery item");
    expect(APP).toContain("long={newItemLink(categoryRailLabel(sec.rawName))}");
  });
});

describe("a category's typical price, through the same resolver (SPEC_category_estimates)", () => {
  test.each([
    ["Produce", 3], [" PRODUCE ", 3], ["🥦 Produce", 3],
    ["Meat & Seafood", 8], ["meat  &  seafood", 8], ["🥩 Meat & Seafood", 8],
    ["Dairy", 4], ["Pantry", 4], ["Beverages", 5], ["🧃 beverages", 5], ["Household", 7], ["🧹 Household", 7],
    ["Bakery", 4], ["Bakery & Bread", 4], ["bakery & bread", 4], ["🍞 Bakery & Bread", 4], ["Other", 4], ["OTHER", 4],
    ["Boat Stores", 4], ["Household cleaning", 4], ["", 4], [null, 4],
  ])("%s → $%s", (category, price) => expect(typicalPrice(builtInOf(category))).toBe(price));
  test("every spelling of Bakery is Bakery; a household's own is none of them", () => {
    for (const s of ["Bakery", "BAKERY & BREAD", "🍞 Bakery"]) expect(builtInOf(s)).toBe("Bakery");
    expect(builtInOf("Boat Stores")).toBeNull();
  });
});
