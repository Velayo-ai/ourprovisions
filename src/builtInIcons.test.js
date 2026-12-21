/* eslint-disable testing-library/no-node-access, testing-library/no-container --
   the icons sit in fixed-width boxes (.cat-em) and option text, read as raw DOM. */
// EVERY BUILT-IN, EVERY SURFACE, ITS OWN ICON (Dan 2026-12-19, prompt 1dbe75c part 3): a built-in's chip, row or picker
// entry shows its own icon whether it's drawn by its raw name, its full label ("Bakery & Bread") or the rail's short one
// ("Bakery"), in any case or spacing, or met as a legacy emoji-led value ("🍞 Bakery") — never 📦, which is a household's
// own aisle's alone. Surfaces: the rail, View & filter's Aisles chips, Your categories (own only), the quick-add chooser,
// New item, Edit item, Add to our list's aisles.
import React from "react";
import { render } from "@testing-library/react";
import { editCategoryOptions } from "./lib/itemCategory";
import { EditItemCategoryField } from "./components/EditItemCategoryField";

jest.mock("@splunk/otel-web", () => ({ __esModule: true, default: { init: () => {}, setGlobalAttributes: () => {} } }));
jest.mock("@splunk/otel-web-session-recorder", () => ({ __esModule: true, default: { init: () => {} } }));
const { categoryGlyph, aisleTitle, CategoryPickerGrid, ListPicker } = require("./App");

const fs = require("fs");
const path = require("path");
const APP = fs.readFileSync(path.join(__dirname, "App.js"), "utf8");
const CATEGORY_ORDER = JSON.parse(`[${APP.match(/const CATEGORY_ORDER = \[([^\]]*)\]/)[1]}]`);
// each built-in's own icon, as Dan's design has it (the test's own copy: a change to the table must change this too)
const ICON = { Produce: "🥦", "Meat & Seafood": "🥩", Dairy: "🥛", Pantry: "🥫", Beverages: "🧃", Household: "🧹", Bakery: "🍞", Other: "🛒" };
const BUILT_INS = [...CATEGORY_ORDER, "Other"];
const FALLBACK = "📦";
// the labels as the app draws them: the full one from aisleTitle (icon + label), the short one from the rail's map
const fullLabel = (raw) => aisleTitle(raw).replace(/^\S+\s/, "");
const RAIL_SHORT = Object.fromEntries([...APP.match(/const CATEGORY_RAIL_SHORT = \{([^}]*)\}/)[1].matchAll(/"([^"]+)": "([^"]+)"/g)].map((m) => [m[1], m[2]]));
const shortLabel = (raw) => RAIL_SHORT[fullLabel(raw)] || fullLabel(raw);
const spellings = (raw) => {
  const base = [raw, fullLabel(raw), shortLabel(raw)];
  return [...new Set(base.flatMap((n) => [n, n.toLowerCase(), n.toUpperCase(), `  ${n} `, n.replace(/ /g, "  "), `${ICON[raw]} ${n}`, aisleTitle(raw)]))];
};

describe("the icon itself: every spelling of every built-in", () => {
  test("the test's list is the app's: every built-in in CATEGORY_ORDER, plus Other, has an icon here", () => {
    expect(Object.keys(ICON).sort()).toEqual(BUILT_INS.slice().sort());
    expect(fullLabel("Bakery")).toBe("Bakery & Bread");
    expect(shortLabel("Bakery")).toBe("Bakery");
  });
  test.each(BUILT_INS)("%s: raw, full label, short label, any case or spacing, emoji-led — its own icon, never 📦", (raw) => {
    for (const s of spellings(raw)) {
      expect([s, categoryGlyph(s)]).toEqual([s, ICON[raw]]);
    }
  });
  test("a household's own aisle is still 📦, whatever it looks like", () => {
    for (const own of ["Breads", "Bread & Desserts", "Baking", "Asian Mexican", "⭐ My Custom Items", "📦 Frozen", "Bakery & Bread & More"]) {
      expect([own, categoryGlyph(own)]).toEqual([own, FALLBACK]);
    }
  });
});

describe("every surface that draws a built-in", () => {
  const cats = BUILT_INS.map((raw) => ({ rawName: raw, name: aisleTitle(raw), items: [] }));

  test("New item's category grid (rendered): each built-in's pill, its own icon and its full label", () => {
    const { container } = render(<CategoryPickerGrid categories={cats} selected={null} onSelect={() => {}} onNewCategory={() => {}} />);
    const pills = [...container.querySelectorAll(".cat-pill:not(.cat-pill-new)")];
    expect(pills).toHaveLength(BUILT_INS.length);
    pills.forEach((b, i) => {
      const raw = BUILT_INS[i];
      expect([raw, b.querySelector(".cat-em").textContent]).toEqual([raw, ICON[raw]]);
      expect(b.textContent).toBe(`${ICON[raw]}${fullLabel(raw)}`);
    });
  });

  test("Edit item (rendered): the picker's options and the read-only line, each built-in's own icon", () => {
    const options = editCategoryOptions(cats, CATEGORY_ORDER, Object.fromEntries(CATEGORY_ORDER.map((raw) => [raw, aisleTitle(raw)])));
    const { container, unmount } = render(<EditItemCategoryField isCustom options={options} value="Bakery" onChange={() => {}} currentLabel="" />);
    const texts = [...container.querySelectorAll("option")].map((o) => o.textContent);
    for (const raw of BUILT_INS) expect(texts).toContain(`${ICON[raw]} ${fullLabel(raw)}`);
    expect(texts.some((t) => t.startsWith(FALLBACK))).toBe(false);
    unmount();
    for (const raw of BUILT_INS) {
      const view = render(<EditItemCategoryField isCustom={false} options={options} value={raw} onChange={() => {}} currentLabel={aisleTitle(raw)} />);
      expect(view.container.querySelector(".edit-item-category-ro").textContent).toBe(`${ICON[raw]} ${fullLabel(raw)}`);
      view.unmount();
    }
  });

  test("Add to our list's aisles (rendered through ListPicker): each built-in aisle's head reads its own icon", () => {
    const sections = BUILT_INS.map((raw) => ({ rawName: raw, name: aisleTitle(raw), items: [] }));
    const { container } = render(
      <ListPicker search={{ open: true, show: () => {}, hide: () => {}, inputRef: React.createRef(), viewRef: React.createRef(), viewBox: null, setViewBox: () => {} }}
        items={[]} statusOf={() => "off"} hiddenFor={() => null} onAdd={() => {}} onCreate={() => {}} onReveal={() => {}} onUndo={() => {}} onTapListed={() => {}} onClosed={() => {}}
        feeder={{ sections, flat: [], organize: "aisle", layout: "list", onNewItem: () => {}, aisles: [], qtyOf: () => 0 }} />,
    );
    const heads = [...document.body.querySelectorAll(".pick-aisle-name")].map((h) => h.textContent.replace(/\s+/g, " ").trim());
    expect(container).toBeTruthy();
    for (const raw of BUILT_INS) expect(heads).toContain(`${ICON[raw]} ${fullLabel(raw)}`);
    expect(heads.some((h) => h.startsWith(FALLBACK))).toBe(false);
  });

  test("the rail, View & filter's Aisles chips and the chooser draw the icon from the raw name, beside the label they show", () => {
    // the rail (Browse) and the Aisles chips: the short label — the icon from the same category's raw name
    expect(APP).toMatch(/<span className="cat-em">\{categoryGlyph\(cat\.rawName\)\}<\/span>\{categoryRailLabel\(cat\.rawName\)\}/);
    expect(APP).toContain('<span className="cat-em">{categoryGlyph(cat.rawName)}</span>');
    // the quick-add chooser's aisles: the full label, the icon from the raw name (and Other's)
    expect(APP).toContain("map((cat) => ({ rawName: cat.rawName, label: categoryLabel(cat.rawName), glyph: categoryGlyph(cat.rawName) })),");
    expect(APP).toContain('[{ rawName: "Other", label: "Other", glyph: categoryGlyph("Other") }]');
    expect(APP).toContain('<span className="cat-em" aria-hidden="true">{cat.glyph}</span><span className="pick-aisle-opt-label">{cat.label}</span>');
    // and whichever label a surface shows, the icon it would get from that label is the same one
    for (const raw of BUILT_INS) {
      expect(categoryGlyph(shortLabel(raw))).toBe(categoryGlyph(raw));
      expect(categoryGlyph(fullLabel(raw))).toBe(categoryGlyph(raw));
    }
  });

  test("Your categories lists a household's own only — a built-in is never a row there", () => {
    expect(APP).toContain("{categories.filter(cat => !CATEGORY_ORDER.includes(cat.rawName) && !(ONE_ADD_ENABLED && isBuiltInOther(cat.rawName))).map(cat => {");
  });

  test("no surface draws a category icon any other way: every categoryGlyph( call takes a raw name or a fixed built-in", () => {
    const calls = [...APP.matchAll(/categoryGlyph\(([^)]*)\)/g)].map((m) => m[1]).filter((a) => a !== "value");
    const allowed = new Set(["raw", "cat.rawName", "sec.rawName", "r.category", "it.category", '"Other"', '"Staples"']);
    for (const a of calls) expect([a, allowed.has(a)]).toEqual([a, true]);
  });
});
