// "Price for one" on New item and Edit item (SPEC_category_estimates G7, G8, Dan 2026-12-25). Pure. The field holds what the
// family typed and nothing else: our own price is drawn over an empty field in grey, so it can't be saved as theirs.
import { estimatePrice } from "./estimate";

export const OURS_LINE = "Our best guess. Type yours to change it.";

const toCents = (dollars) => { const c = Math.round((Number(dollars) || 0) * 100); return c > 0 ? c : null; };

// Cents entry, as every price field: the digits typed are cents (450 reads "4.50"). Nothing, or only zeros, is no price.
export const typedCents = (text) => { const n = parseInt(String(text ?? "").replace(/\D/g, ""), 10); return n > 0 ? n : null; };
export const centsText = (cents) => (cents > 0 ? (cents / 100).toFixed(2) : "");

// The two prices an item has, in cents: theirs (what the field starts with, or null) and ours (the grey one).
//   item  { hint, builtIn, categoryPrice }, as lib/estimate reads them;  own  the family's price for it, if any
// hintIsOurs: the item is the household's own, so a hint on it is their price, not our guess.
export function formPrices({ own = null, hint = null, hintIsOurs = false, builtIn = null, categoryPrice = null } = {}) {
  const now = estimatePrice({ own, hint, builtIn, categoryPrice });
  const theirs = now.kind === "own" || (hintIsOurs && now.kind === "catalog");
  const ours = estimatePrice({ own: null, hint: hintIsOurs ? null : hint, builtIn, categoryPrice });
  return { had: theirs ? toCents(now.price) : null, ours: toCents(ours.price) };
}

// What New item saves with the item, in dollars: only what was typed. undefined: no price goes with it.
export const newItemPrice = (cents) => (cents > 0 ? cents / 100 : undefined);
// What Edit item saves, in dollars: undefined = nothing is written (untouched, so an item on our price stays on it); 0 =
// their price was cleared (0 counts as none, lib/estimate).
export function editItemPrice({ had = null, cents = null } = {}) {
  if ((cents || null) === (had || null)) return undefined;
  return cents > 0 ? cents / 100 : 0;
}
