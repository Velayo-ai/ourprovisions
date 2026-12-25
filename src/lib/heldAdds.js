// src/lib/heldAdds.js — adds that wait for a Wrap up to land (SPEC_one_wrap_up U6, U14; 2026-12-24).
//
// Until a Wrap up lands, the finished rows are still on the server. An add of one of them would land on the old row and
// go (or be hidden) with the finished trip, so it waits on this phone, then goes once. An add of anything else is sent
// straight away, as ever. A meal waits as a whole when any of its items is in the finished trip.
//
// Entries sit beside the queued Ask landings (lib/askQueue) and use the same overlay, the same synthetic check keys and
// the same place in the flush (planFlushStep), so a check of a held item waits for it and moves to the real row after.
//   { kind: "add",  runId, ids: [cid], items: [{ id, name, category, qty }], tapAt, price?, source?, door? }
//   { kind: "meal", runId, mealId, name, servings, include: [cid], ids, items, tapAt }
//   sent — written just BEFORE the one send: the server can't recognise a repeat, so it is never sent again.
// Stored under their own key (HELD_PREFIX): a build from before this never reads them.
import { heldKey, defaultStorage } from "./checkQueue";

const isStr = (x) => typeof x === "string" && x.length > 0;

export function cleanHeld(e) {
  if (!e || (e.kind !== "add" && e.kind !== "meal") || !isStr(e.runId) || !isStr(e.tapAt) || Number.isNaN(Date.parse(e.tapAt))) return null;
  const items = (Array.isArray(e.items) ? e.items : []).filter((it) => it && isStr(it.id) && isStr(it.name) && Number.isInteger(it.qty) && it.qty !== 0)
    .map((it) => ({ id: it.id, name: it.name, category: isStr(it.category) ? it.category : null, qty: it.qty }));
  if (!items.length || (e.kind === "add" && items.length !== 1) || (e.kind === "meal" && !isStr(e.mealId))) return null;
  return {
    kind: e.kind, runId: e.runId, tapAt: e.tapAt, ids: items.map((it) => it.id), items, sent: e.sent === true, landed: e.landed === true,
    ...(e.kind === "meal" ? { mealId: e.mealId, name: isStr(e.name) ? e.name : null, servings: Number(e.servings) || 1, include: (Array.isArray(e.include) ? e.include : []).filter(isStr) }
      : { ...(e.price > 0 ? { price: e.price } : {}), ...(isStr(e.source) ? { source: e.source } : {}), ...(isStr(e.door) ? { door: e.door } : {}) }),
  };
}

export function readHeldAdds(clerkId, householdId, store = defaultStorage()) {
  if (!store || !clerkId || !householdId) return [];
  try {
    const a = JSON.parse(store.getItem(heldKey(clerkId, householdId)) || "[]");
    return Array.isArray(a) ? a.map(cleanHeld).filter(Boolean) : [];
  } catch (e) { return []; }
}
export function writeHeldAdds(clerkId, householdId, list, store = defaultStorage()) {
  if (!store || !clerkId || !householdId) return;
  try {
    if (!list || list.length === 0) store.removeItem(heldKey(clerkId, householdId));
    else store.setItem(heldKey(clerkId, householdId), JSON.stringify(list.map(cleanHeld).filter(Boolean)));
  } catch (e) { /* storage unavailable: held in memory for this session */ }
}

// Does an add of this item wait? It is in the trip a Wrap up is finishing, or an earlier add of it already waits.
export function holdsAdd(over, list, cid) {
  if (!over) return false;
  return over.cids.has(cid) || (list || []).some((e) => e.kind && !e.landed && e.ids.includes(cid));
}

// A + or − on an item that waits: taps add up in its one entry; back to nothing, the entry goes. A − with no add of its
// own (the item came with a held meal) waits as −1 after the meal. → { list, dropped: runId | null }
export function putHeldAdd(list, { item, delta, tapAt, runId, price = null, source = null, door = null }) {
  const at = (list || []).findIndex((e) => e.kind === "add" && !e.sent && e.ids[0] === item.id);
  const was = at >= 0 ? list[at] : null;
  const qty = (was ? was.items[0].qty : 0) + delta;
  if (!was && delta < 0 && !(list || []).some((e) => e.kind === "meal" && !e.landed && e.ids.includes(item.id))) return { list, dropped: null };
  if (qty === 0) return was ? { list: list.filter((_, i) => i !== at), dropped: was.runId } : { list, dropped: null };
  const next = cleanHeld({
    kind: "add", runId: was ? was.runId : runId, tapAt: was && delta < 0 ? was.tapAt : tapAt,
    items: [{ id: item.id, name: item.name, category: item.category, qty }], price: price || was?.price, source: source || was?.source, door: door || was?.door,
  });
  return { list: was ? list.map((e, i) => (i === at ? next : e)) : [...(list || []), next], dropped: null };
}

// What add_meal_to_list will put on the list: every ingredient not on hand, plus the on-hand ones included this time.
export function mealItems(ingredients, servings, include) {
  const inc = new Set(include || []);
  return (ingredients || []).filter((g) => g && g.catalog_item_id && g.catalog_items?.name && (!g.on_hand || inc.has(g.catalog_item_id)))
    .map((g) => ({ id: g.catalog_item_id, name: g.catalog_items.name, category: g.catalog_items.category || null, qty: Math.max(1, Math.round(Number(g.quantity_per_serving) * servings) || 1) }));
}

export const heldName = (e) => (e.kind === "meal" ? e.name || "that meal" : e.items[0].name);
// The one send: the same RPCs a plain add uses.
export function sendHeld(db, householdId, e) {
  return e.kind === "meal"
    ? db.rpc("add_meal_to_list", { p_meal_id: e.mealId, p_servings: e.servings, p_cycle_id: null, p_include_on_hand_ids: e.include })
    : db.rpc("adjust_list_item_quantity", { p_household_id: householdId, p_catalog_item_id: e.ids[0], p_delta: e.items[0].qty, p_price_per_unit: e.items[0].qty > 0 && e.price > 0 ? e.price : null });
}

// A held item checked before its add landed: the server stamps the new row with the time it landed, later than that tap,
// and a check older than the row's stamp is ignored (088). So the check moves to just after the stamp.
export function restampAfter(entries, stamps) {
  const next = { ...entries };
  Object.entries(stamps || {}).forEach(([id, at]) => {
    if (next[id] && at && Date.parse(next[id].tapAt) <= Date.parse(at)) next[id] = { ...next[id], tapAt: new Date(Date.parse(at) + 1).toISOString() };
  });
  return next;
}
