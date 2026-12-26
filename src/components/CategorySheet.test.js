// The Category sheet (2026-12-20, prompt 11922e9): New category and Rename category in their own sheet, the field at the
// top, never low in a long sheet. Since prompt af624e2 (same day): a compact card at the top over the app's dimmed
// backdrop, not a full-height page.
import { render, screen, fireEvent, act, cleanup } from "@testing-library/react";
import { CategorySheet, categorySheetProblem, CATEGORY_PLACEHOLDER, CATEGORY_SHEET_COPY, CATEGORY_MAX } from "./CategorySheet";
import { sheetOverlayOf } from "../hooks/useKeyboardLift";

const NAMES = ["Produce", "Dairy", "Boat Stores", "Kids' Snacks"];
const BUILT_IN = (n) => ["produce", "dairy", "bakery & bread", "other"].includes(String(n).trim().toLowerCase());
const LINE = "That's one of the built-in categories.";
const scrim = () => document.querySelector(".modal-overlay.op-cat-scrim");
const sheet = () => document.querySelector(".op-cat-scrim > .modal.op-cat-sheet");
const cssOf = () => scrim().querySelector("style").textContent;
const HELP = "A shelf of your own, for things that don't fit the usual aisles.";
const field = () => screen.getByRole("textbox", { name: "Category" });
// The ✕ as App's SheetClose is: it focuses itself in an effect after mount (the field must still end up focused).
function SelfFocusingClose({ onClose }) {
  const ref = require("react").useRef(null);
  require("react").useEffect(() => { ref.current && ref.current.focus(); }, []);
  return <button ref={ref} type="button" aria-label="Close" onClick={onClose}>✕</button>;
}
const mount = (props = {}) => {
  const onSubmit = props.onSubmit || jest.fn(async () => ({ ok: true }));
  const onClose = jest.fn();
  const utils = render(<CategorySheet mode="new" names={NAMES} isBuiltIn={BUILT_IN} builtInLine={LINE}
    closeButton={<SelfFocusingClose onClose={onClose} />} onClose={onClose} {...props} onSubmit={onSubmit} />);
  return { ...utils, onSubmit, onClose };
};
const type = (v) => fireEvent.change(field(), { target: { value: v } });

test("categorySheetProblem: empty, unchanged, built-in, already there (ignoring case and spaces), else nothing", () => {
  const o = { names: NAMES, isBuiltIn: BUILT_IN };
  expect(categorySheetProblem("  ", o)).toEqual({ kind: "empty" });
  expect(categorySheetProblem(" dairy ", o)).toEqual({ kind: "builtIn" });
  expect(categorySheetProblem("boat   STORES", o)).toEqual({ kind: "exists", name: "Boat Stores" });
  expect(categorySheetProblem("Pet Supplies", o)).toBeNull();
  const r = { ...o, mode: "rename", initial: "Boat Stores" };
  expect(categorySheetProblem("Boat Stores ", r)).toEqual({ kind: "unchanged" });
  expect(categorySheetProblem("boat stores", r)).toBeNull();                         // its own name in another case
  expect(categorySheetProblem("kids' snacks", r)).toEqual({ kind: "exists", name: "Kids' Snacks" });
});

test("a compact card at the top of the app's frame over the app's scrim: not the full-height page", () => {
  const frame = document.createElement("div");
  frame.className = "phone-frame";
  document.body.appendChild(frame);
  mount();
  expect(scrim()).not.toBeNull();
  expect(scrim().parentElement).toBe(frame);
  expect(document.querySelector(".ask-editor")).toBeNull();              // not New ask's full-screen layer any more
  expect(sheet().getAttribute("role")).toBe("dialog");
  expect(sheet().getAttribute("aria-modal")).toBe("true");
  const title = document.getElementById(sheet().getAttribute("aria-labelledby"));
  expect(title.tagName).toBe("H2");
  expect(title.textContent).toBe(CATEGORY_SHEET_COPY.new.title);
  expect(sheet().getAttribute("aria-label")).toBeNull();
  expect(sheet().querySelector('[aria-label="Close"]')).not.toBeNull();
  const css = cssOf();
  // anchored to the top, its height its content: no min-height, no filler, never the viewport's height
  expect(css).toMatch(/\.modal-overlay\.op-card-scrim \{[^}]*align-items: flex-start;[^}]*padding: calc\(var\(--op-inset-top, 0px\) \+ 12px\) 20px 0;/);
  expect(css).toMatch(/\.modal-overlay\.op-card-scrim > \.modal\.op-card \{[^}]*margin: 0 auto auto;[^}]*height: auto; min-height: 0;/);
  expect(css).not.toMatch(/100dvh|100vh|inset: 0|bottom: 0|flex: 1 1/);
  expect(sheet().style.maxHeight).toMatch(/var\(--op-inset-top, 0px\) - 24px\)$/);   // capped to the visible area
  // motion: a short fade and drop-in, none under reduced motion
  expect(css).toMatch(/animation: op-card-drop 180ms ease-out/);
  expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{[^}]*animation: none;/);
  frame.remove();
});
test("the backdrop is the app's scrim over the whole screen, keyboard area included; the keyboard hook leaves it alone", () => {
  mount();
  const APP = require("fs").readFileSync(require("path").join(__dirname, "..", "App.js"), "utf8");
  expect(APP).toContain(".modal-overlay { position: fixed; inset: 0; background: rgba(44,26,14,0.55);");
  expect(scrim().hasAttribute("data-op-own-keyboard")).toBe(true);
  expect(sheetOverlayOf(field())).toBeNull();                             // never fitted (the band), never raised
  expect(cssOf()).toMatch(/\.modal-overlay\.op-card-scrim \{ z-index: 2000; overflow: hidden;/);
  expect(scrim().getAttribute("style")).toBeNull();                       // no inline top / height to shorten it
});
test("a tap on the backdrop closes it, saving nothing; a tap on the card, or a press that starts in the field, doesn't", () => {
  const { onClose, onSubmit } = mount();
  type("Pet Supplies");
  fireEvent.click(sheet());
  expect(onClose).not.toHaveBeenCalled();
  fireEvent.pointerDown(field());
  fireEvent.click(scrim());                                               // a drag from the field out onto the dim
  expect(onClose).not.toHaveBeenCalled();
  fireEvent.pointerDown(scrim());
  fireEvent.click(scrim());
  expect(onClose).toHaveBeenCalledTimes(1);
  expect(onSubmit).not.toHaveBeenCalled();
});
test("Cancel closes and saves nothing", () => {
  const { onClose, onSubmit } = mount();
  type("Pet Supplies");
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(onClose).toHaveBeenCalledTimes(1);
  expect(onSubmit).not.toHaveBeenCalled();
});
test("the focus goes back to what opened it when the card closes", () => {
  const opener = document.createElement("button");
  opener.textContent = "+ New category";
  document.body.appendChild(opener);
  opener.focus();
  const { unmount } = mount();
  expect(document.activeElement).toBe(field());
  unmount();
  expect(document.activeElement).toBe(opener);
  opener.remove();
});
test("with no frame in the page, <body>", () => {
  mount();
  expect(scrim().parentElement).toBe(document.body);
});

test("New: the title and ✕, one field, the help line, then Cancel and Create in one row; focused; nothing for AutoFill to read as a name", () => {
  mount();
  const f = field();
  expect(document.activeElement).toBe(f);
  expect(f.getAttribute("placeholder")).toBe(CATEGORY_PLACEHOLDER);
  expect(CATEGORY_PLACEHOLDER).toBe("e.g. Boat Stores");
  expect(f.getAttribute("autocomplete")).toBe("off");
  expect(f.getAttribute("autocorrect")).toBe("off");
  expect(f.getAttribute("autocapitalize")).toBe("words");
  expect(f.getAttribute("maxlength")).toBe(String(CATEGORY_MAX));
  for (const a of ["id", "name", "placeholder", "aria-label"]) expect(String(f.getAttribute(a) || "")).not.toMatch(/name/i);
  const visible = [...sheet().children].map((n) => n.textContent).join("|");
  expect(visible).toBe(`✕|New category|${HELP}|CancelCreate`);         // no visible label, so none says "name"
  const body = sheet().querySelector(".op-cat-sheet-body");
  expect(body.firstElementChild).toBe(f);                             // the first thing under the title
  expect(body.children.length).toBe(2);                               // field, help (the message line only when there is one)
  const help = body.children[1];
  expect(help.textContent).toBe(HELP);
  expect(f.getAttribute("aria-describedby")).toBe(help.id);
  const row = sheet().querySelector(".op-cat-sheet-btns");
  expect([...row.children].map((b) => [b.textContent, b.className])).toEqual([
    ["Cancel", "modal-cancel op-cat-sheet-cancel"], ["Create", "modal-confirm op-cat-sheet-go"]]);   // New item's footer buttons
  expect(cssOf()).toMatch(/\.op-card-btns \{[^}]*display: flex;[^}]*justify-content: flex-end;/);
  const go = screen.getByRole("button", { name: "Create" });
  expect(go.disabled).toBe(true);
  type("Pet Supplies");
  expect(go.disabled).toBe(false);
});

test("a built-in's name: the red line under the field, nothing sent; it clears as you type", async () => {
  const { onSubmit } = mount();
  type(" Dairy ");
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Create" })); });
  expect(onSubmit).not.toHaveBeenCalled();
  const line = screen.getByRole("alert");
  expect(line.textContent).toBe(LINE);
  expect(line.className).toMatch(/is-error/);
  expect(field().getAttribute("aria-describedby")).toBe(`op-cat-sheet-help ${line.id}`);
  type(" Dairy x");
  expect(screen.queryByRole("alert")).toBeNull();
});

test("a name already there: the calm \"{stored name} already exists.\", the name as text only; nothing sent", async () => {
  const { onSubmit } = mount();
  type("boat  stores");
  await act(async () => { fireEvent.keyDown(field(), { key: "Enter" }); });
  expect(onSubmit).not.toHaveBeenCalled();
  const line = screen.getByRole("status");
  expect(line.textContent).toBe("Boat Stores already exists.");
  expect(line.querySelector(".op-name").textContent).toBe("Boat Stores");
  expect(line.className).not.toMatch(/is-error/);
  expect(sheet().innerHTML).not.toMatch(/aria-label="[^"]*Boat Stores/);
  type("boat stores!");
  expect(screen.queryByRole("status")).toBeNull();
});

test("Create sends the trimmed name; the host's answer (off grid, a refusal) shows in the same line", async () => {
  const onSubmit = jest.fn(async () => ({ ok: false, line: { kind: "calm", text: "Making categories needs signal for now." } }));
  mount({ onSubmit });
  type("  Pet Supplies ");
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Create" })); });
  expect(onSubmit).toHaveBeenCalledWith("Pet Supplies");
  expect(screen.getByRole("status").textContent).toBe("Making categories needs signal for now.");
  expect(screen.getByRole("button", { name: "Create" }).disabled).toBe(false);   // not stuck busy
});

test("Rename: the same sheet, the current name filled in and selected, Save waits for a change", async () => {
  const onSubmit = jest.fn(async () => ({ ok: true }));
  mount({ mode: "rename", initial: "Boat Stores", onSubmit });
  expect(document.getElementById(sheet().getAttribute("aria-labelledby")).textContent).toBe("Rename category");
  expect(sheet().querySelector("h2").textContent).toBe("Rename category");
  expect(sheet().querySelector(".op-cat-sheet-help")).toBeNull();      // Rename has no help line
  expect(sheet().textContent).not.toMatch(/A shelf of your own/);
  const f = field();
  expect(f.value).toBe("Boat Stores");
  expect(document.activeElement).toBe(f);
  expect([f.selectionStart, f.selectionEnd]).toEqual([0, "Boat Stores".length]);
  const save = screen.getByRole("button", { name: "Save" });
  expect(save.disabled).toBe(true);
  type("Kids' snacks");
  await act(async () => { fireEvent.click(save); });
  expect(onSubmit).not.toHaveBeenCalled();
  expect(screen.getByRole("status").textContent).toBe("Kids' Snacks already exists.");
  type("Boat Supplies");
  await act(async () => { fireEvent.click(save); });
  expect(onSubmit).toHaveBeenCalledWith("Boat Supplies");
});

test("Escape and the ✕ close; nothing is sent", () => {
  const { onClose, onSubmit } = mount();
  fireEvent.keyDown(field(), { key: "Escape" });
  expect(onClose).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole("button", { name: "Close" }));
  expect(onClose).toHaveBeenCalledTimes(2);
  expect(onSubmit).not.toHaveBeenCalled();
});

describe("About how much is one item? (SPEC_category_estimates G6)", () => {
  const price = () => screen.getByRole("textbox", { name: /About how much is one item/ });
  const put = (v) => fireEvent.input(price(), { target: { value: v } });
  const press = async (name) => { await act(async () => { fireEvent.click(screen.getByRole("button", { name })); }); };
  const NONE = { price: { dollars: null } };

  test("the fields are 16 px or more with a price or without, New and Edit, so iOS doesn't zoom", () => {
    for (const mode of ["new", "rename"]) for (const p of [{}, NONE]) {
      mount({ mode, initial: "Boat Stores", ...p });
      expect([...document.querySelectorAll("style")].map((x) => x.textContent).join("")).toContain(".op-cat-sheet .modal-input { font-size: max(16px,");
      expect(field().closest(".op-cat-sheet")).not.toBeNull();
      cleanup();
    }
  });
  test("not asked without a price prop (prices off, a database without 107, a meal's new item)", () => {
    mount();
    expect(sheet().textContent).not.toMatch(/About how much/);
  });
  test("New: under the name, optional, \"$4\" as the faint placeholder; the name keeps the focus; empty never holds Create up", async () => {
    const { onSubmit } = mount(NONE);
    expect(sheet().textContent).toContain("About how much is one item?");
    expect(field().compareDocumentPosition(price()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(document.activeElement).toBe(field());
    expect(price().getAttribute("placeholder")).toBe("4");
    // G10: the name's own kind of field, not the trip total's large amount; "$" beside it; 16 px or more for both
    expect(price().className).toBe("modal-input");
    expect(field().className).toContain("modal-input");
    expect(price().parentElement.textContent).toBe("$");
    expect(document.querySelector(".tt-field, .tt-q")).toBeNull();
    expect(price().getAttribute("inputmode")).toBe("decimal");
    for (const a of ["id", "name", "placeholder", "aria-label"]) expect(String(price().getAttribute(a) || "")).not.toMatch(/name/i);
    type("Pet Supplies");
    await press("Create");
    expect(onSubmit).toHaveBeenCalledWith("Pet Supplies", null);
  });
  test("a price goes with it, in dollars; a price alone doesn't make a category; no amount in any attribute", async () => {
    const { onSubmit } = mount(NONE);
    put("12.5");
    expect(screen.getByRole("button", { name: "Create" }).disabled).toBe(true);
    type("Pet Supplies");
    await act(async () => { fireEvent.keyDown(price(), { key: "Enter" }); });
    expect(onSubmit).toHaveBeenCalledWith("Pet Supplies", 12.5);
    expect(price().getAttribute("value")).toBeNull();
    expect([...sheet().querySelectorAll("*")].flatMap((n) => [...n.attributes].map((a) => a.value)).join(" ")).not.toMatch(/12\.5/);
  });
  test("only what the table takes can be typed: no letters, under 10,000; 0 is empty", async () => {
    const { onSubmit } = mount(NONE);
    put("$1x2"); expect(price().value).toBe("12");
    put("9999.99"); expect(price().value).toBe("9999.99");
    put("10000"); expect(price().value).toBe("9999.99");
    put("0");
    type("Pet Supplies");
    await press("Create");
    expect(onSubmit).toHaveBeenCalledWith("Pet Supplies", null);
  });
  test("Edit category: the figure filled in; Save takes a changed price alone, and clearing it", async () => {
    const { onSubmit } = mount({ mode: "rename", initial: "Boat Stores", price: { dollars: 25 } });
    expect(sheet().querySelector("h2").textContent).toBe("Edit category");
    expect(price().value).toBe("25");
    const save = screen.getByRole("button", { name: "Save" });
    expect(save.disabled).toBe(true);
    put("30"); expect(save.disabled).toBe(false);
    put("25"); expect(save.disabled).toBe(true);
    put("");
    await press("Save");
    expect(onSubmit).toHaveBeenLastCalledWith("Boat Stores", null);
    type("Marina"); put("30.25");
    await press("Save");
    expect(onSubmit).toHaveBeenLastCalledWith("Marina", 30.25);
  });
  test("App: asked only with prices on and where they can be kept; the price before the rename; the card closes before a new one's price", () => {
    const APP = require("fs").readFileSync(require("path").join(__dirname, "..", "App.js"), "utf8");
    expect(APP).toContain("price={showPrices && categoryPrices ? { dollars: categoryPriceOf(categorySheet.oldName) } : null}");
    const body = APP.slice(APP.indexOf("const submitCategorySheet = async"), APP.indexOf("// Back in New item (2026-12-21"));
    expect(body.indexOf("await setHouseholdCategoryPrice(sheet.oldName, price)")).toBeLessThan(body.indexOf("await renameHouseholdCategory("));
    expect(body.indexOf("if (price > 0) keepCategoryPrice(name, price);")).toBeGreaterThan(body.lastIndexOf("setCategorySheet(null)"));
  });
});

describe("where it opens from (App, 2026-12-20)", () => {
  const APP = require("fs").readFileSync(require("path").join(__dirname, "..", "App.js"), "utf8");
  test("View & filter's + New category and a row's tap; New item's grid; MealSheet's grid — and no inline category field is left", () => {
    expect(APP).toContain('onClick={() => setCategorySheet({ mode: "new", from: "organize" })}');
    expect(APP).toContain('onClick={() => setCategorySheet({ mode: "rename", from: "organize", oldName: cat.rawName })}');
    expect(APP).toContain('onNewCategory={() => setCategorySheet({ mode: "new", from: "add" })}');
    expect(APP).toContain("onNewCategory={() => setNewCatOpen(true)}");
    expect(APP).toMatch(/\{newCatOpen && \(\s*<CategorySheet\s+mode="new"/);
    expect(APP).not.toMatch(/value=\{(newCategoryName|renameValue|newCatInput)\}/);
    expect(APP).not.toMatch(/Name the new category/);
  });
  test("the save: off grid is the calm line, a refusal the write error; New item gets the new category picked, View & filter the row in view", () => {
    const body = APP.slice(APP.indexOf("const submitCategorySheet = async"), APP.indexOf("// Back in View & filter: the new (or renamed) row"));
    expect(body).toContain('if (!(await canReach())) return { ok: false, line: { kind: "calm", text: needsSignalLine("category") } };');
    expect(body).toContain('if (!(await canReach())) return { ok: false, line: { kind: "calm", text: needsSignalLine(price === undefined ? "categoryRename" : "categoryEdit") } };');
    expect(body).toContain("const r = await createHouseholdCategory(name);");
    expect(body).toContain('if (!r.ok) return { ok: false, line: { kind: "error", text: categoryWriteError(r.error, "create") } };');
    expect(body).toContain('if (sheet.from === "add") { setNewItemCategory(name); setAddModalResetDone(false); }');
    expect(body).toContain("else setLandedCategory(name);");
    expect(body).not.toMatch(/setNewItemName/);   // New item keeps what was typed
    expect(APP).toContain('ref={cat.rawName === landedCategory ? landedCategoryRef : undefined}');
  });
});
test("New item: when the card it opened closes (any way), its ITEM field scrolls back into view in its own body (App.js)", () => {
  const APP = require("fs").readFileSync(require("path").join(__dirname, "..", "App.js"), "utf8");
  expect(APP).toMatch(/<input ref=\{newItemFieldRef\} className="modal-input" placeholder="e\.g\. Kombucha"/);
  const at = APP.indexOf("const prevCategorySheetRef = useRef(null);");
  expect(at).toBeGreaterThan(-1);
  const eff = APP.slice(at, APP.indexOf("}, [categorySheet]);", at));
  expect(eff).toMatch(/if \(!was \|\| categorySheet \|\| was\.from !== "add"\) return undefined;/);   // closed, and it came from New item
  expect(eff).toMatch(/f\.closest\("\.sheet-body"\)/);                                              // its own body, never the page
  expect(eff).not.toMatch(/scrollIntoView|window\.scroll/);
  expect(eff).toMatch(/requestAnimationFrame\(show\)/);
  expect(eff).toMatch(/setTimeout\(show, 400\)/);                                                     // again once the keyboard is down
});
