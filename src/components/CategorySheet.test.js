// The Category sheet (2026-12-20, prompt 11922e9): New category and Rename category in their own full-screen sheet, like
// New ask — the field and its button at the top, never low in a long sheet.
import { render, screen, fireEvent, act } from "@testing-library/react";
import { CategorySheet, categorySheetProblem, CATEGORY_PLACEHOLDER, CATEGORY_SHEET_COPY, CATEGORY_MAX } from "./CategorySheet";

const NAMES = ["Produce", "Dairy", "Boat Stores", "Kids' Snacks"];
const BUILT_IN = (n) => ["produce", "dairy", "bakery & bread", "other"].includes(String(n).trim().toLowerCase());
const LINE = "That's one of the built-in categories.";
const sheet = () => document.querySelector(".ask-editor.op-cat-sheet");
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

test("New ask's shell: a full-screen .ask-editor dialog in the app's frame (no scroller around it), ✕ and the title in its head", () => {
  const frame = document.createElement("div");
  frame.className = "phone-frame";
  document.body.appendChild(frame);
  mount();
  expect(sheet()).not.toBeNull();
  expect(sheet().parentElement).toBe(frame);
  expect(sheet().getAttribute("role")).toBe("dialog");
  expect(sheet().getAttribute("aria-label")).toBe("New category");
  const head = sheet().querySelector(".ask-editor-head");
  expect(head.querySelector("h2").textContent).toBe(CATEGORY_SHEET_COPY.new.title);
  expect(head.querySelector('[aria-label="Close"]')).not.toBeNull();
  expect(sheet().querySelector("style").textContent).toMatch(/\.ask-editor \{ position: fixed; inset: 0;/);
  frame.remove();
});
test("with no frame in the page, <body>", () => {
  mount();
  expect(sheet().parentElement).toBe(document.body);
});

test("New: one field at the top, focused, nothing for AutoFill to read as a name; Create directly under it", () => {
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
  const visible = [...sheet().children].filter((n) => n.tagName !== "STYLE").map((n) => n.textContent).join(" ");
  expect(visible).toBe("✕New category Create");                       // no visible label, so none says "name"
  const body = sheet().querySelector(".ask-editor-body");
  expect(body.firstElementChild).toBe(f);                             // the first thing under the title
  const go = screen.getByRole("button", { name: "Create" });
  expect(f.compareDocumentPosition(go) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(body.children.length).toBe(2);                               // field, button (the line only when there is one)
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
  expect(field().getAttribute("aria-describedby")).toBe(line.id);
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
  expect(sheet().getAttribute("aria-label")).toBe("Rename category");
  expect(sheet().querySelector("h2").textContent).toBe("Rename category");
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
    expect(body).toContain('if (!(await canReach())) return { ok: false, line: { kind: "calm", text: needsSignalLine("categoryRename") } };');
    expect(body).toContain("const r = await createHouseholdCategory(name);");
    expect(body).toContain('if (!r.ok) return { ok: false, line: { kind: "error", text: categoryWriteError(r.error, "create") } };');
    expect(body).toContain('if (sheet.from === "add") { setNewItemCategory(name); setAddModalResetDone(false); }');
    expect(body).toContain("else setLandedCategory(name);");
    expect(body).not.toMatch(/setNewItemName/);   // New item keeps what was typed
    expect(APP).toContain('ref={cat.rawName === landedCategory ? landedCategoryRef : undefined}');
  });
});
