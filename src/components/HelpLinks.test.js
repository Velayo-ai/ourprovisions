import { render, screen, fireEvent, createEvent } from "@testing-library/react";
import { HelpGroup, WelcomeLinks } from "./HelpLinks";
import { needsSignalLine } from "../lib/offlineMode";

const tap = (el) => { const e = createEvent.click(el); fireEvent(el, e); return e.defaultPrevented; };
const links = () => screen.getAllByRole("link");

test("the Help group: three rows, in order, to the website, each in a new tab", () => {
  render(<HelpGroup offline={false} onNeedsSignal={() => {}} />);
  expect(screen.getByRole("group", { name: "Help" })).toBeInTheDocument();
  expect(links().map((a) => [a.textContent, a.getAttribute("href")])).toEqual([
    ["Help & support→", "https://velayo.ai/support"],
    ["Privacy policy→", "https://velayo.ai/privacy"],
    ["Terms of service→", "https://velayo.ai/terms"],
  ]);
  links().forEach((a) => { expect(a).toHaveAttribute("target", "_blank"); expect(a).toHaveAttribute("rel", "noopener"); });
});

test("signed out: one line, Privacy · Terms · Support, each in a new tab", () => {
  render(<WelcomeLinks offline={false} onNeedsSignal={() => {}} />);
  expect(screen.getByRole("navigation").textContent).toBe("Privacy·Terms·Support");
  expect(links().map((a) => a.getAttribute("href"))).toEqual(["https://velayo.ai/privacy", "https://velayo.ai/terms", "https://velayo.ai/support"]);
  links().forEach((a) => { expect(a).toHaveAttribute("target", "_blank"); expect(a).toHaveAttribute("rel", "noopener"); });
});

test.each([["Profile", HelpGroup], ["signed out", WelcomeLinks]])("%s: off grid a tap opens nothing and says so; with signal it opens", (_name, Links) => {
  const say = jest.fn();
  const { rerender } = render(<Links offline onNeedsSignal={say} />);
  links().forEach((a) => expect(tap(a)).toBe(true));
  expect(say).toHaveBeenCalledTimes(3);
  rerender(<Links offline={false} onNeedsSignal={say} />);
  links().forEach((a) => expect(tap(a)).toBe(false));
  expect(say).toHaveBeenCalledTimes(3);
});

test("the words", () => { expect(needsSignalLine("link")).toBe("Needs signal for now"); });
