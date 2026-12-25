/* eslint-disable testing-library/no-node-access, testing-library/no-container */
import { render, fireEvent, act } from "@testing-library/react";
import { createRef } from "react";
import { AmountField, AllDone, SheetTotal, ListAllSet, HomeTotal, EmptyList, TRIP_TOTAL_CSS } from "./TripTotal";
import { tripWords } from "../lib/tripScore";

const type = (el, v) => { fireEvent.focus(el); fireEvent.input(el, { target: { value: v } }); };
const ask = (o = {}) => ({ place: "home", question: "How did we do?", scored: true, our: true, guess: true, cents: null, draft: undefined, words: null, play: 0, onKeep: jest.fn(), onDraft: jest.fn(), ...o });
const words = (paidC, o) => tripWords({ paidC, goalC: 20000, plannedC: 19000, our: true, ...o });
const shown = (c) => [...c.querySelectorAll(".tt-shown span")].map((x) => x.textContent);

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
  test("great takes the heading's place; the question stays; one spoken sentence, only while it is revealed", () => {
    const a = ask({ cents: 18500, words: words(18500), play: 3 });
    const { container, rerender } = render(<AllDone ask={a} onWrapUp={() => {}} />);
    expect(text(container)).toEqual(["Great trip.", "How did we do?", "Wrap up trip →"]);
    expect(shown(container)).toEqual(["$15 under our goal.", "Our list guessed about $190."]);
    expect(container.querySelector("[role=status]").textContent).toBe("Great trip. $15 under our goal. Our list guessed about $190.");
    expect(container.querySelectorAll(".tt-in").length).toBe(3);
    expect(container.querySelector(".tt-draw")).not.toBeNull();
    rerender(<AllDone ask={{ ...a, play: 0 }} onWrapUp={() => {}} />);
    expect(container.querySelectorAll(".tt-in, .tt-draw").length).toBe(0);
    expect(container.querySelector("[role=status]").textContent).toBe("");
  });
  test.each([[23100, "Life happens."], [2400, "Quick trip."], [20800, "Good trip."]])("%p cents: \"%s\" takes the place of All done.", (c, line) => {
    const { container } = render(<AllDone ask={ask({ cents: c, words: words(c) })} onWrapUp={() => {}} />);
    expect(container.querySelector("h2").textContent).toBe(line);
    expect(container.textContent).not.toContain("All done.");
    expect(shown(container)).not.toContain(line);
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
    expect(container.querySelectorAll(".tt-result .tt-hold").length).toBe(2);
    rerender(<AllDone ask={ask({ cents: 18500, words: words(18500) })} onWrapUp={() => {}} />);
    expect(order(container)).toEqual(want);
    const sheet = render(<SheetTotal ask={ask()}><button className="all-done-btn">x</button></SheetTotal>).container;
    expect(order(sheet)).toEqual(want.slice(2));
  });
  test("the held room carries no real figure", () => {
    const { container } = render(<AllDone ask={ask()} onWrapUp={() => {}} />);
    container.querySelectorAll(".tt-hold").forEach((h) => { expect(h.textContent).not.toMatch(/[1-9]/); expect(h.getAttribute("aria-hidden")).toBe("true"); });
  });
  test("the Wrap up sheet: the same question and field over its own buttons; line 1 is always there", () => {
    const { container } = render(<SheetTotal ask={ask({ cents: 18500, words: words(18500) })}><button>Roll 2 forward</button></SheetTotal>);
    expect(shown(container)).toEqual(["Great trip.", "$15 under our goal.", "Our list guessed about $190."]);
    expect(render(<SheetTotal ask={null}><button>x</button></SheetTotal>).container.querySelector("input")).toBeNull();
  });
});

describe("the empty List and Home", () => {
  const at = new Date().toISOString();
  test("All set., when, and Add items; the shopper's result between them, the number first", () => {
    const r = { place: "home", words: words(18500), cents: 18500, play: 0, onKeep: jest.fn() };
    const a = render(<ListAllSet shoppedAt={at} onAdd={() => {}} />).container;
    expect(a.textContent).toBe("All set.Shopped today.Add items");
    const { container } = render(<ListAllSet shoppedAt={at} result={r} onAdd={() => {}} />);
    expect(container.querySelector(".tt-one").textContent).toBe("$185. Great trip.");
    fireEvent.click(container.querySelector(".tt-amount"));
    const el = container.querySelector("input");
    expect(document.activeElement).toBe(el);
    fireEvent.input(el, { target: { value: "208" } }); act(() => el.blur());
    expect(r.onKeep.mock.calls).toEqual([[20800]]);
    expect(container.querySelector("input")).toBeNull();
  });
  test("the reveal ending never takes the number, or its open field, out from under a tap", () => {
    const r = { place: "home", words: words(18500), cents: 18500, onKeep: jest.fn() }, at = new Date().toISOString();
    const { container, rerender } = render(<ListAllSet shoppedAt={at} result={{ ...r, play: 3 }} onAdd={() => {}} />);
    const button = container.querySelector(".tt-amount");
    rerender(<ListAllSet shoppedAt={at} result={{ ...r, play: 0 }} onAdd={() => {}} />);
    expect(container.querySelector(".tt-amount")).toBe(button);
    rerender(<ListAllSet shoppedAt={at} result={{ ...r, play: 4 }} onAdd={() => {}} />);
    fireEvent.click(button);
    const field = container.querySelector("input");
    rerender(<ListAllSet shoppedAt={at} result={{ ...r, play: 0 }} onAdd={() => {}} />);
    expect(container.querySelector("input")).toBe(field);
  });
  test("Home: the question, then line 1 alone with no figure", () => {
    const { container, rerender } = render(<HomeTotal ask={{ place: "home", question: "How did we do at Market Basket?", onKeep: () => {} }} />);
    expect(container.textContent).toMatch(/^How did we do at Market Basket\?/);
    rerender(<HomeTotal ask={{ line: "Great trip.", play: 0 }} />);
    expect(container.textContent).toBe("Great trip.");
  });
  test("the guide is held while the last trip isn't known, at most 4 s, and never shows over All set.", () => {
    jest.useFakeTimers();
    const L = (state) => <EmptyList state={state} allSet={<i>set</i>} guide={<i>guide</i>} />;
    const { container, rerender } = render(L(null));
    expect(container.textContent).toBe("");
    rerender(L("shopped")); expect(container.textContent).toBe("set");
    rerender(L("build")); expect(container.textContent).toBe("guide");
    rerender(L(null)); expect(container.textContent).toBe("");
    act(() => { jest.advanceTimersByTime(4100); });
    expect(container.textContent).toBe("guide");
    jest.useRealTimers();
  });
  test("Reduce Motion: nothing moves", () => expect(TRIP_TOTAL_CSS).toMatch(/prefers-reduced-motion: reduce\) \{ \.tt-draw path, \.tt-in \{ animation: none; \} \}/));
});
