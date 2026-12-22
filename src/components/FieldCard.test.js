/* eslint-disable testing-library/no-node-access, testing-library/no-unnecessary-act, testing-library/render-result-naming-convention --
   the card is portalled and read by its classes and focus (the walks' handles); the submit's await is the act. */
// The field card's shell under another prefix (the New place card, 2026-12-21, prompt 23093b7). CategorySheet.test covers
// the card as New / Rename category; this covers New place's wiring in App.js and the card as Places opens it.
import { render, fireEvent, act } from "@testing-library/react";
import { FieldCard } from "./FieldCard";
import { sheetOverlayOf } from "../hooks/useKeyboardLift";

const APP = require("fs").readFileSync(require("path").join(__dirname, "..", "App.js"), "utf8");
const scrim = () => document.querySelector(".modal-overlay.op-card-scrim.op-place-scrim");
const card = () => document.querySelector(".op-place-scrim > .modal.op-card.op-place-sheet");
const field = () => card().querySelector("input.op-place-sheet-field");
const go = () => card().querySelector(".op-place-sheet-go");

const mountPlace = (onSubmit = jest.fn(async () => ({ ok: true }))) => {
  const onClose = jest.fn();
  const frame = document.createElement("div"); frame.className = "phone-frame"; document.body.appendChild(frame);
  const opener = document.createElement("button"); opener.textContent = "+ Create new place"; frame.appendChild(opener); opener.focus();
  const r = render(
    <FieldCard classPrefix="op-place" titleId="op-place-sheet-title" title="New place" label="Place" placeholder="e.g. Lake house"
      button="Create" busyLabel="Creating…" check={(t) => (t.trim() ? null : { kind: "empty" })}
      closeButton={<button aria-label="Close" onClick={onClose}>✕</button>} onClose={onClose} onSubmit={onSubmit} />);
  return { ...r, onClose, onSubmit, frame, opener };
};
afterEach(() => { document.querySelectorAll(".phone-frame").forEach((f) => f.remove()); });

test("Places' + Create new place opens the card (no inline field low in the sheet); its words have no \"name\"", () => {
  const at = APP.indexOf(">+ Create new place</button>");
  expect(at).toBeGreaterThan(-1);
  const after = APP.slice(at, at + 1600);
  expect(after).toMatch(/\{creating && \(\s*<FieldCard classPrefix="op-place"/);
  expect(after).toMatch(/label="Place"/);
  expect(APP).toMatch(/const NEW_PLACE_CARD = \{ title: "New place", placeholder: "e\.g\. Lake house", button: "Create", busy: "Creating…"/);
  expect(APP).not.toMatch(/newHouseholdName|creatingInFlight/);       // the card owns the text and the busy state
  const words = APP.slice(APP.indexOf("const NEW_PLACE_CARD"), APP.indexOf("\n", APP.indexOf("const NEW_PLACE_CARD")));
  expect(words.replace(/failed: "[^"]*"/, "")).not.toMatch(/name/i);
});

test("the card: the app's scrim at the top, over the frame, the keyboard hook leaves it alone; field focused, Create waits", () => {
  const { frame } = mountPlace();
  expect(scrim().parentElement).toBe(frame);
  expect(scrim().hasAttribute("data-op-own-keyboard")).toBe(true);
  expect(sheetOverlayOf(field())).toBeNull();
  expect(card().getAttribute("role")).toBe("dialog");
  expect(document.getElementById(card().getAttribute("aria-labelledby")).textContent).toBe("New place");
  expect(field().getAttribute("aria-label")).toBe("Place");
  expect(field().getAttribute("placeholder")).toBe("e.g. Lake house");
  expect(field().getAttribute("autocomplete")).toBe("off");
  expect(document.activeElement).toBe(field());
  expect(go().disabled).toBe(true);
  expect([...card().querySelector(".op-place-sheet-btns").children].map((b) => b.textContent)).toEqual(["Cancel", "Create"]);
  expect(card().querySelector(".op-place-sheet-help")).toBeNull();
});

test("Create sends the trimmed text; a failure shows its line and keeps the card; Cancel saves nothing and gives the focus back", async () => {
  const onSubmit = jest.fn(async () => ({ ok: false, line: { kind: "error", text: "Couldn't create the place. Try again." } }));
  const { onClose, opener, unmount } = mountPlace(onSubmit);
  fireEvent.change(field(), { target: { value: "  Lake house " } });
  expect(go().disabled).toBe(false);
  await act(async () => { fireEvent.click(go()); });
  expect(onSubmit).toHaveBeenCalledWith("Lake house");
  expect(card().querySelector(".op-place-sheet-line.is-error").textContent).toBe("Couldn't create the place. Try again.");
  fireEvent.click(card().querySelector(".op-place-sheet-cancel"));
  expect(onClose).toHaveBeenCalledTimes(1);
  unmount();
  expect(document.activeElement).toBe(opener);
});
