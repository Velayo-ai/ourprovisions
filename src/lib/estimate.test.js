import { TYPICAL_PRICES, typicalPrice, ownPrice, estimatePrice, estimateTotal } from "./estimate";

test("the table Dan approved (2026-12-25), whole dollars", () => {
  expect(TYPICAL_PRICES).toEqual({ "Produce": 3, "Meat & Seafood": 8, "Dairy": 4, "Pantry": 4, "Bakery": 4, "Beverages": 5, "Household": 7, "Other": 4 });
});

describe("which price an item uses: first match wins", () => {
  const all = { own: 14, hint: 9, builtIn: "Meat & Seafood" };
  test("the family's own, shown", () => expect(estimatePrice(all)).toEqual({ price: 14, kind: "own", shown: true }));
  test("else the catalog's: a shared item's is a guess, not shown", () => {
    expect(estimatePrice({ ...all, own: null })).toEqual({ price: 9, kind: "catalog", shown: false });
  });
  test("…on the household's own item it is their price, shown", () => {
    expect(estimatePrice({ ...all, own: null, hintIsOurs: true })).toEqual({ price: 9, kind: "catalog", shown: true });
  });
  test("else its category's typical price, never shown", () => {
    expect(estimatePrice({ builtIn: "Meat & Seafood", hintIsOurs: true })).toEqual({ price: 8, kind: "typical", shown: false });
  });
  test("0 is none, whoever saved it (Edit item saves 0 for an empty field); so is anything that isn't a price", () => {
    for (const own of [0, "0.00", "", undefined, null, NaN, -2]) expect(estimatePrice({ ...all, own }).kind).toBe("catalog");
    expect(estimatePrice({ own: 0, hint: 0, builtIn: "Produce" })).toEqual({ price: 3, kind: "typical", shown: false });
  });
  test("the household's figure for its own category in place of the table's, still a guess", () => {
    expect(estimatePrice({ categoryPrice: 25 })).toEqual({ price: 25, kind: "typical", shown: false });
    expect(estimatePrice({ own: 14, categoryPrice: 25 }).price).toBe(14);
    for (const categoryPrice of [null, undefined, 0]) expect(estimatePrice({ categoryPrice }).price).toBe(4);
  });
  test("the server's text prices read as numbers", () => expect(estimatePrice({ hint: "4.50" }).price).toBe(4.5));
});

describe("the family's own price for a row", () => {
  test("the row's", () => expect(ownPrice({ rowPrice: 14, hint: 9 })).toBe(14));
  test("just typed here: at once, before the row is read again", () => expect(ownPrice({ rowPrice: 9, told: 14, onScreen: 14 })).toBe(14));
  test("someone else changed it since: theirs", () => expect(ownPrice({ rowPrice: 12, told: 14, onScreen: 12 })).toBe(12));
  test("added again after a wrap-up, its row not read yet: what was typed here", () => expect(ownPrice({ told: 14, onScreen: 9, hint: 9 })).toBe(14));
  test("nothing known", () => expect(ownPrice({ hint: 9 })).toBeNull());
  test("an event's row: its own, else the catalog's, else this phone's", () => {
    expect(ownPrice({ onEvent: true, rowPrice: 6, hint: 9, told: 14, onScreen: 14 })).toBe(6);
    expect(estimatePrice({ own: ownPrice({ onEvent: true, hint: 9, told: 14, onScreen: 14 }), hint: 9 }).price).toBe(9);
    expect(ownPrice({ onEvent: true, told: 14, onScreen: 14 })).toBe(14);
  });
});

test("a category with no built-in is Other's", () => {
  for (const b of [null, undefined, "Staples", "toString"]) expect(typicalPrice(b)).toBe(4);
});

test("the estimate is in whole dollars with any typical price in it, and exact without", () => {
  expect(estimateTotal(60.49, 1)).toBe(60);
  expect(estimateTotal(60.5, 1)).toBe(61);
  expect(estimateTotal(60.49, 0)).toBe(60.49);
});
