// AISLE ICONS, ONE SOURCE (Dan 2026-12-15): the List's aisle headers (aisleTitle) and the aisle sheet, rail and picker
// (categoryGlyph) used to disagree: headers showed Other 🛒 and a household's own aisle 🏷️, the rest fell back to 📦.
// Now categoryGlyph is the one source: "other" → 🛒 (OTHER_AISLE_ICON), 📦 for any aisle not in its table, and
// aisleTitle builds its icon from it.
jest.mock("@splunk/otel-web", () => ({ __esModule: true, default: { init: () => {}, setGlobalAttributes: () => {} } }));
jest.mock("@splunk/otel-web-session-recorder", () => ({ __esModule: true, default: { init: () => {} } }));
const fs = require("fs");
const path = require("path");
const { aisleTitle, categoryGlyph, OTHER_AISLE_ICON } = require("./App");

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
    expect(APP).toMatch(/\.map\(\(cat\) => \(\{ rawName: cat\.rawName, label: categoryRailLabel\(cat\.rawName\), glyph: categoryGlyph\(cat\.rawName\) \}\)\),\n\s*\.\.\.\(categories\.some\(\(cat\) => cat\.rawName === "Other"\) \? \[\] : \[\{ rawName: "Other", label: "Other", glyph: categoryGlyph\("Other"\) \}\]\),/);
    expect(APP).toContain('<span className="cat-em" aria-hidden="true">{cat.glyph}</span><span className="pick-aisle-opt-label">{cat.label}</span>');
  });
});
