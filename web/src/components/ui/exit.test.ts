// @vitest-environment jsdom
import { act, cleanup, render, renderHook, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createElement, Fragment } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TimeField } from "../../event/TimeField";
import { ConfirmDialog } from "./ConfirmDialog";
import { Dialog } from "./Dialog";
import { useExit, type ExitOptions } from "./exit";
import { Menu } from "./Menu";
import { Popover } from "./Popover";
import { Sheet } from "./Sheet";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function setup(initial: ExitOptions = {}) {
  const onClose = vi.fn();
  const hook = renderHook((options: ExitOptions) => useExit(onClose, options), { initialProps: initial });
  return { onClose, hook };
}

describe("useExit", () => {
  it("plays the exit first and tells the owner when it has settled", () => {
    const { onClose, hook } = setup();
    act(() => hook.result.current.dismiss());
    expect(hook.result.current.open).toBe(false);
    expect(onClose).not.toHaveBeenCalled();
    act(() => hook.result.current.settle(false));
    expect(onClose).toHaveBeenCalledOnce();
    expect(hook.result.current.open).toBe(true);
  });

  it("ignores an open settling and a close it didn't start", () => {
    const { onClose, hook } = setup();
    act(() => hook.result.current.settle(true));
    act(() => hook.result.current.settle(false));
    expect(onClose).not.toHaveBeenCalled();
  });

  it("opens again when the owner points it at something new during the exit", () => {
    const first = {};
    const { onClose, hook } = setup({ owner: first });
    act(() => hook.result.current.dismiss());
    expect(hook.result.current.open).toBe(false);
    hook.rerender({ owner: {} });
    expect(hook.result.current.open).toBe(true);
    act(() => hook.result.current.settle(false));
    expect(onClose).not.toHaveBeenCalled();
    hook.rerender({ owner: first });
    expect(hook.result.current.open).toBe(true);
  });

  it("closes at once for an owner that keeps it mounted and closes it through open", () => {
    const { onClose, hook } = setup({ open: false });
    hook.rerender({ open: true });
    act(() => hook.result.current.dismiss());
    expect(onClose).toHaveBeenCalledOnce();
    expect(hook.result.current.open).toBe(true);
    hook.rerender({ open: false });
    expect(hook.result.current.open).toBe(false);
  });
});

// The browser's stack: a close request goes to the newest live watcher, which dies unless it is prevented.
const watchers: FakeWatcher[] = [];
let made = 0;

class FakeWatcher extends EventTarget {
  constructor() {
    super();
    made += 1;
    watchers.push(this);
  }
  destroy() {
    const at = watchers.indexOf(this);
    if (at >= 0) watchers.splice(at, 1);
  }
}

function back(cancelable = true) {
  act(() => {
    const top = watchers.at(-1);
    if (!top) return;
    const event = new Event("cancel", { cancelable });
    top.dispatchEvent(event);
    if (event.defaultPrevented) return;
    top.destroy();
    top.dispatchEvent(new Event("close"));
  });
}

const ANDROID = "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36";
const DESKTOP = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36";

function browser(userAgent: string) {
  watchers.length = 0;
  made = 0;
  vi.stubGlobal("CloseWatcher", FakeWatcher);
  vi.spyOn(navigator, "userAgent", "get").mockReturnValue(userAgent);
}

const form = (onClose: () => void) =>
  createElement(Dialog, { key: "form", open: true, onClose, title: "New event", children: "Fields" });

const confirm = (onClose: () => void, onConfirm: () => Promise<void> = () => Promise.resolve()) =>
  createElement(ConfirmDialog, {
    key: "confirm",
    open: true,
    onClose,
    onConfirm,
    title: "Discard changes",
    message: "Sure?",
    confirmLabel: "Discard",
    pendingLabel: "Discarding…",
  });

describe("Back on Android", () => {
  it.each([
    ["a dialog", (onClose: () => void) => form(onClose)],
    [
      "a popover",
      (onClose: () => void) =>
        createElement(Popover, { anchor: document.body, onClose, label: "x", children: "In it" }),
    ],
    ["a sheet", (onClose: () => void) => createElement(Sheet, { onClose, labelledBy: "x", children: "In it" })],
    ["a confirm dialog", (onClose: () => void) => confirm(onClose)],
  ])("closes %s once", async (_name, element) => {
    browser(ANDROID);
    const onClose = vi.fn();
    render(element(onClose));
    expect(watchers).toHaveLength(1);
    back();
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("closes a menu, which can be opened again", async () => {
    browser(ANDROID);
    const user = userEvent.setup();
    render(
      createElement(Menu, {
        label: "Views",
        trigger: "View",
        sections: [{ items: [{ label: "Day", onSelect: () => undefined }] }],
      }),
    );
    expect(watchers).toHaveLength(0);
    await user.click(screen.getByRole("button", { name: "View" }));
    await screen.findByRole("menu");
    back();
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
    expect(watchers).toHaveLength(0);
    await user.click(screen.getByRole("button", { name: "View" }));
    expect(await screen.findByRole("menu")).toBeTruthy();
  });

  it("closes a confirm dialog over the form first, and the form second", async () => {
    browser(ANDROID);
    const closeForm = vi.fn();
    const closeConfirm = vi.fn();
    const view = render(createElement(Fragment, null, form(closeForm)));
    view.rerender(createElement(Fragment, null, form(closeForm), confirm(closeConfirm)));
    back();
    await waitFor(() => expect(closeConfirm).toHaveBeenCalledOnce());
    expect(closeForm).not.toHaveBeenCalled();
    view.rerender(createElement(Fragment, null, form(closeForm)));
    back();
    await waitFor(() => expect(closeForm).toHaveBeenCalledOnce());
    expect(closeConfirm).toHaveBeenCalledOnce();
  });

  it.each([
    ["the browser lets it be refused", true],
    ["the browser closes the watcher anyway", false],
  ])("keeps a working confirm dialog open when %s", async (_name, cancelable) => {
    browser(ANDROID);
    const user = userEvent.setup();
    let release: () => void = () => undefined;
    const working = () => new Promise<void>((resolve) => (release = resolve));
    const onClose = vi.fn();
    render(confirm(onClose, working));
    await user.click(await screen.findByRole("button", { name: "Discard" }));
    back(cancelable);
    back(cancelable);
    expect(screen.getByRole("alertdialog")).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
    expect(watchers).toHaveLength(1);
    await act(async () => release());
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
  });

  it("closes the list of times first and the form second", async () => {
    browser(ANDROID);
    const user = userEvent.setup();
    const onClose = vi.fn();
    const field = createElement(TimeField, {
      value: "10:00",
      label: "Start time",
      options: () => [{ value: "10:00", label: "10:00" }],
      onChange: () => undefined,
    });
    render(createElement(Dialog, { open: true, onClose, title: "New event", children: field }));
    await user.click(screen.getByRole("combobox", { name: "Start time" }));
    expect(screen.getByRole("listbox")).toBeTruthy();
    back();
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
    back();
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
  });

  it("makes no watcher on a computer, where Esc closes as before", async () => {
    browser(DESKTOP);
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(form(onClose));
    expect(made).toBe(0);
    await user.keyboard("{Escape}");
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
  });
});
