// Run: CI=true npx react-scripts test --watchAll=false src/WhereBar
// The "where am I" bar (prompt 6c07180 §3, behind REACT_APP_FEATURE_WHERE_BAR): an anchor on each side, as the full
// header (Dan 2026-12-23), the name centred between them; only the name shrinks, so a long one ends in "…" and both
// anchors stay. Source checks: the bar lives inside the app component (the header-top walk measures it on a page).
import fs from "fs";
import path from "path";

const APP = fs.readFileSync(path.join(__dirname, "App.js"), "utf8").replace(/\r\n/g, "\n");
const bar = APP.slice(APP.indexOf('className="op-where-bar"'), APP.indexOf("</button>", APP.indexOf('className="op-where-bar"')));

describe("the where-am-I bar's anchors", () => {
  test("one before the name, one after it (after \"· at <host>\"), the second mirrored", () => {
    const order = ["<WhereAnchor />", '<span className="op-where-name">', '<span className="op-where-host">', "<WhereAnchor mirror />"].map((x) => bar.indexOf(x));
    expect(order.every((i) => i > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(bar.match(/<WhereAnchor/g)).toHaveLength(2);
    expect(APP).toContain('style={{ flexShrink: 0, opacity: 0.6, transform: mirror ? "scaleX(-1)" : undefined }}>');
  });
  test("only the name shrinks: ellipsis on the name, the host and anchors keep their width, the row centred", () => {
    expect(APP).toContain(".op-where-bar .op-where-name { overflow: hidden; text-overflow: ellipsis; min-width: 0; }");
    expect(APP).toContain(".op-where-bar .op-where-host { flex-shrink: 0;");
    expect(APP).toMatch(/\.op-where-bar \{[^}]*justify-content: center;/);
  });
});
