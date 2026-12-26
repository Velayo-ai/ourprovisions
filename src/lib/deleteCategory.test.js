/* eslint-disable testing-library/no-node-access, testing-library/no-container --
   the select's options are read as raw DOM (count, text, selected). */
import { render } from "@testing-library/react";
import { CategorySelect } from "../components/CategorySelect";
import { defaultMoveTarget, deleteCategoryLabel, categoryCountText, categoryDeletePlan, renameInSet } from "./deleteCategory";

// Manage Categories → Delete never deletes items (2026-11-05). CATEGORY_ORDER is read from App.js
// itself, so the preselect is tested against the list that ships.
const fs = require("fs");
const path = require("path");
const APP = fs.readFileSync(path.join(__dirname, "..", "App.js"), "utf8");
const CATEGORY_ORDER = JSON.parse(`[${APP.match(/const CATEGORY_ORDER = \[([^\]]*)\]/)[1]}]`);

const cat = (rawName) => ({ rawName, name: rawName, items: [] });
const CATS = [...CATEGORY_ORDER.map(cat), cat("Snacks"), cat("Party")];

describe("the move picker: required, preselected, no delete-all", () => {
  test("Pantry is today's default", () => {
    expect(CATEGORY_ORDER).toContain("Pantry");
    expect(defaultMoveTarget(CATS, "Snacks", CATEGORY_ORDER)).toBe("Pantry");
  });

  test("if Pantry leaves CATEGORY_ORDER, the first standard category is the default", () => {
    const order = CATEGORY_ORDER.filter((c) => c !== "Pantry");
    expect(defaultMoveTarget(order.map(cat).concat(cat("Snacks")), "Snacks", order)).toBe(order[0]);
  });

  test("never the category being deleted; a standard one first, then whatever is left", () => {
    expect(defaultMoveTarget([cat("Dairy"), cat("Pantry"), cat("Snacks")], "Snacks", CATEGORY_ORDER)).toBe("Pantry");
    expect(defaultMoveTarget([cat("Dairy"), cat("Snacks")], "Snacks", CATEGORY_ORDER)).toBe("Dairy");
    expect(defaultMoveTarget([cat("Snacks"), cat("Party")], "Snacks", CATEGORY_ORDER)).toBe("Party");
    expect(defaultMoveTarget([cat("Snacks")], "Snacks", CATEGORY_ORDER)).toBe("");
  });

  test("rendered with items: the preselect shows, and there is no empty or delete-all option", () => {
    const targets = CATS.filter((c) => c.rawName !== "Snacks");
    const { container } = render(
      <CategorySelect categories={targets} value={defaultMoveTarget(CATS, "Snacks", CATEGORY_ORDER)} onChange={() => {}} />
    );
    const select = container.querySelector("select");
    const options = [...select.options];
    expect(options).toHaveLength(targets.length);
    expect(options.some((o) => o.value === "")).toBe(false);
    expect(options.some((o) => /delete all/i.test(o.textContent))).toBe(false);
    expect(select.options[select.selectedIndex].textContent).toBe("Pantry");
    // And the old placeholder is gone from the app.
    expect(APP).not.toContain("delete all items too");
  });

  test("a placeholder, when a caller passes one, is still the empty option (other pickers unchanged)", () => {
    const { container } = render(<CategorySelect categories={CATS} value="" onChange={() => {}} placeholder="— select category —" />);
    expect(container.querySelector("select").options[0].value).toBe("");
    expect(container.querySelector("select").options).toHaveLength(CATS.length + 1);
  });
});

describe("the button only moves and deletes", () => {
  test("labels", () => {
    expect(deleteCategoryLabel(2)).toBe("Move & Delete Category");
    expect(deleteCategoryLabel(0)).toBe("Delete Category");
    expect(categoryCountText(0)).toBe("0 items");
    expect(categoryCountText(1)).toBe("1 item");
    expect(categoryCountText(12)).toBe("12 items");
  });

  test("plans: items need a target or nothing happens; no items deletes directly", () => {
    expect(categoryDeletePlan(2, "Produce")).toBe("move");
    expect(categoryDeletePlan(2, null)).toBe("refuse");
    expect(categoryDeletePlan(2, "")).toBe("refuse");
    expect(categoryDeletePlan(0, null)).toBe("delete");
  });
});

describe("App wiring", () => {
  test("deleteCategory runs the plan, then the server's delete (migration 100); no item-deleting branch", () => {
    const body = APP.slice(APP.indexOf("const deleteCategory = async"), APP.indexOf("const openBudgetModal"));
    expect(body).toContain('if (categoryDeletePlan(itemCount, moveTo) === "refuse") return;');
    expect(body).toContain("await deleteHouseholdCategory(rawName, itemCount > 0 ? moveTo : null)");
    expect(body).not.toMatch(/await deleteItem\(/);
    expect(body).not.toMatch(/from\("catalog_items"\)/);   // the server moves the items, never the client
  });

  test("an empty category's trash deletes at once with an Undo toast (fixed text); one with items opens the confirm", () => {
    const body = APP.slice(APP.indexOf("const deleteEmptyCategory = async"), APP.indexOf("const openBudgetModal"));
    expect(body).toContain("await deleteHouseholdCategory(rawName, null)");
    expect(body).toContain('showToast(CATEGORY_COPY.deleted, { label: "Undo", onClick: async () => { const back = await createCategory(rawName); if (back && price) keepCategoryPrice(rawName, price); } }, { ms: 6000 });');
    expect(APP).toContain("if (n === 0) { deleteEmptyCategory(cat.rawName); return; }");
  });

  test("standard categories are not listed and nothing says so (Dan, 2026-11-10); nothing names a category in a form", () => {
    expect(APP).not.toContain("Standard categories can't be renamed or deleted.");
    expect(APP).not.toContain("can’t be deleted — only categories you’ve created");
    expect(APP).not.toContain("can't be renamed — only categories you've created");
    // The rows are text: a category name never sits in an aria-label or an <option> value.
    expect(APP).toContain('aria-label="Rename this category"');   // the row itself: tap to edit (no pencil)
    expect(APP).toContain('aria-label="Delete this category"');
    expect(APP).not.toContain("M4 20h4l10.5-10.5");                // the pencil icon is gone
  });

  test("no factory reset under Categories (Dan, 2026-11-10): household factory reset belongs in its own designed flow", () => {
    expect(APP).not.toContain("Restore default categories");
    expect(APP).not.toContain("handleResetCategories");
    expect(APP).not.toContain("Danger Zone");
  });

  test("both delete confirmations sit after the View & organize sheet in the tree and one layer above it (2026-11-11)", () => {
    const manage = APP.indexOf("{browseFilterOpen && (");
    const askConfirm = APP.indexOf("{ASK_ENABLED && deleteAskId && (() =>");
    const catConfirm = APP.indexOf("{deletingCategory && (");
    expect(manage).toBeGreaterThan(0);
    expect(askConfirm).toBeGreaterThan(manage);
    expect(catConfirm).toBeGreaterThan(askConfirm);
    // Topmost (2026-11-14): above the sheet's own layer, whatever that is, and below the full-screen Ask screen.
    const sheetZ = Number(APP.slice(manage).match(/className="modal-overlay" onClick=\{closeOrganize\} style=\{\{ zIndex: (\d+)/)[1]);
    const zOf = (from) => Number(APP.slice(from, from + 400).match(/className="modal-overlay" style=\{\{ zIndex: (\d+) \}\}/)[1]);
    expect(zOf(askConfirm)).toBeGreaterThan(sheetZ);
    expect(zOf(catConfirm)).toBeGreaterThan(sheetZ);
    expect(zOf(askConfirm)).toBeLessThan(2000);            // .ask-editor's z-index
  });

  test("one confirmation at a time: opening either delete confirm closes the other (2026-11-14)", () => {
    const trash = APP.slice(APP.indexOf('aria-label="Delete this category"'), APP.indexOf('aria-label="Delete this category"') + 900);
    expect(trash).toContain("setDeleteAskId(null);");
    expect(trash.indexOf("setDeleteAskId(null);")).toBeLessThan(trash.indexOf("setDeletingCategory({ rawName: cat.rawName, name: cat.name, itemCount: n });"));
    expect(APP).toContain("onClick={() => { setDeletingCategory(null); setDeleteAskFailed(false); setDeleteAskId(row.id); }}");
    // Each confirm is one piece of state (an id / one object), so a second tap of the same kind replaces, never stacks.
    expect(APP.match(/\{ASK_ENABLED && deleteAskId && \(\(\) =>/g)).toHaveLength(1);
    expect(APP.match(/\{deletingCategory && \(/g)).toHaveLength(1);
  });

  test("no prune: an empty category is saved (migration 100), so nothing lets it go on open (SPEC_household_categories H2)", () => {
    expect(APP).not.toContain("catalogForPruneRef");
    expect(APP).not.toContain("setHouseholdCategories");
    expect(APP).not.toMatch(/aria-label=\{`(Rename|Delete) \$\{cat\./);
  });
});

// The flag-off walk (2026-11-14): renaming a created category left its old name in householdCategories,
// a stale "0 items" row in View & organize until the next open's prune.
describe("rename leaves no stale name", () => {
  test("renameInSet swaps the old name for the new one; a set without it is returned as is", () => {
    const s = new Set(["Snacks", "Flagoff Cat"]);
    expect([...renameInSet(s, "Flagoff Cat", "Flagoff Renamed")]).toEqual(["Snacks", "Flagoff Renamed"]);
    expect(s.has("Flagoff Cat")).toBe(true);                        // not mutated
    expect(renameInSet(s, "Nope", "X")).toBe(s);
  });
  test("App's rename (the Category sheet's Save) is one server call (D5), then renames the name in the Browse filter", () => {
    const body = APP.slice(APP.indexOf("const submitCategorySheet = async"), APP.indexOf("const deleteCategory = async"));
    expect(body).toContain("await renameHouseholdCategory(sheet.oldName, name)");
    expect(body).toContain("setSelectedCategories(prev => renameInSet(prev, sheet.oldName, name));");
    expect(body).not.toMatch(/from\("catalog_items"\)/);   // no client loop, no copy-and-hide of seed items
  });
});
