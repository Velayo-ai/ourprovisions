/* eslint-disable testing-library/no-node-access --
   "+ New item" and the aisle groups are read by class (they carry no role of their own). */
// The Add view with ★ Staples on and nothing in it (Dan 2026-12-19, prompt eebfbef; one shared line 2026-12-20):
// "No staples yet. In Add to our list, swipe left on anything you always buy and tap Staple." with "Show everything"
// (Staples off), and no "+ New item" in that state. The sideways Staples screen's "how" line is the same constant. Every other
// empty state stays as it was. Rendered through ListPicker itself, with the feeder App builds.
import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { ListPicker } from "../App";
import { STAPLES_EMPTY_NOTE } from "./oneAdd";
import { STAPLES_EMPTY_LINE, LANDSCAPE_EMPTY } from "./landscapeStaples";

// App.js pulls in the RUM libraries; jest hoists these above the imports.
jest.mock("@splunk/otel-web", () => ({ __esModule: true, default: { init: () => {}, setGlobalAttributes: () => {} } }));
jest.mock("@splunk/otel-web-session-recorder", () => ({ __esModule: true, default: { init: () => {} } }));

const fs = require("fs");
const path = require("path");
const APP = fs.readFileSync(path.join(__dirname, "..", "App.js"), "utf8");

const picker = (feeder) => render(
  <ListPicker search={{ open: true, show: () => {}, hide: () => {}, inputRef: React.createRef(), viewRef: React.createRef(), viewBox: null, setViewBox: () => {} }} items={[]} statusOf={() => "off"} hiddenFor={() => null}
    onAdd={() => {}} onCreate={() => {}} onReveal={() => {}} onUndo={() => {}} onTapListed={() => {}} onClosed={() => {}}
    feeder={{ sections: [], flat: [], organize: "aisle", layout: "list", onNewItem: () => {}, aisles: [], qtyOf: () => 0, ...feeder }} />,
);

describe("the empty Staples view", () => {
  test("the copy is fixed text, no names", () => {
    expect(STAPLES_EMPTY_NOTE).toEqual({ text: "No staples yet. In Add to our list, swipe left on anything you always buy and tap Staple.", link: "Show everything" });
  });

  test("one line for both views: the upright note and the sideways screen's \"how\" line are the same constant", () => {
    expect(STAPLES_EMPTY_LINE).toBe("No staples yet. In Add to our list, swipe left on anything you always buy and tap Staple.");
    expect(STAPLES_EMPTY_NOTE.text).toBe(STAPLES_EMPTY_LINE);
    expect(LANDSCAPE_EMPTY.how).toBe(STAPLES_EMPTY_LINE);
    // the line is written once, in landscapeStaples.js; oneAdd.js takes it from there
    const LIB = (f) => fs.readFileSync(path.join(__dirname, f), "utf8");
    expect(LIB("oneAdd.js")).not.toContain("No staples yet.");
    expect(LIB("oneAdd.js")).toContain('import { STAPLES_EMPTY_LINE } from "./landscapeStaples";');
    expect(LIB("landscapeStaples.js").split("No staples yet.")).toHaveLength(2);
    expect(STAPLES_EMPTY_LINE).not.toMatch(/Browse/);
  });

  test("Staples on, nothing to show: the line, \"Show everything\" turning Staples off, and no \"+ New item\"", () => {
    let staples = true;
    picker({ emptyNote: { ...STAPLES_EMPTY_NOTE, onLink: () => { staples = false; }, noCreate: true } });
    expect(screen.getByText(STAPLES_EMPTY_LINE)).toBeTruthy();
    expect(screen.queryByText("Nothing here yet.")).toBeNull();
    expect(screen.queryByText("+ New item")).toBeNull();
    const link = screen.getByRole("button", { name: "Show everything" });
    fireEvent.click(link);
    expect(staples).toBe(false);
    // no aria-label in the note: it reads as its text
    const note = screen.getByRole("note");
    expect(note.querySelectorAll("[aria-label]")).toHaveLength(0);
  });

  test("every other empty state stays: no note → \"Nothing here yet.\" and \"+ New item\"", () => {
    picker({ emptyNote: null });
    expect(screen.getByText("Nothing here yet.")).toBeTruthy();
    expect(screen.getByText("+ New item")).toBeTruthy();
  });

  test("the one-aisle intersection keeps its own line and its \"+ New item\"", () => {
    picker({ emptyNote: { text: "No Dairy staples yet. Star one to keep it up front.", link: "Show all Dairy", onLink: () => {} } });
    expect(screen.getByText("No Dairy staples yet. Star one to keep it up front.")).toBeTruthy();
    expect(screen.getByText("+ New item")).toBeTruthy();
  });

  test("with something to show, \"+ New item\" stays even while the note is set", () => {
    const item = { id: "i1", name: "Milk" };
    picker({ sections: [{ rawName: "Dairy", name: "Dairy", items: [item] }], flat: [item], emptyNote: { ...STAPLES_EMPTY_NOTE, onLink: () => {}, noCreate: true } });
    expect(screen.queryByText(STAPLES_EMPTY_LINE)).toBeNull();
    expect(screen.getByText("+ New item")).toBeTruthy();
  });

  test("App wires it: Staples on and no blocks → the note with Staples off and noCreate; the one-aisle line first", () => {
    const at = APP.indexOf("const feederEmptyNote = ");
    const block = APP.slice(at, APP.indexOf("const feeder = ONE_ADD_ENABLED ? {", at));
    expect(block).toContain("} : ONE_ADD_ENABLED && stapleFilter && categoryBlocks.length === 0 ? {");
    expect(block).toContain("...STAPLES_EMPTY_NOTE,");
    expect(block).toContain("noCreate: true,");
    expect(block.match(/onLink: \(\) => setStapleFilter\(false\),/g)).toHaveLength(2);
    expect(block.indexOf("railOneCat.length === 1")).toBeLessThan(block.indexOf("...STAPLES_EMPTY_NOTE"));
    expect(APP).toContain("{!(groups.length === 0 && feeder.emptyNote?.noCreate) && (");
    expect(APP).toContain("emptyNote: feederEmptyNote,");
  });
});
