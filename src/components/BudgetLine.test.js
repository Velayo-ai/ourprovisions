import { act, render, screen } from "@testing-library/react";
import { ListMoney, SheetMoney, SAY_AFTER_MS } from "./BudgetLine";

const amounts = (el) => [...el.querySelectorAll("*")].flatMap((n) => [...n.attributes]).filter((a) => /\$|\d{2}/.test(a.value));

test("the List's line is a button named 'Shopping budget' plus its own words; no amount in any attribute", () => {
  const onOpen = jest.fn();
  const { container } = render(<ListMoney text="About $15 · $185 left" onOpen={onOpen} />);
  screen.getByRole("button", { name: "Shopping budget About $15 · $185 left" }).click();
  expect(onOpen).toHaveBeenCalledTimes(1);
  expect(amounts(container)).toEqual([]);
});

test("on an event's own pill it is plain text; with no words there is nothing", () => {
  const { container, rerender } = render(<ListMoney text="About $15" />);
  expect(screen.queryByRole("button")).toBeNull();
  expect(container).toHaveTextContent("About $15");
  rerender(<ListMoney text={null} />);
  expect(container).toBeEmptyDOMElement();
});

test("the add sheet's line shows each change at once and says only the last, after a pause", () => {
  jest.useFakeTimers();
  try {
    const { container, rerender } = render(<SheetMoney text="About $15 so far" />);
    const shown = () => container.querySelector(".sheet-money").textContent, said = () => screen.getByRole("status").textContent;
    expect(said()).toBe("About $15 so far");
    rerender(<SheetMoney text="About $20 so far" />);
    act(() => { jest.advanceTimersByTime(SAY_AFTER_MS - 100); });
    rerender(<SheetMoney text="About $25 so far" />);
    expect(shown()).toBe("About $25 so far");
    act(() => { jest.advanceTimersByTime(SAY_AFTER_MS - 100); });
    expect(said()).toBe("About $15 so far");
    act(() => { jest.advanceTimersByTime(200); });
    expect(said()).toBe("About $25 so far");
    expect(amounts(container)).toEqual([]);
  } finally { jest.useRealTimers(); }
});
