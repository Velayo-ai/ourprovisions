// Every item counts (SPEC_category_estimates, Dan 2026-12-25): the price an item has for the estimate, and where it came
// from. Pure. The List's line, the add sheet's, the Budget sheet and calm Home all read it, so they always agree.

// What one item of a category typically costs, in whole dollars, the same for every household. Approved by Dan 2026-12-25
// (sources in the spec, section 1). Review it once a year. Keyed by the built-in's raw name; Other also covers a
// household's own category.
export const TYPICAL_PRICES = Object.freeze({
  "Produce": 3,
  "Meat & Seafood": 8,
  "Dairy": 4,
  "Pantry": 4,
  "Bakery": 4,
  "Beverages": 5,
  "Household": 7,
  "Other": 4,
});

// builtIn: the built-in's raw name (App's builtInOf, which knows every spelling), or null for anything else.
export const typicalPrice = (builtIn) =>
  (Object.prototype.hasOwnProperty.call(TYPICAL_PRICES, builtIn) ? TYPICAL_PRICES[builtIn] : TYPICAL_PRICES.Other);

const priced = (v) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : null; };

// The family's own price for a row, or null.
//   rowPrice  the row's price_per_unit;  hint  its catalog item's price_hint
//   told      what was typed on this phone, if anything;  onScreen  the hook's price for the name: equal to told from the
//             moment it is saved, before the next read brings the row back with it
// An event's row is its own list's: its price, else the catalog's (as record_trip counts), then what this phone was told.
export function ownPrice({ rowPrice = null, hint = null, told = null, onScreen = null, onEvent = false } = {}) {
  if (!onEvent && told != null && onScreen === told) return told;
  if (rowPrice != null) return rowPrice;
  return onEvent && hint != null ? null : told;
}

// estimatePrice({ own, hint, hintIsOurs, builtIn, categoryPrice }) → { price, kind, shown }, first match wins:
//   "own"      the price the family set for it
//   "catalog"  the catalog item's price_hint
//   "typical"  its category's typical price, the household's figure for its own category (categoryPrice, G6) or the table's:
//              a guess, never shown on an item
// shown: whether the item's row may say it. The family's own price, or a hint on the household's own item (New item saves
// its price there); a shared item's hint is a guess. A price of 0 counts as none: Edit item saves 0 for an empty field.
export function estimatePrice({ own = null, hint = null, hintIsOurs = false, builtIn = null, categoryPrice = null } = {}) {
  const o = priced(own);
  if (o !== null) return { price: o, kind: "own", shown: true };
  const h = priced(hint);
  if (h !== null) return { price: h, kind: "catalog", shown: !!hintIsOurs };
  return { price: priced(categoryPrice) ?? typicalPrice(builtIn), kind: "typical", shown: false };
}

// The estimate as it is said, in dollars: whole when any item in it is a typical price, so every place that compares it
// with the goal agrees with the figure on screen.
export const estimateTotal = (total, guessed) => (guessed > 0 ? Math.round(Number(total) || 0) : Number(total) || 0);
