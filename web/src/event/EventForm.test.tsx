// @vitest-environment jsdom
import { occurrenceSchema, type Occurrence } from "@almanac/shared";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ updateEvent: vi.fn() }));

vi.mock("../data/calendars", () => ({
  useCalendars: () => ({ calendars: [{ id: 1, name: "Personal", color: "blue" }] }),
  ownCalendars: (calendars: unknown[]) => calendars,
  calendarColor: () => "blue",
}));
vi.mock("../data/settings", () => ({ useSettings: () => ({ timeZone: "Europe/Bucharest", status: "ready" }) }));
vi.mock("../data/occurrences", () => ({ createEvent: vi.fn(), updateEvent: mocks.updateEvent }));
vi.mock("./delete-occurrence", () => ({ deleteOccurrence: vi.fn() }));

import { EventFormDialog } from "./EventForm";

// The browser's stack: a close request goes to the newest live watcher, which dies unless it is prevented.
const watchers: FakeWatcher[] = [];

class FakeWatcher extends EventTarget {
  constructor() {
    super();
    watchers.push(this);
  }
  destroy() {
    const at = watchers.indexOf(this);
    if (at >= 0) watchers.splice(at, 1);
  }
}

function back() {
  act(() => {
    const top = watchers.at(-1);
    if (!top) return;
    const event = new Event("cancel", { cancelable: true });
    top.dispatchEvent(event);
    if (event.defaultPrevented) return;
    top.destroy();
    top.dispatchEvent(new Event("close"));
  });
}

const ANDROID = "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36";

afterEach(() => {
  cleanup();
  watchers.length = 0;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  mocks.updateEvent.mockReset();
});

type User = ReturnType<typeof userEvent.setup>;

const SEED = { start: "2026-11-11T08:00:00Z", end: "2026-11-11T09:00:00Z" };

function setup(props: { title?: string; occurrence?: Occurrence } = {}) {
  vi.stubGlobal("CloseWatcher", FakeWatcher);
  vi.spyOn(navigator, "userAgent", "get").mockReturnValue(ANDROID);
  const onClose = vi.fn();
  render(
    <EventFormDialog
      seed={{ ...SEED, title: props.title }}
      occurrence={props.occurrence}
      onClose={onClose}
      timeZone="Europe/Bucharest"
    />,
  );
  return { onClose, user: userEvent.setup() };
}

const titleField = () => screen.getByLabelText<HTMLInputElement>("Title");
const question = () => screen.queryByRole("alertdialog");

const ways: [string, (user: User) => Promise<void> | void][] = [
  ["Esc", (user) => user.keyboard("{Escape}")],
  ["the X", (user) => user.click(screen.getByRole("button", { name: "Close" }))],
  ["Cancel", (user) => user.click(screen.getByRole("button", { name: "Cancel" }))],
  ["Back", () => back()],
];

describe.each(ways)("leaving the event form by %s", (_name, leave) => {
  it("asks when something was typed, and Keep editing gives the form back", async () => {
    const { onClose, user } = setup();
    await user.type(await screen.findByLabelText("Title"), "Lunch");
    await leave(user);
    expect((await screen.findByRole("alertdialog", { name: "Discard this event?" })).textContent).toContain(
      "It hasn't been saved.",
    );
    const keep = screen.getByRole("button", { name: "Keep editing" });
    await waitFor(() => expect(document.activeElement).toBe(keep));
    await user.click(keep);
    await waitFor(() => expect(question()).toBeNull());
    expect(titleField().value).toBe("Lunch");
    expect(onClose).not.toHaveBeenCalled();
  });

  it("closes at once when nothing was changed", async () => {
    const { onClose, user } = setup();
    await screen.findByLabelText("Title");
    await leave(user);
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    expect(question()).toBeNull();
  });
});

describe("the question about what was typed", () => {
  async function typed() {
    const run = setup();
    await run.user.type(await screen.findByLabelText("Title"), "Lunch");
    return run;
  }

  it("closes the form once with Discard", async () => {
    const { onClose, user } = await typed();
    await user.keyboard("{Escape}");
    await user.click(await screen.findByRole("button", { name: "Discard" }));
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
  });

  it.each(ways.filter(([name]) => name !== "Cancel"))("means Keep editing when left by %s", async (_name, leave) => {
    const { onClose, user } = await typed();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await screen.findByRole("alertdialog");
    await leave(user);
    await waitFor(() => expect(question()).toBeNull());
    expect(titleField().value).toBe("Lunch");
    expect(onClose).not.toHaveBeenCalled();
  });

  // Chrome ends a watcher whose Back it won't let be refused, and the page renders between its two events.
  it("still means Keep editing for the Back after one that couldn't be refused", async () => {
    const { onClose } = await typed();
    const form = watchers.at(-1);
    if (!form) throw new Error("No watcher is armed.");
    act(() => {
      form.dispatchEvent(new Event("cancel"));
    });
    act(() => {
      form.destroy();
      form.dispatchEvent(new Event("close"));
    });
    await screen.findByRole("alertdialog");
    back();
    await waitFor(() => expect(question()).toBeNull());
    expect(titleField().value).toBe("Lunch");
    expect(onClose).not.toHaveBeenCalled();
  });

  it("gives the focus back to where it was", async () => {
    const { user } = await typed();
    const cancel = screen.getByRole("button", { name: "Cancel" });
    await user.click(cancel);
    await user.click(await screen.findByRole("button", { name: "Keep editing" }));
    await waitFor(() => expect(document.activeElement).toBe(cancel));
  });

  it("is asked for a title carried over from More options", async () => {
    const { onClose, user } = setup({ title: "Lunch" });
    await screen.findByLabelText("Title");
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(await screen.findByRole("alertdialog", { name: "Discard this event?" })).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("is not asked by Esc in the open list of times", async () => {
    const { onClose, user } = setup();
    const time = await screen.findByLabelText("Start time");
    await user.click(time);
    expect(screen.getByRole("listbox")).toBeTruthy();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(question()).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("speaks of changes for an event that exists", async () => {
    const occurrence = occurrenceSchema.parse({
      id: "e7",
      eventId: 7,
      seriesId: null,
      originalStart: null,
      calendarId: 1,
      title: "Review",
      location: "",
      notes: "",
      allDay: false,
      start: "2026-11-11T09:00:00Z",
      end: "2026-11-11T10:00:00Z",
      repeat: null,
      reminderMinutes: null,
    });
    const { onClose, user } = setup({ occurrence });
    await user.type(await screen.findByLabelText("Location"), "Room 2");
    await user.keyboard("{Escape}");
    const dialog = await screen.findByRole("alertdialog", { name: "Discard your changes?" });
    expect(dialog.textContent).toContain("They haven't been saved.");
    expect(onClose).not.toHaveBeenCalled();
  });

  it("is not asked while a save runs", async () => {
    const occurrence = occurrenceSchema.parse({
      id: "e7",
      eventId: 7,
      seriesId: null,
      originalStart: null,
      calendarId: 1,
      title: "Review",
      location: "",
      notes: "",
      allDay: false,
      start: "2026-11-11T09:00:00Z",
      end: "2026-11-11T10:00:00Z",
      repeat: null,
      reminderMinutes: null,
    });
    mocks.updateEvent.mockReturnValue(new Promise(() => undefined));
    const { onClose, user } = setup({ occurrence });
    await user.type(await screen.findByLabelText("Title"), " of May");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(question()).toBeNull();
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
  });
});
