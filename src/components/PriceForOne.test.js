import { useState } from "react";
import { render, fireEvent } from "@testing-library/react";
import { PriceForOne } from "./PriceForOne";
import { formPrices, newItemPrice, editItemPrice, typedCents, centsText, OURS_LINE } from "../lib/itemPrice";
const fs = require("fs");
const path = require("path");
const APP = fs.readFileSync(path.join(__dirname, "..", "App.js"), "utf8");
const HOOK = fs.readFileSync(path.join(__dirname, "..", "hooks", "useProvisions.js"), "utf8");

const MEAT = { builtIn: "Meat & Seafood" }, PRODUCE = { builtIn: "Produce" };
const field = (c) => c.querySelector("input");
const grey = (c) => c.querySelector(".op-price-ours")?.textContent ?? null;
const line = (c) => { const p = c.querySelector(".op-price-line"); return p && p.style.visibility !== "hidden" ? p.textContent : null; };
const type = (c, v) => fireEvent.input(field(c), { target: { value: v } });

// The two forms, as App wires them: the state holds only what onChange said.
let saved;
function NewItem({ cat }) {
  const [cents, setCents] = useState(null);
  saved = () => newItemPrice(cents);
  return <PriceForOne id="n" cents={cents} onChange={setCents} ours={cat ? formPrices(cat).ours : null} />;
}
function EditItem({ item, own = null }) {
  const had = formPrices({ ...item, own }).had;
  const [cents, setCents] = useState(had);
  saved = () => editItemPrice({ had, cents });
  return <PriceForOne id="e" cents={cents} onChange={setCents} ours={formPrices(item).ours} />;
}

describe("New item (G7)", () => {
  test("the category's price in grey, following the category; none picked: empty, no line, never 0.00", () => {
    const { container: c, rerender } = render(<NewItem cat={MEAT} />);
    expect([grey(c), field(c).value, line(c)]).toEqual(["8.00", "", OURS_LINE]);
    rerender(<NewItem cat={PRODUCE} />);
    expect(grey(c)).toBe("3.00");
    rerender(<NewItem cat={{ builtIn: null, categoryPrice: 25 }} />);   // the household's own category, with its figure (G6)
    expect(grey(c)).toBe("25.00");
    rerender(<NewItem cat={null} />);
    expect([grey(c), field(c).value, line(c)]).toEqual([null, "", null]);
    expect(c.textContent).not.toContain("0.00");
  });
  test("the first digit replaces it; a typed price stays as the category changes; clearing brings ours back", () => {
    const { container: c, rerender } = render(<NewItem cat={MEAT} />);
    type(c, "4");
    expect([grey(c), field(c).value, line(c)]).toEqual([null, "0.04", null]);
    type(c, "0.0450");
    expect(field(c).value).toBe("4.50");
    rerender(<NewItem cat={PRODUCE} />);
    expect([grey(c), field(c).value, saved()]).toEqual([null, "4.50", 4.5]);
    type(c, "");
    expect([grey(c), line(c), saved()]).toEqual(["3.00", OURS_LINE, undefined]);
  });
  test("OUR GREY PRICE IS NEVER SAVED: untouched, in any category, no price goes with the item", () => {
    const { rerender } = render(<NewItem cat={MEAT} />);
    for (const cat of [MEAT, PRODUCE, { categoryPrice: 25 }, null]) { rerender(<NewItem cat={cat} />); expect(saved()).toBeUndefined(); }
  });
});

describe("Edit item (G8)", () => {
  test("the family's own price in the field, no line", () => {
    const { container: c } = render(<EditItem item={MEAT} own={14} />);
    expect([field(c).value, grey(c), line(c), saved()]).toEqual(["14.00", null, null, undefined]);
  });
  test("ours in grey: the catalog's when there is one, else the category's", () => {
    const { container: c, unmount } = render(<EditItem item={{ ...MEAT, hint: 9.5 }} />);
    expect([field(c).value, grey(c), line(c)]).toEqual(["", "9.50", OURS_LINE]);
    unmount();
    expect(grey(render(<EditItem item={MEAT} own={0} />).container)).toBe("8.00");   // a saved 0 is none
  });
  test("clearing theirs goes back to ours, and saves that it was cleared", () => {
    const { container: c } = render(<EditItem item={{ ...MEAT, hint: 9.5 }} own={14} />);
    type(c, "");
    expect([field(c).value, grey(c), line(c), saved()]).toEqual(["", "9.50", OURS_LINE, 0]);
    type(c, "1400");
    expect(saved()).toBeUndefined();   // back to what it was: nothing to write
  });
  test("OUR GREY PRICE IS NEVER SAVED: untouched, or typed and cleared again, nothing is written", () => {
    const { container: c } = render(<EditItem item={{ ...MEAT, hint: 9.5 }} />);
    expect(saved()).toBeUndefined();
    type(c, "7"); expect(saved()).toBe(0.07);
    type(c, ""); expect(saved()).toBeUndefined();
  });
});

test("no amount in any attribute: ours, theirs or typed (session replay)", () => {
  for (const ui of [<NewItem key="a" cat={MEAT} />, <EditItem key="b" item={MEAT} own={14} />]) {
    const { container: c, unmount } = render(ui);
    type(c, "1234");
    expect([...c.querySelectorAll("*")].flatMap((n) => [...n.attributes]).filter((a) => a.name !== "style" && /\d\.\d\d/.test(a.value))).toEqual([]);
    unmount();
  }
});

test("cents entry: digits only, leading zeros dropped, nothing for zero", () => {
  expect(["450", "$4.50", "0.045", "000", "", null].map(typedCents)).toEqual([450, 450, 45, null, null, null]);
  expect([450, 5, 1400, null, 0].map(centsText)).toEqual(["4.50", "0.05", "14.00", "", ""]);
});

test("a price kept on the household's own item is theirs, as on Our list's row", () => {
  expect(formPrices({ ...MEAT, hint: 6, hintIsOurs: true })).toEqual({ had: 600, ours: 800 });
});

describe("App and the hook", () => {
  test("both saves go through lib/itemPrice, from what was typed alone; Edit writes only a change", () => {
    expect(APP).toContain("const price = newItemPrice(newItemCents);");
    expect(APP).toContain("const price = editItemPrice(editPrice);\n    if (price !== undefined) {");
    expect(APP.match(/setNewItemCents\((?!null\))/g)).toBeNull();                    // only the field sets it
    expect(APP).toContain("onChange={setNewItemCents}");
  });
  test("off the list, Edit reads the family's price; it reads only, and a typed price stays", () => {
    const at = HOOK.indexOf("const readFamilyPrice"), body = HOOK.slice(at, HOOK.indexOf("}, []);", at));
    expect(body).toContain('.eq("household_id", hh.id).eq("catalog_item_id", item.id).maybeSingle()');
    expect(body).not.toMatch(/\.(update|insert|upsert|delete|rpc)\(/);
    expect(APP).toContain("cents: p.cents === p.had ? read : p.cents");
  });
});
