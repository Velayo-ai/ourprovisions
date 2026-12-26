// A household's categories (SPEC_household_categories, migration 100; Dan 2026-12-17). Pure, so it is tested here and
// App and the hook only wire it.
//
// THE ONE LIST (H2): the standard set in CATEGORY_ORDER (always, even with no item in it — a household with no Bakery
// item can still file one there), the built-in Other with one add, then the household's own categories A to Z
// ignoring case: the names saved in household_categories, plus any custom category still found on a live item (a
// safety net: after 100's backfill and its trigger it adds nothing). Every surface that lists categories reads it —
// the rail and View & filter's Aisles, Your categories, Add to our list's aisles (an empty one is the faded aisle),
// New item's pills, Edit item's picker, the delete confirm's "move to" picker and the quick-add chooser.
// Each entry: { name: title(rawName), rawName, items: [{ name }] A–Z }.

// A category's key: what the table's unique index compares (lower(btrim(name))).
export const categoryKey = (name) => String(name ?? "").trim().toLowerCase();
// A NEW category that's already there (Dan 2026-12-19): the same name ignoring case and spaces — surrounding spaces and
// runs of spaces inside ("boat  stores" is "Boat Stores"); a little stricter than the index, which keeps inner spaces.
export const categoryMatchKey = (name) => categoryKey(name).replace(/\s+/g, " ");
// The stored name a new category's name matches among `names` (the household's list), or null.
export function existingCategoryFor(name, names) {
  const k = categoryMatchKey(name);
  if (!k) return null;
  return (names || []).find((n) => categoryMatchKey(n) === k) ?? null;
}
// "{stored name} already exists." — fixed text apart from the name, which the line shows as visible text only (never
// in an aria-label). The calm line under New category's field; nothing is created.
export const CATEGORY_EXISTS_TAIL = " already exists.";

// "A to Z, ignoring case" (H2): case only breaks a tie, so the order never depends on the order items were added.
export const compareCategoryNames = (a, b) =>
  a.localeCompare(b, undefined, { sensitivity: "base" }) || (a < b ? -1 : a > b ? 1 : 0);

// catalogMap: { [itemName]: { category, … } } (hidden and deleted items are already out of it).
// saved: the household's saved names (strings). standard: CATEGORY_ORDER. withOther: one add's built-in Other.
// displayToRaw: a legacy emoji-named category ("🥦 Produce") → its raw name. title: rawName → the display name.
export function buildCategoryList({ catalogMap, saved = [], standard, withOther = false, displayToRaw = {}, title = (raw) => raw }) {
  const std = withOther ? [...standard, "Other"] : [...standard];
  const stdKeys = new Set(std.map(categoryKey));
  const byRaw = new Map();
  Object.values(catalogMap || {}).forEach((item) => {
    let cat = item.category || "Household";
    if (displayToRaw[cat]) cat = displayToRaw[cat];
    if (!byRaw.has(cat)) byRaw.set(cat, []);
    byRaw.get(cat).push({ name: item.name });
  });
  const entry = (raw) => ({
    name: title(raw),
    rawName: raw,
    items: (byRaw.get(raw) || []).slice().sort((a, b) => a.name.localeCompare(b.name)),
  });
  const own = new Set();
  (saved || []).forEach((n) => { if (n && !stdKeys.has(categoryKey(n))) own.add(n); });
  byRaw.forEach((_, raw) => { if (!std.includes(raw)) own.add(raw); });
  return [...std.map(entry), ...[...own].sort(compareCategoryNames).map(entry)];
}

// The saved names this phone shows: the server's list, plus creates still in flight, minus deletes still in flight —
// so a poll that lands mid-write never flickers a name away (or back).
export function mergeSavedCategories(server, { adding = [], removing = [] } = {}) {
  const gone = new Set(removing.map(categoryKey));
  const out = [];
  const seen = new Set();
  [...(server || []), ...adding].forEach((n) => {
    const k = categoryKey(n);
    if (!k || gone.has(k) || seen.has(k)) return;
    seen.add(k);
    out.push(n);
  });
  return out;
}

// This phone's view of the saved names, between the server and its own writes (the hook keeps one per household).
// A create shows at once (beginAdd) and goes again if the call fails (endAdd); a delete hides at once and comes back
// if refused. Every write moves `seq` on, and a poll read that started before (readStarted → applyRead) is dropped,
// so a read that raced a write never undoes it on screen.
export function createSavedCategoriesStore() {
  let server = [];
  let adding = [];
  let removing = [];
  let prices = {};   // categoryKey → what the household says one item costs (migration 107); only the ones set
  let seq = 0;
  const dropOne = (list, name) => { const i = list.indexOf(name); return i < 0 ? list : list.filter((_, j) => j !== i); };
  return {
    shown: () => mergeSavedCategories(server, { adding, removing }),
    prices: () => prices,
    readStarted: () => seq,
    // rows: names, or { name, typical_price }. true when the shown list or a price changed
    applyRead(rows, startedAt) {
      if (startedAt !== seq) return false;
      const next = [], nextPrices = {};
      (rows || []).forEach((r) => {
        const name = typeof r === "string" ? r : r?.name;
        if (!name) return;
        next.push(name);
        if (Number(r.typical_price) > 0) nextPrices[categoryKey(name)] = Number(r.typical_price);
      });
      const keys = Object.keys(nextPrices);
      const samePrices = keys.length === Object.keys(prices).length && keys.every((k) => prices[k] === nextPrices[k]);
      if (samePrices && next.length === server.length && next.every((n, i) => n === server[i])) return false;
      server = next;
      if (!samePrices) prices = nextPrices;
      return true;
    },
    // the server kept (or, null, cleared) a category's price
    priced(name, price) { seq += 1; const { [categoryKey(name)]: _, ...rest } = prices; prices = price > 0 ? { ...rest, [categoryKey(name)]: Number(price) } : rest; },
    beginAdd(name) { seq += 1; adding = [...adding, name]; removing = removing.filter((n) => categoryKey(n) !== categoryKey(name)); },
    endAdd(name, r) {
      seq += 1;
      adding = dropOne(adding, name);
      if (r && r.ok && r.value && !server.some((n) => categoryKey(n) === categoryKey(r.value))) server = [...server, r.value];
    },
    beginRemove(name) { seq += 1; removing = [...removing, name]; },
    endRemove(name, r) {
      seq += 1;
      removing = dropOne(removing, name);
      if (r && r.ok) { server = server.filter((n) => categoryKey(n) !== categoryKey(name)); this.priced(name, null); }
    },
    renamed(oldName, newName) {
      const price = prices[categoryKey(oldName)];
      seq += 1; server = server.map((n) => (categoryKey(n) === categoryKey(oldName) ? newName : n));
      this.priced(oldName, null); this.priced(newName, price);
    },
    reset() { seq += 1; server = []; adding = []; removing = []; prices = {}; },
  };
}

// A built-in's name (Dan 2026-12-18, migration 101): a household's own category can't take any built-in's raw name
// or its on-screen label ("Bakery & Bread" for Bakery), ignoring case and surrounding spaces, nor "Other" (refused
// whether or not one add is on, as the server does). standard: CATEGORY_ORDER; labels: raw → on-screen label
// (App's CATEGORY_LABEL). The same set as is_standard_category's in 101 (householdCategories.test.js pins the two).
// The client checks first, so a refused name never flashes into the list and the line shows even off grid.
export function isBuiltInCategoryName(name, opts) {
  return builtInCategoryFor(name, opts) !== null;
}

// The built-in a name means, as its raw name ("bakery & bread" → "Bakery", " DAIRY " → "Dairy", "OTHER" → "Other"),
// or null when it isn't one. Same set and same key (trim + lower, as 101's lower(btrim(…))) as isBuiltInCategoryName.
export function builtInCategoryFor(name, { standard = [], labels = {} } = {}) {
  const k = categoryKey(name);
  if (!k) return null;
  if (k === "other") return "Other";
  return standard.find((raw) => categoryKey(raw) === k || (labels[raw] != null && categoryKey(labels[raw]) === k)) ?? null;
}

// A category TYPED onto an item (Dan 2026-12-19: MealSheet's "Name the new category", a Galley or import draft's
// category): a built-in's raw name or label, in any case, files under the built-in's raw name, so the item lands in
// that aisle and never shows as an aisle of its own ("Bakery & Bread" beside Bakery). A household's own name passes
// through trimmed and otherwise as typed ("Breads", "Bread & Desserts"). Empty → null (the caller's default stands).
export function typedCategoryName(name, opts) {
  const s = String(name ?? "").trim();
  if (!s) return null;
  return builtInCategoryFor(s, opts) ?? s;
}

// A refused write, said plainly. The server's 22023 reasons (migration 100) become the sheet's error line; the name
// is never in it (category names are household data).
export const BUILT_IN_CATEGORY_LINE = "That's one of the built-in categories.";
export function categoryWriteError(error, verb) {
  const msg = String(error?.message || "");
  if (/already exists/i.test(msg)) return "There's already a category with that name.";
  if (/built-in/i.test(msg)) return BUILT_IN_CATEGORY_LINE;
  if (/1 to 40/i.test(msg)) return "A category name is 1 to 40 characters.";
  if (/somewhere to move/i.test(msg)) return "It has items in it now. Delete it again to choose where they go.";
  if (/not found/i.test(msg)) return "That category is already gone.";
  if (error?.code === "42501") return `Could not ${verb} the category: you're not a member of this place.`;
  return `Could not ${verb} the category. Try again.`;
}

// The three writes (migration 100's RPCs). Each returns { ok, value, error }.
export async function createCategoryRpc(db, householdId, name) {
  const { data, error } = await db.rpc("create_household_category", { p_household_id: householdId, p_name: name });
  return error ? { ok: false, value: null, error } : { ok: true, value: data, error: null };
}
export async function renameCategoryRpc(db, householdId, oldName, newName) {
  const { data, error } = await db.rpc("rename_household_category", { p_household_id: householdId, p_old: oldName, p_new: newName });
  return error ? { ok: false, value: null, error } : { ok: true, value: data, error: null };
}
export async function deleteCategoryRpc(db, householdId, name, moveTo) {
  const { data, error } = await db.rpc("delete_household_category", { p_household_id: householdId, p_name: name, p_move_to: moveTo || null });
  return error ? { ok: false, value: null, error } : { ok: true, value: data, error: null };
}
// Migration 107: what one item of a household's own category typically costs, in dollars; null clears it.
export async function setCategoryPriceRpc(db, householdId, name, price) {
  const { data, error } = await db.rpc("set_household_category_price", { p_household_id: householdId, p_name: name, p_price: price });
  return error ? { ok: false, value: null, error } : { ok: true, value: data == null ? null : Number(data), error: null };
}
// The household's categories, with their prices where the database has them. { rows, priced, error }. One without 107 refuses
// the whole read (42703, no such column): it is read again by name alone, and the price field isn't offered.
export async function readCategories(db, householdId, withPrices = true) {
  const { data, error } = await db.from("household_categories").select(withPrices ? "name, typical_price" : "name").eq("household_id", householdId);
  if (error && error.code === "42703" && withPrices) return readCategories(db, householdId, false);
  return { rows: data || [], priced: withPrices, error };
}

// The empty-delete toast and the empty row's link: fixed text, never the category's name (telemetry / privacy).
export const CATEGORY_COPY = {
  deleted: "Category deleted",
  addItem: "+ Add item",
  addItemLabel: "Add an item to this category",
};
