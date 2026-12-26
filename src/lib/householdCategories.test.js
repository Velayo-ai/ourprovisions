// SPEC_household_categories (migration 100, Dan 2026-12-17): the one category list (H2), the optimistic create and
// its roll-back, the empty-delete Undo (H6), and the wiring that replaced the 11-10 prune. CATEGORY_ORDER is read from
// App.js itself, so the list is tested against the order that ships.
import {
  buildCategoryList, compareCategoryNames, categoryKey, mergeSavedCategories, createSavedCategoriesStore, readCategories, setCategoryPriceRpc,
  categoryWriteError, createCategoryRpc, renameCategoryRpc, deleteCategoryRpc, CATEGORY_COPY,
  isBuiltInCategoryName, BUILT_IN_CATEGORY_LINE, builtInCategoryFor, typedCategoryName,
  existingCategoryFor, categoryMatchKey, CATEGORY_EXISTS_TAIL,
} from "./householdCategories";
import { needsSignalLine } from "./offlineMode";

const fs = require("fs");
const path = require("path");
const APP = fs.readFileSync(path.join(__dirname, "..", "App.js"), "utf8");
const HOOK = fs.readFileSync(path.join(__dirname, "..", "hooks", "useProvisions.js"), "utf8");
const CATEGORY_ORDER = JSON.parse(`[${APP.match(/const CATEGORY_ORDER = \[([^\]]*)\]/)[1]}]`);

const items = (pairs) => Object.fromEntries(pairs.map(([name, category]) => [name, { name, category }]));
const raws = (list) => list.map((c) => c.rawName);

describe("the one list (H2)", () => {
  test("the standard set is always there, Bakery included, even with no item in it (Dan's My Test Household)", () => {
    const list = buildCategoryList({ catalogMap: items([["Apples", "Produce"], ["Rice", "Pantry"]]), standard: CATEGORY_ORDER });
    expect(raws(list)).toEqual(CATEGORY_ORDER);
    expect(list.find((c) => c.rawName === "Bakery").items).toEqual([]);
  });

  test("one add's built-in Other follows the standard set; without one add it is not standard", () => {
    expect(raws(buildCategoryList({ catalogMap: {}, standard: CATEGORY_ORDER, withOther: true }))).toEqual([...CATEGORY_ORDER, "Other"]);
    expect(raws(buildCategoryList({ catalogMap: {}, standard: CATEGORY_ORDER }))).not.toContain("Other");
  });

  test("the household's own come after, A to Z ignoring case (Dan saw Test, Test3, Test2, Test4 on 12-17)", () => {
    const list = buildCategoryList({
      catalogMap: items([["a", "Test"], ["b", "Test3"], ["c", "Test2"], ["d", "Test4"]]),
      saved: ["Test", "Test3", "Test2", "Test4", "apples & co"], standard: CATEGORY_ORDER, withOther: true,
    });
    expect(raws(list).slice(CATEGORY_ORDER.length + 1)).toEqual(["apples & co", "Test", "Test2", "Test3", "Test4"]);
  });

  test("a saved EMPTY category is listed (0 items); a saved one with items carries them, A–Z", () => {
    const list = buildCategoryList({ catalogMap: items([["Zest", "Camping"], ["Axe", "Camping"]]), saved: ["Camping", "Test2"], standard: CATEGORY_ORDER });
    expect(list.find((c) => c.rawName === "Test2").items).toEqual([]);
    expect(list.find((c) => c.rawName === "Camping").items.map((i) => i.name)).toEqual(["Axe", "Zest"]);
    expect(raws(list).filter((r) => r === "Camping")).toHaveLength(1);   // saved and on items: once
  });

  test("the safety net: a custom category on an item but not saved still shows", () => {
    expect(raws(buildCategoryList({ catalogMap: items([["x", "Snacks"]]), saved: [], standard: CATEGORY_ORDER }))).toContain("Snacks");
  });

  test("a standard name never comes back as the household's own (any case or spacing), and nothing is listed twice", () => {
    const list = buildCategoryList({ catalogMap: {}, saved: [" dairy ", "OTHER", "Pantry"], standard: CATEGORY_ORDER, withOther: true });
    expect(raws(list)).toEqual([...CATEGORY_ORDER, "Other"]);
  });

  test("legacy emoji-named rows map to their raw name; an item with no category is Household; the title is App's", () => {
    const list = buildCategoryList({
      catalogMap: items([["Kale", "🥦 Produce"], ["Soap", null]]), standard: CATEGORY_ORDER,
      displayToRaw: { "🥦 Produce": "Produce" }, title: (raw) => `T:${raw}`,
    });
    expect(list.find((c) => c.rawName === "Produce").items).toEqual([{ name: "Kale" }]);
    expect(list.find((c) => c.rawName === "Household").items).toEqual([{ name: "Soap" }]);
    expect(list[0].name).toBe("T:Produce");
  });

  test("names compare as the table's key does, and A–Z ignores case", () => {
    expect(categoryKey("  Test2 ")).toBe("test2");
    expect(["b", "A", "a", "B"].sort(compareCategoryNames)).toEqual(["A", "a", "B", "b"]);
  });
});

describe("the optimistic create and its roll-back (H6)", () => {
  test("a create shows at once; on success the stored spelling stays", () => {
    const s = createSavedCategoriesStore();
    s.applyRead(["Camping"], s.readStarted());
    s.beginAdd("test2");
    expect(s.shown()).toEqual(["Camping", "test2"]);
    s.endAdd("test2", { ok: true, value: "Test2" });   // the server answered with an existing name's spelling
    expect(s.shown()).toEqual(["Camping", "Test2"]);
  });

  test("a failed create rolls the name back", () => {
    const s = createSavedCategoriesStore();
    s.beginAdd("Dairyish");
    expect(s.shown()).toContain("Dairyish");
    s.endAdd("Dairyish", { ok: false, error: { code: "22023" } });
    expect(s.shown()).toEqual([]);
  });

  test("a poll read that started before a write is dropped, so it can't undo the fresh create", () => {
    const s = createSavedCategoriesStore();
    const startedAt = s.readStarted();          // a poll goes out
    s.beginAdd("Test2");
    s.endAdd("Test2", { ok: true, value: "Test2" });
    expect(s.applyRead([], startedAt)).toBe(false);   // the poll lands with the old list
    expect(s.shown()).toEqual(["Test2"]);
    expect(s.applyRead(["Test2", "Camping"], s.readStarted())).toBe(true);   // the next one is taken
    expect(s.shown()).toEqual(["Test2", "Camping"]);
  });

  test("a delete hides at once and comes back if refused; rename swaps the name; reset empties (household switch)", () => {
    const s = createSavedCategoriesStore();
    s.applyRead(["A", "B"], s.readStarted());
    s.beginRemove("A");
    expect(s.shown()).toEqual(["B"]);
    s.endRemove("A", { ok: false, error: {} });
    expect(s.shown()).toEqual(["A", "B"]);
    s.beginRemove("A"); s.endRemove("A", { ok: true, value: 0 });
    expect(s.shown()).toEqual(["B"]);
    s.renamed("b", "Bee");
    expect(s.shown()).toEqual(["Bee"]);
    s.reset();
    expect(s.shown()).toEqual([]);
  });

  test("prices (migration 107): read with the names, kept by a rename, dropped by a delete and a reset", () => {
    const s = createSavedCategoriesStore();
    const rows = [{ name: "Boat Stores", typical_price: "25.00" }, { name: "Shed", typical_price: null }];
    expect(s.applyRead(rows, s.readStarted())).toBe(true);
    expect(s.shown()).toEqual(["Boat Stores", "Shed"]);
    expect(s.prices()).toEqual({ "boat stores": 25 });
    const same = s.prices();
    expect(s.applyRead(rows, s.readStarted())).toBe(false);
    expect(s.prices()).toBe(same);                                     // nothing to draw again
    expect(s.applyRead([{ ...rows[0], typical_price: 30 }, rows[1]], s.readStarted())).toBe(true);   // someone else changed it
    const startedAt = s.readStarted();
    s.priced("Shed", 3);
    expect(s.applyRead(rows, startedAt)).toBe(false);                  // a read from before the write
    s.renamed("Boat Stores", "BOAT stores"); s.renamed("Shed", "Garage");
    expect(s.prices()).toEqual({ "boat stores": 30, garage: 3 });
    s.priced("garage", null);
    s.beginRemove("BOAT stores"); s.endRemove("BOAT stores", { ok: false, error: {} });
    expect(s.prices()).toEqual({ "boat stores": 30 });
    s.beginRemove("BOAT stores"); s.endRemove("BOAT stores", { ok: true, value: 0 });
    expect(s.prices()).toEqual({});
    s.priced("Garage", 4); s.reset();
    expect(s.prices()).toEqual({});
  });
  test("a database without 107: read again by name alone, and it says it has no prices", async () => {
    const asked = [];
    const db = (has) => ({ from: () => ({ select: (cols) => ({ eq: async () => { asked.push(cols);
      return !has && cols.includes("typical_price") ? { data: null, error: { code: "42703" } } : { data: [{ name: "Shed" }], error: null }; } }) }) });
    expect(await readCategories(db(false), "H")).toEqual({ rows: [{ name: "Shed" }], priced: false, error: null });
    expect(asked).toEqual(["name, typical_price", "name"]);
    expect((await readCategories(db(true), "H")).priced).toBe(true);
    const down = { from: () => ({ select: () => ({ eq: async () => ({ data: null, error: { message: "Failed to fetch" } }) }) }) };
    expect((await readCategories(down, "H")).error).toBeTruthy();       // any other failure is a failure, not "no prices"
  });
  test("setCategoryPriceRpc: the price in dollars, null to clear, the stored one back", async () => {
    const rpc = jest.fn(async (_, a) => ({ data: a.p_price === null ? null : "12.35", error: null }));
    expect(await setCategoryPriceRpc({ rpc }, "H", "Shed", 12.35)).toEqual({ ok: true, value: 12.35, error: null });
    expect(rpc).toHaveBeenCalledWith("set_household_category_price", { p_household_id: "H", p_name: "Shed", p_price: 12.35 });
    expect(await setCategoryPriceRpc({ rpc }, "H", "Shed", null)).toEqual({ ok: true, value: null, error: null });
  });

  test("mergeSavedCategories: in-flight adds join, in-flight removes leave, no key twice", () => {
    expect(mergeSavedCategories(["A", "B"], { adding: ["a", "C"], removing: ["b"] })).toEqual(["A", "C"]);
  });

  test("App: create needs a connection (the calm notice, not queued), then the RPC; a failure is the error line", () => {
    const body = APP.slice(APP.indexOf("const createCategory = async"), APP.indexOf("const renameCategory = async"));
    expect(body).toContain('if (!(await canReach())) { showToast(needsSignalLine("category"), null, HEADSUP); return; }');
    expect(body).toContain("await createHouseholdCategory(trimmed)");
    expect(body).toContain('setCategoryError(categoryWriteError(r.error, "create"))');
    expect(needsSignalLine("category")).toBe("Making categories needs signal for now.");
  });

  test("the hook: create is optimistic and rolled back through the store; reads ride the catalog poll", () => {
    const create = HOOK.slice(HOOK.indexOf("const createHouseholdCategory = useCallback"), HOOK.indexOf("const renameHouseholdCategory = useCallback"));
    expect(create.indexOf("store.beginAdd(trimmed)")).toBeLessThan(create.indexOf("await createCategoryRpc("));
    expect(create).toContain("store.endAdd(trimmed, r)");
    const refresh = HOOK.slice(HOOK.indexOf("const refreshCatalog = useCallback"), HOOK.indexOf("refreshCatalogRef.current = refreshCatalog;"));
    expect(refresh).toContain("await fetchSavedCategories(db, hh.id);");
    expect(HOOK).toContain("await readCategories(db, householdId, categoriesPricedRef.current !== false)");
  });
});

describe("the empty-delete Undo (H6)", () => {
  test("an empty category's trash deletes at once; the toast is fixed text with Undo, which makes it again", () => {
    expect(APP).toContain("if (n === 0) { deleteEmptyCategory(cat.rawName); return; }");
    const body = APP.slice(APP.indexOf("const deleteEmptyCategory = async"), APP.indexOf("const openBudgetModal"));
    expect(body).toContain("await deleteHouseholdCategory(rawName, null)");
    expect(body).toContain('showToast(CATEGORY_COPY.deleted, { label: "Undo", onClick: async () => { const back = await createCategory(rawName); if (back && price) keepCategoryPrice(rawName, price); } }, { ms: 6000 });');
    expect(CATEGORY_COPY.deleted).toBe("Category deleted");
  });
});

describe("the empty row and privacy", () => {
  test('an empty row reads "0 items · + Add item"; the link opens New item with the category picked', () => {
    expect(APP).toContain("{categoryCountText(0)} ·");
    expect(APP).toContain("aria-label={CATEGORY_COPY.addItemLabel}");
    expect(APP).toContain("onClick={() => { setBrowseFilterOpen(false); openAddItem({ category: cat.rawName }); }}");
    expect(CATEGORY_COPY.addItem).toBe("+ Add item");
    expect(CATEGORY_COPY.addItemLabel).toBe("Add an item to this category");
  });

  test("the error line never carries a category name", () => {
    expect(categoryWriteError({ code: "22023", message: "a category with that name already exists" }, "rename")).toBe("There's already a category with that name.");
    expect(categoryWriteError({ code: "22023", message: "that is a built-in category" }, "create")).toBe("That's one of the built-in categories.");
    expect(categoryWriteError({ code: "42501", message: "not a member" }, "delete")).toMatch(/not a member/);
    expect(categoryWriteError({ message: "fetch failed" }, "create")).toBe("Could not create the category. Try again.");
  });

  test("the 11-10 prune and the session-only set are gone; the meal sheet registers nothing locally", () => {
    expect(APP).not.toContain("catalogForPruneRef");
    expect(APP).not.toContain("setHouseholdCategories");
    expect(APP).not.toContain("onRegisterCategory={");
  });

  test("every surface reads the one list: Edit item, the move picker, New item, View & filter's Aisles, the chooser", () => {
    expect(APP).toContain("options={editCategoryOptions(categories, CATEGORY_ORDER,");
    expect(APP).toContain("categories={categories.filter(c => c.rawName !== deletingCategory.rawName)}");
    expect(APP).toContain('categories={categories.filter(cat => cat.rawName !== "⭐ My Custom Items")}');
    expect(APP).toContain("...categories.filter((cat) => cat.rawName !== STAPLES_CATEGORY).map((cat) => ({ rawName: cat.rawName,");
  });
});

describe("the three RPCs (migration 100)", () => {
  const db = (answer) => ({ rpc: jest.fn(() => Promise.resolve(answer)) });
  test("each sends its own arguments and answers { ok, value, error }", async () => {
    const d = db({ data: "Test2", error: null });
    await expect(createCategoryRpc(d, "h1", "Test2")).resolves.toEqual({ ok: true, value: "Test2", error: null });
    expect(d.rpc).toHaveBeenCalledWith("create_household_category", { p_household_id: "h1", p_name: "Test2" });
    const r = db({ data: 3, error: null });
    await expect(renameCategoryRpc(r, "h1", "A", "B")).resolves.toEqual({ ok: true, value: 3, error: null });
    expect(r.rpc).toHaveBeenCalledWith("rename_household_category", { p_household_id: "h1", p_old: "A", p_new: "B" });
    const x = db({ data: null, error: { code: "22023" } });
    await expect(deleteCategoryRpc(x, "h1", "A", undefined)).resolves.toEqual({ ok: false, value: null, error: { code: "22023" } });
    expect(x.rpc).toHaveBeenCalledWith("delete_household_category", { p_household_id: "h1", p_name: "A", p_move_to: null });
  });
});

// Migration 101 (Dan 2026-12-18): a household's own category can't take a built-in's raw name or its on-screen label.
describe("built-in names: raw names and on-screen labels (101)", () => {
  // App's CATEGORY_ORDER and CATEGORY_LABEL, read from the source that ships
  const order = JSON.parse(APP.match(/const CATEGORY_ORDER = (\[[^\]]*\])/)[1].replace(/\s+/g, " "));
  const labelBlock = APP.match(/const CATEGORY_LABEL = \{([^}]*)\}/)[1];
  const labels = Object.fromEntries([...labelBlock.matchAll(/"([^"]+)":\s*"([^"]+)"/g)].map((m) => [m[1], m[2]]));
  const opts = { standard: order, labels };

  test("the label 'Bakery & Bread' is built in, any case or spacing; the raw names and Other too", () => {
    ["Bakery & Bread", "  bakery & BREAD ", "Bakery", "dairy", " Meat & Seafood", "Other", "OTHER "].forEach((n) =>
      expect(isBuiltInCategoryName(n, opts)).toBe(true));
  });

  test("a household's own names are not: Breads, Bakery and Bread, Bread & Dessert, Frozen", () => {
    ["Breads", "Bakery and Bread", "Bread & Dessert", "Frozen", "", "   "].forEach((n) =>
      expect(isBuiltInCategoryName(n, opts)).toBe(false));
  });

  test("the client's set is exactly 101's is_standard_category list (raw names, labels, other)", () => {
    const sql = fs.readFileSync(path.join(__dirname, "..", "..", "migrations", "101_builtin_category_labels.sql"), "utf8");
    const fn = sql.slice(sql.indexOf("create or replace function public.is_standard_category"));
    const list = fn.slice(fn.indexOf(" in"), fn.indexOf(");")).match(/'([^']+)'/g).map((q) => q.slice(1, -1));
    const client = new Set(["other", ...order.map(categoryKey), ...Object.values(labels).map(categoryKey)]);
    expect(new Set(list)).toEqual(client);
    list.forEach((k) => expect(isBuiltInCategoryName(k, opts)).toBe(true));
  });

  test("App: create (Undo's re-create) refuses a built-in name before any call; the Category sheet gets the same check", () => {
    const create = APP.slice(APP.indexOf("const createCategory = async"), APP.indexOf("const submitCategorySheet = async"));
    const check = "if (isBuiltInName(trimmed)) { setCategoryError(BUILT_IN_CATEGORY_LINE); return; }";
    expect(create.indexOf(check)).toBeGreaterThan(-1);
    expect(create.indexOf(check)).toBeLessThan(create.indexOf("canReach()"));
    expect(create.indexOf(check)).toBeLessThan(create.indexOf("createHouseholdCategory("));
    // the sheet (create and rename) checks before it calls onSubmit: components/CategorySheet.test.js
    expect(APP).toContain("isBuiltIn={isBuiltInName}\n          builtInLine={BUILT_IN_CATEGORY_LINE}");
    expect(APP).toContain("isBuiltInCategoryName(n, { standard: CATEGORY_ORDER, labels: CATEGORY_LABEL })");
  });

  test("typed onto an item: every built-in's raw name and its label, any case or spacing, files under the raw name (Dan 2026-12-19)", () => {
    for (const raw of order) {
      const label = labels[raw] || raw;
      [raw, raw.toLowerCase(), raw.toUpperCase(), `  ${raw}  `, label, label.toLowerCase(), ` ${label.toUpperCase()}\t`]
        .forEach((n) => expect(typedCategoryName(n, opts)).toBe(raw));
    }
    ["Other", "other", "OTHER", "  oThEr "].forEach((n) => expect(typedCategoryName(n, opts)).toBe("Other"));
    expect(typedCategoryName("Bakery & Bread", opts)).toBe("Bakery");
    expect(typedCategoryName("  bakery & BREAD ", opts)).toBe("Bakery");
    expect(typedCategoryName("dairy", opts)).toBe("Dairy");
  });

  test("typed onto an item: a household's own name passes through, trimmed, its case kept; empty is null", () => {
    expect(typedCategoryName("Breads", opts)).toBe("Breads");
    expect(typedCategoryName("Bread & Desserts", opts)).toBe("Bread & Desserts");
    expect(typedCategoryName("  Pet Supplies ", opts)).toBe("Pet Supplies");
    expect(typedCategoryName("bakery and bread", opts)).toBe("bakery and bread");
    expect(typedCategoryName("Bakery  &  Bread", opts)).toBe("Bakery  &  Bread");   // inner spaces count, as 101's lower(btrim(…))
    ["", "   ", null, undefined].forEach((n) => expect(typedCategoryName(n, opts)).toBeNull());
  });

  test("builtInCategoryFor and isBuiltInCategoryName agree on every name the tests use", () => {
    ["Bakery & Bread", "dairy", "OTHER", "Breads", "Bread & Desserts", "Frozen", ""].forEach((n) =>
      expect(builtInCategoryFor(n, opts) !== null).toBe(isBuiltInCategoryName(n, opts)));
  });

  test("MealSheet: every item it makes goes through typedCategory — the typed field, a tapped aisle, Galley / import / gift drafts", () => {
    expect(APP).toContain("const typedCategory = (name) => typedCategoryName(name, { standard: CATEGORY_ORDER, labels: CATEGORY_LABEL });");
    const sheet = APP.slice(APP.indexOf("export function MealSheet("), APP.indexOf("export function MealSheet(") + 60000);
    expect(sheet).toContain("const createItem = (itemName, category) => onCreateCatalogItem(itemName, typedCategory(category));");
    expect(sheet).toContain("const item = await createItem(trimmedQuery, rawCategory);");
    expect(sheet).toContain("const item = await createItem(ing.name, ing.category);");
    expect(sheet).toContain("const newCat = typedCategory(typed);");   // the Category sheet's typed name (2026-12-20)
    // the only call of the prop is createItem's
    expect((sheet.match(/onCreateCatalogItem\(/g) || []).length).toBe(1);
  });

  test("the server's refusal reads the same line, and the line never carries a name", () => {
    expect(categoryWriteError({ code: "22023", message: "that is a built-in category" }, "rename")).toBe(BUILT_IN_CATEGORY_LINE);
    expect(BUILT_IN_CATEGORY_LINE).toBe("That's one of the built-in categories.");
  });
});

// New category polish (Dan 2026-12-19, prompt 105e71c): the red line clears as the field changes; a name already there,
// ignoring case and spaces, shows a calm "{stored name} already exists." under the field and creates nothing.
describe("New category: already exists, and the error line clears", () => {
  const own = ["Boat Stores", "Bread & Desserts", "Kids' Snacks"];
  test("a name already there, ignoring case and spaces, finds the STORED name", () => {
    expect(existingCategoryFor("boat stores", own)).toBe("Boat Stores");
    expect(existingCategoryFor("  BOAT   stores ", own)).toBe("Boat Stores");
    expect(existingCategoryFor("bread & DESSERTS", own)).toBe("Bread & Desserts");
    expect(existingCategoryFor("kids' snacks", own)).toBe("Kids' Snacks");
  });
  test("a different name isn't one: one letter off, or the spaces removed; empty is null", () => {
    expect(existingCategoryFor("Boat Store", own)).toBeNull();
    expect(existingCategoryFor("BoatStores", own)).toBeNull();
    expect(existingCategoryFor("Bread", own)).toBeNull();
    expect(existingCategoryFor("   ", own)).toBeNull();
    expect(existingCategoryFor("Boat Stores", [])).toBeNull();
    expect(categoryMatchKey("  Boat \t Stores ")).toBe("boat stores");
  });
  test("the line is fixed text apart from the name", () => {
    expect(CATEGORY_EXISTS_TAIL).toBe(" already exists.");
  });
  // 2026-12-20 (prompt 11922e9): Create and Rename are the Category sheet; its checks, line and clearing are tested on the
  // component (components/CategorySheet.test.js). App gives it the household's names to compare against.
  test("App: the Category sheet compares against the household's whole list (raw names)", () => {
    expect(APP).toContain("names={categories.map((c) => c.rawName)}");
  });
});
