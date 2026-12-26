/* eslint-disable testing-library/no-node-access, testing-library/no-container */
import { render, fireEvent, act } from "@testing-library/react";
import { createRef } from "react";
import { AmountField, AllDone, SheetTotal, ListAllSet, HomeTotal, TRIP_TOTAL_CSS } from "./TripTotal";
import { tripWords } from "../lib/tripScore";

const type = (el, v) => { fireEvent.focus(el); fireEvent.input(el, { target: { value: v } }); };
const ask = (o = {}) => ({ place: "home", question: "How did we do?", scored: true, our: true, cents: null, draft: undefined, words: null, play: 0, onKeep: jest.fn(), onDraft: jest.fn(), ...o });
const words = (paidC, o) => tripWords({ paidC, goalC: 20000, our: true, ...o });
const shown = (c) => [...c.querySelectorAll(".tt-shown")].map((x) => x.textContent);
const asking = (c) => !c.querySelector(".tt-q").classList.contains("tt-gone");

describe("the amount field", () => {
  test("nothing is said while typing: every keystroke is a draft, one keep on the way out", () => {
    const a = ask();
    const { container } = render(<AllDone ask={a} onWrapUp={() => {}} />);
    const el = container.querySelector("input");
    ["1", "18", "185"].forEach((v) => type(el, v));
    expect(a.onDraft.mock.calls.map((x) => x[0])).toEqual([100, 1800, 18500]);
    expect(a.onKeep).not.toHaveBeenCalled();
    fireEvent.blur(el);
    expect(a.onKeep.mock.calls).toEqual([[18500, true]]);
    fireEvent.blur(el);
    expect(a.onKeep).toHaveBeenCalledTimes(1);
  });
  test("the amount is never in a value attribute, and the label is fixed words (session replay)", () => {
    const { container } = render(<AllDone ask={ask({ cents: 18500, words: words(18500) })} onWrapUp={() => {}} />);
    const el = container.querySelector("input");
    expect(el.value).toBe("185");
    expect(el.hasAttribute("value")).toBe(false);
    expect(el.getAttribute("aria-label")).toBe("Trip total, in dollars");
    expect([...el.attributes].map((x) => x.value).join(" ")).not.toMatch(/185/);
    type(el, "231"); fireEvent.blur(el);
    expect(el.outerHTML).not.toMatch(/231/);
  });
  test("Wrap up reads it itself, once: commit keeps, and leaving the screen doesn't keep it again", () => {
    const onKeep = jest.fn(), ref = createRef();
    const { container, unmount } = render(<AmountField ref={ref} id="x" onKeep={onKeep} onDraft={() => {}} />);
    type(container.querySelector("input"), "185");
    let r; act(() => { r = ref.current.commit(); });
    expect(r).toBe(true);
    unmount();
    expect(onKeep.mock.calls).toEqual([[18500, true]]);
  });
  test("leaving the screen with a number typed keeps it; an untouched field keeps nothing", () => {
    const onKeep = jest.fn();
    const one = render(<AmountField id="x" onKeep={onKeep} onDraft={() => {}} />);
    type(one.container.querySelector("input"), "24");
    one.unmount();
    expect(onKeep.mock.calls).toEqual([[2400, true]]);
    render(<AmountField id="x" cents={2400} onKeep={onKeep} onDraft={() => {}} />).unmount();
    expect(onKeep).toHaveBeenCalledTimes(1);
  });
  test("the app closed on a half-typed number: kept on the way back in", () => {
    const onKeep = jest.fn();
    render(<AmountField id="x" cents={null} draft={18500} onKeep={onKeep} onDraft={() => {}} />);
    expect(onKeep.mock.calls).toEqual([[18500, true]]);
  });
  test("cleared: no total", () => {
    const onKeep = jest.fn();
    const { container } = render(<AmountField id="x" cents={18500} onKeep={onKeep} onDraft={() => {}} />);
    type(container.querySelector("input"), ""); fireEvent.blur(container.querySelector("input"));
    expect(onKeep.mock.calls).toEqual([[null, true]]);
  });
  test("it never takes the focus on arrival", () => {
    const { container } = render(<AllDone ask={ask()} onWrapUp={() => {}} />);
    expect(document.activeElement).toBe(document.body);
    expect(container.querySelector("input").autofocus).toBe(false);
  });
});

describe("All done", () => {
  const text = (c) => [...c.querySelectorAll("h2, .tt-q, button")].map((x) => x.textContent);
  test("not asked: the heading and the button, nothing else", () => {
    const { container } = render(<AllDone ask={null} onWrapUp={() => {}} />);
    expect(container.textContent).toBe("All done.Wrap up trip →");
  });
  test("before a total: the question, no figure", () => {
    const { container } = render(<AllDone ask={ask()} onWrapUp={() => {}} />);
    expect(text(container)).toEqual(["All done.", "How did we do?", "Wrap up trip →"]);
    expect(shown(container)).toEqual([]);
    expect(container.querySelector("[role=status]").textContent).toBe("");
  });
  test("the answer: line 1 for the heading, line 2 for the question (P16); one spoken sentence, only while it is revealed", () => {
    const a = ask({ cents: 18500, words: words(18500), play: 3 });
    const { container, rerender } = render(<AllDone ask={a} onWrapUp={() => {}} />);
    expect(container.querySelector("h2").textContent).toBe("Great trip.");
    expect(asking(container)).toBe(false);
    expect(container.querySelector(".tt-asked .tt-shown").textContent).toBe("$15 under our goal.");
    expect(shown(container)).toEqual(["$15 under our goal."]);
    expect(container.querySelector("[role=status]").textContent).toBe("Great trip. $15 under our goal.");
    expect(container.querySelectorAll(".tt-in").length).toBe(2);
    expect(container.querySelector(".tt-draw")).not.toBeNull();
    rerender(<AllDone ask={{ ...a, play: 0 }} onWrapUp={() => {}} />);
    expect(container.querySelectorAll(".tt-in, .tt-draw, .tt-fade").length).toBe(0);
    expect(container.querySelector("[role=status]").textContent).toBe("");
  });
  test.each([[23100, "Life happens."], [2400, "Quick trip."], [20800, "Good trip."]])("%p cents: \"%s\" takes the place of All done.", (c, line) => {
    const { container } = render(<AllDone ask={ask({ cents: c, words: words(c) })} onWrapUp={() => {}} />);
    expect(container.querySelector("h2").textContent).toBe(line);
    expect(container.textContent).not.toContain("All done.");
    expect(shown(container)).not.toContain(line);
  });
  test("a second sentence goes under the amount; with no line 2 the question's place stays empty", () => {
    const { container, rerender } = render(<AllDone ask={ask({ cents: 20800, words: words(20800) })} onWrapUp={() => {}} />);
    expect(container.querySelector(".tt-asked .tt-shown").textContent).toBe("$8 over our goal.");
    expect(container.querySelector(".tt-result .tt-shown").textContent).toBe("That's close.");
    rerender(<AllDone ask={ask({ cents: 2400, words: words(2400) })} onWrapUp={() => {}} />);
    expect(asking(container)).toBe(false);
    expect(shown(container)).toEqual([]);
  });
  test("a correction: the question is back while the field has the focus, then the result again", () => {
    const { container } = render(<AllDone ask={ask({ cents: 20800, words: words(20800) })} onWrapUp={() => {}} />);
    const el = container.querySelector("input");
    fireEvent.focus(el);
    expect([container.querySelector("h2").textContent, asking(container), shown(container)]).toEqual(["All done.", true, []]);
    fireEvent.blur(el);
    expect([container.querySelector("h2").textContent, asking(container), shown(container)]).toEqual(["Good trip.", false, ["$8 over our goal.", "That's close."]]);
  });
  test("the \"$\" starts the line: the field is as wide as \"$\" and five digits, whatever is in it", () => {
    const { container } = render(<AllDone ask={ask()} onWrapUp={() => {}} />);
    expect(container.querySelector(".tt-room").textContent).toBe("$00000");
    expect(container.querySelector(".tt-rule").firstElementChild).toHaveClass("tt-cur");
    expect(TRIP_TOTAL_CSS).toMatch(/\.tt-rule \{ position: absolute; left: 0; top: 0; width: max-content; min-width: 100%; \}/);
  });
  test("no goal: Good to know. takes the heading's place", () => {
    const { container } = render(<AllDone ask={ask({ cents: 18500, scored: false, question: "What did it come to?", words: words(18500, { goalC: null }) })} onWrapUp={() => {}} />);
    expect(container.querySelector("h2").textContent).toBe("Good to know.");
  });
  test("top to bottom: the arc, the heading, the question, the amount, the result and its held room, the button (Dan's mockup)", () => {
    const order = (c) => [...c.querySelectorAll(".all-done-arc, h2, .tt-q, .tt-field, .tt-result, .all-done-btn")].map((x) => x.classList[0] || x.tagName);
    const want = ["all-done-arc", "H2", "tt-q", "tt-field", "tt-result", "all-done-btn"];
    const { container, rerender } = render(<AllDone ask={ask()} onWrapUp={() => {}} />);
    expect(order(container)).toEqual(want);
    expect(container.querySelectorAll(".tt-asked .tt-hold, .tt-result .tt-hold").length).toBe(2);
    rerender(<AllDone ask={ask({ cents: 18500, words: words(18500) })} onWrapUp={() => {}} />);
    expect(order(container)).toEqual(want);
    const sheet = render(<SheetTotal ask={ask()}><button className="all-done-btn">x</button></SheetTotal>).container;
    expect(order(sheet)).toEqual(want.slice(2));
  });
  test("the held room carries no real figure", () => {
    const { container } = render(<AllDone ask={ask()} onWrapUp={() => {}} />);
    container.querySelectorAll(".tt-hold").forEach((h) => { expect(h.textContent).not.toMatch(/[1-9]/); expect(h.getAttribute("aria-hidden")).toBe("true"); });
  });
  test("the Wrap up sheet: the same question and field over its own buttons; line 1 for the question, line 2 under the amount", () => {
    const { container } = render(<SheetTotal ask={ask({ cents: 18500, words: words(18500) })}><button>Roll 2 forward</button></SheetTotal>);
    expect(asking(container)).toBe(false);
    expect(container.querySelector(".tt-asked .tt-shown").textContent).toBe("Great trip.");
    expect(container.querySelector(".tt-result .tt-shown").textContent).toBe("$15 under our goal.");
    expect(render(<SheetTotal ask={null}><button>x</button></SheetTotal>).container.querySelector("input")).toBeNull();
  });
});

describe("the empty List and Home", () => {
  test("All set., when, and Add items; the shopper's result between them, the number first", () => {
    const r = { place: "home", words: words(18500), cents: 18500, play: 0, onKeep: jest.fn() };
    const { container } = render(<ListAllSet result={r} onAdd={() => {}} />);
    expect(container.querySelector(".tt-one").textContent).toBe("$185. Great trip.");
    fireEvent.click(container.querySelector(".tt-amount"));
    const el = container.querySelector("input");
    expect(document.activeElement).toBe(el);
    fireEvent.input(el, { target: { value: "208" } }); act(() => el.blur());
    expect(r.onKeep.mock.calls).toEqual([[20800]]);
    expect(container.querySelector("input")).toBeNull();
  });
  test("the reveal ending never takes the number, or its open field, out from under a tap", () => {
    const r = { place: "home", words: words(18500), cents: 18500, onKeep: jest.fn() };
    const { container, rerender } = render(<ListAllSet result={{ ...r, play: 3 }} onAdd={() => {}} />);
    const button = container.querySelector(".tt-amount");
    rerender(<ListAllSet result={{ ...r, play: 0 }} onAdd={() => {}} />);
    expect(container.querySelector(".tt-amount")).toBe(button);
    rerender(<ListAllSet result={{ ...r, play: 4 }} onAdd={() => {}} />);
    fireEvent.click(button);
    const field = container.querySelector("input");
    rerender(<ListAllSet result={{ ...r, play: 0 }} onAdd={() => {}} />);
    expect(container.querySelector("input")).toBe(field);
  });
  test("Home: the question, then line 1 alone with no figure", () => {
    const { container, rerender } = render(<HomeTotal ask={{ place: "home", question: "How did we do at Market Basket?", onKeep: () => {} }} />);
    expect(container.textContent).toMatch(/^How did we do at Market Basket\?/);
    rerender(<HomeTotal ask={{ line: "Great trip.", play: 0 }} />);
    expect(container.textContent).toBe("Great trip.");
  });
  test("Home's amount is its question's size, 16 px at least, with a 44 px tap area (P19); the others keep the large one", () => {
    const size = (sel) => TRIP_TOTAL_CSS.split("\n").find((l) => l.trim().startsWith(sel + " {")).match(/calc\((\d+)px \* \(1 \+ \(var\(--op-text-scale\) - 1\) \* ([\d.]+)\)\)/).slice(1);
    expect(size(".home.calm .calm-total .tt-field")).toEqual(size(".home.calm .calm-total-q"));
    expect(TRIP_TOTAL_CSS).toContain(".home.calm .calm-total .tt-field { margin: 6px 0 0; font-family: 'Newsreader', Georgia, serif; font-size: max(16px,");
    expect(TRIP_TOTAL_CSS).toMatch(/\.calm-total \.tt-field::before \{[^}]*height: 44px; min-height: 100%;/);
    expect(TRIP_TOTAL_CSS).toMatch(/\n  \.tt-field \{[^}]*font-size: calc\(28px \* \(1 \+ \(var\(--op-text-scale\) - 1\) \* 0\.4\)\)/);
  });
  test("Reduce Motion: nothing moves", () => expect(TRIP_TOTAL_CSS).toMatch(/prefers-reduced-motion: reduce\) \{ \.tt-draw path, \.tt-in \{ animation: none; \} \.tt-gone\.tt-fade \{ transition: none; \} \}/));
});
