import { act, render, screen } from "@testing-library/react";
import { GoalProgress, ListMoney, SheetMoney, SAY_AFTER_MS } from "./BudgetLine";

const amounts = (el) => [...el.querySelectorAll("*")].flatMap((n) => [...n.attributes]).filter((a) => /\$|\d{2}/.test(a.value));

test("the List's line is a button named 'Shopping budget' plus its own words; no amount in any attribute", () => {
  const onOpen = jest.fn();
  const { container } = render(<ListMoney text="Estimate $15 · $185 remaining" onOpen={onOpen} />);
  screen.getByRole("button", { name: "Shopping budget Estimate $15 · $185 remaining" }).click();
  expect(container).toHaveTextContent(/remaining\s›$/);
  expect(onOpen).toHaveBeenCalledTimes(1);
  expect(amounts(container)).toEqual([]);
});

test("on an event's own pill it is plain text; with no words there is nothing", () => {
  const { container, rerender } = render(<ListMoney text="Estimate $15" />);
  expect(screen.queryByRole("button")).toBeNull();
  expect(container).toHaveTextContent("Estimate $15");
  rerender(<ListMoney text={null} />);
  expect(container).toBeEmptyDOMElement();
});

test("the add sheet's line is the same button (L7), its › never read out; plain text with nothing to open", () => {
  const onOpen = jest.fn();
  const { container, rerender } = render(<SheetMoney text="Set a goal" onOpen={onOpen} />);
  screen.getByRole("button", { name: "Shopping budget Set a goal" }).click();
  expect(onOpen).toHaveBeenCalledTimes(1);
  expect(screen.getByRole("status")).toHaveTextContent(/^Set a goal$/);
  expect(amounts(container)).toEqual([]);
  rerender(<SheetMoney text="Estimate $15" />);
  expect(screen.queryByRole("button")).toBeNull();
  expect(container).not.toHaveTextContent("›");
});

test("the add sheet's line shows each change at once and says only the last, after a pause", () => {
  jest.useFakeTimers();
  try {
    const { container, rerender } = render(<SheetMoney text="Estimate $15 so far" />);
    const shown = () => container.querySelector(".sheet-money").textContent, said = () => screen.getByRole("status").textContent;
    expect(said()).toBe("Estimate $15 so far");
    rerender(<SheetMoney text="Estimate $20 so far" />);
    act(() => { jest.advanceTimersByTime(SAY_AFTER_MS - 100); });
    rerender(<SheetMoney text="Estimate $25 so far" />);
    expect(shown()).toBe("Estimate $25 so far");
    act(() => { jest.advanceTimersByTime(SAY_AFTER_MS - 100); });
    expect(said()).toBe("Estimate $15 so far");
    act(() => { jest.advanceTimersByTime(200); });
    expect(said()).toBe("Estimate $25 so far");
    expect(amounts(container)).toEqual([]);
  } finally { jest.useRealTimers(); }
});

test("only 'Set a goal' is teal, on both lines; with a goal nothing is (L14)", () => {
  for (const Line of [ListMoney, SheetMoney]) {
    const { container, rerender, unmount } = render(<Line text="Estimate $10 · Set a goal" onOpen={() => {}} />);
    expect([...container.querySelectorAll(".money-set")].map((e) => e.textContent)).toEqual(["Set a goal"]);
    rerender(<Line text="Estimate $10 · $140 remaining" onOpen={() => {}} />);
    expect(container.querySelector(".money-set")).toBeNull();
    unmount();
  }
});

test("the goal sheet's top: the words and a bar, red-brown when over; nothing with no goal (L15, L16)", () => {
  const { container, rerender } = render(<GoalProgress progress={{ words: "Estimate $60 · $140 remaining", over: false, pct: 30 }} />);
  expect(container).toHaveTextContent(/^Estimate \$60 · \$140 remaining$/);
  expect(container.querySelector(".bl-fill").style.width).toBe("30%");
  rerender(<GoalProgress progress={{ words: "Estimate $213 · $13 over goal", over: true, pct: 100 }} />);
  expect(container.querySelector(".bl-bar.over")).not.toBeNull();
  rerender(<GoalProgress progress={null} />);
  expect(container).toBeEmptyDOMElement();
});
