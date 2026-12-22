// Lettering (SPEC_home_calm C4): device-local, default Ballpoint, only the chosen face loads.
import { LETTERINGS, LETTERING_KEY, LETTERING_DEFAULT, letteringOf, readLettering, writeLettering, letteringFontUrl, letteringPreviewUrl, loadLetteringPreview, applyLettering, loadContentFont } from "./lettering";

const mem = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), m }; };

describe("Lettering storage", () => {
  test("unset reads Ballpoint", () => {
    expect(readLettering(mem())).toBe("ballpoint");
    expect(LETTERING_DEFAULT).toBe("ballpoint");
  });
  test("each choice round-trips under op_lettering", () => {
    for (const { id } of LETTERINGS) {
      const s = mem();
      expect(writeLettering(id, s)).toBe(id);
      expect(s.m.get(LETTERING_KEY)).toBe(id);
      expect(readLettering(s)).toBe(id);
    }
  });
  test("anything else reads (and writes) Ballpoint", () => {
    const s = mem(); s.setItem(LETTERING_KEY, "comic-sans");
    expect(readLettering(s)).toBe("ballpoint");
    expect(writeLettering("nope", s)).toBe("ballpoint");
    expect(letteringOf(undefined)).toBe("ballpoint");
  });
  test("a storage that throws reads Ballpoint and doesn't throw on write", () => {
    const bad = { getItem: () => { throw new Error("x"); }, setItem: () => { throw new Error("x"); } };
    expect(readLettering(bad)).toBe("ballpoint");
    expect(writeLettering("print", bad)).toBe("print");
  });
  test("four choices, in the canvas's order and sizes", () => {
    expect(LETTERINGS.map((l) => [l.label, l.px])).toEqual([["Ballpoint", 20], ["Print", 22.6], ["Journal", 23.5], ["Plain", 19.1]]);
  });
});

describe("Lettering fonts: only the chosen face", () => {
  test("one family per URL; Plain needs none", () => {
    expect(letteringFontUrl("ballpoint")).toBe("https://fonts.googleapis.com/css2?family=Kalam:wght@400&display=swap");
    expect(letteringFontUrl("print")).toContain("family=Patrick+Hand&");
    expect(letteringFontUrl("journal")).toContain("family=Dancing+Script:wght@600&");
    expect(letteringFontUrl("plain")).toBeNull();
    for (const id of ["ballpoint", "print", "journal"]) expect(letteringFontUrl(id).match(/family=/g)).toHaveLength(1);
  });
  test("applyLettering sets the variables and swaps the one stylesheet", () => {
    applyLettering("journal");
    const root = document.documentElement.style;
    expect(root.getPropertyValue("--op-font-household")).toBe("'Dancing Script', cursive");
    expect(root.getPropertyValue("--op-household-size")).toBe("23.5px");
    expect(root.getPropertyValue("--op-household-weight")).toBe("600");
    expect(document.querySelectorAll("#op-lettering-font")).toHaveLength(1);
    expect(document.getElementById("op-lettering-font").getAttribute("href")).toContain("Dancing+Script");
    applyLettering("print");
    expect(document.querySelectorAll("#op-lettering-font")).toHaveLength(1);
    expect(document.getElementById("op-lettering-font").getAttribute("href")).toContain("Patrick+Hand");
    applyLettering("plain");
    expect(document.getElementById("op-lettering-font")).toBeNull();
    expect(root.getPropertyValue("--op-household-style")).toBe("italic");
  });
  test("the chooser's preview: the three hand faces cut to the labels' letters, once", () => {
    const u = letteringPreviewUrl();
    expect(u.match(/family=/g)).toHaveLength(3);
    expect(u).toContain("family=Kalam"); expect(u).toContain("family=Patrick+Hand"); expect(u).toContain("family=Dancing+Script");
    const text = decodeURIComponent(u.match(/text=([^&]+)/)[1]);
    for (const l of LETTERINGS) for (const ch of l.label) expect(text).toContain(ch);
    loadLetteringPreview(); loadLetteringPreview();
    expect(document.querySelectorAll("#op-lettering-preview")).toHaveLength(1);
  });
  test("the content font loads once", () => {
    loadContentFont(); loadContentFont();
    expect(document.querySelectorAll("#op-content-font")).toHaveLength(1);
    expect(document.getElementById("op-content-font").getAttribute("href")).toContain("family=Newsreader");
  });
});
