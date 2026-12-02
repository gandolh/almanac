import type { Notification, NotificationList as List } from "@almanac/shared";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../api";
import { NotificationList, badgeText, bellLabel, EMPTY_TEXT, type NotificationListProps } from "./NotificationList";
import { relativeTime } from "./relative-time";
import { POLL_MS, createNotificationsStore, pollWhileVisible, type NotificationsSource } from "./store";

const ZONE = "Europe/Bucharest";
const NOW = Date.parse("2026-11-11T12:00:00Z");

function item(id: number, title: string, read = false, body = ""): Notification {
  return { id, kind: "reminder", title, body, url: "/almanac/day/2026/11/11", createdAt: "2026-11-11T11:55:00Z", read };
}

afterEach(() => {
  vi.useRealTimers();
});

describe("relativeTime", () => {
  const ago = (iso: string) => relativeTime(iso, NOW, ZONE);

  it("counts minutes and hours on the same day, in the display zone", () => {
    expect(ago("2026-11-11T11:59:30Z")).toBe("Just now");
    expect(ago("2026-11-11T11:55:00Z")).toBe("5 min ago");
    expect(ago("2026-11-11T11:00:01Z")).toBe("59 min ago");
    expect(ago("2026-11-11T09:00:00Z")).toBe("3 h ago");
    expect(ago("2026-11-10T22:30:00Z")).toBe("13 h ago");
  });

  it("names yesterday, a weekday within the week, then the date", () => {
    expect(ago("2026-11-10T21:30:00Z")).toBe("Yesterday");
    expect(ago("2026-11-09T08:00:00Z")).toBe("Monday");
    expect(ago("2026-11-05T08:00:00Z")).toBe("Thursday");
    expect(ago("2026-11-04T08:00:00Z")).toBe("4 Nov");
    expect(ago("2025-12-31T08:00:00Z")).toBe("31 Dec 2025");
  });
});

describe("the bell's words", () => {
  it("says the unread count in its label, and caps the badge at 99+", () => {
    expect(bellLabel(0)).toBe("Notifications");
    expect(bellLabel(3)).toBe("Notifications, 3 unread");
    expect(badgeText(7)).toBe("7");
    expect(badgeText(99)).toBe("99");
    expect(badgeText(100)).toBe("99+");
  });
});

describe("NotificationList", () => {
  const render = (props: Partial<NotificationListProps>) =>
    renderToStaticMarkup(
      createElement(NotificationList, {
        titleId: "t",
        items: [],
        unread: 0,
        state: "ready",
        timeZone: ZONE,
        now: NOW,
        onOpen: vi.fn(),
        onRemove: vi.fn(),
        onMarkAllRead: vi.fn(),
        onClearAll: vi.fn(),
        onRetry: vi.fn(),
        ...props,
      }),
    );
  const disabled = (html: string, label: string) => new RegExp(`<button[^>]*disabled=""[^>]*>${label}<`).test(html);

  it("says what will show up when there is nothing, with both actions off", () => {
    const html = render({});
    expect(html).toContain(">Notifications</h2>");
    expect(html).toContain(EMPTY_TEXT);
    expect(disabled(html, "Mark all as read")).toBe(true);
    expect(disabled(html, "Clear all")).toBe(true);
  });

  it("lists each item with its body and time, marks the unread ones, and names each remove button", () => {
    const html = render({
      items: [item(2, "Dentist, 14:30", false, "Str. Mare 4"), item(1, "Standup, 10:00", true)],
      unread: 1,
    });
    expect(html).not.toContain(EMPTY_TEXT);
    expect(html).toContain("Unread: </span>Dentist, 14:30");
    expect(html).not.toContain("Unread: </span>Standup");
    expect(html).toContain("Str. Mare 4");
    expect(html).toContain("5 min ago");
    expect(html).toContain('aria-label="Remove Dentist, 14:30"');
    expect(disabled(html, "Mark all as read")).toBe(false);
    expect(disabled(html, "Clear all")).toBe(false);
  });

  it("keeps Clear all on when everything is read", () => {
    const html = render({ items: [item(1, "Standup, 10:00", true)], unread: 0 });
    expect(disabled(html, "Mark all as read")).toBe(true);
    expect(disabled(html, "Clear all")).toBe(false);
  });

  it("offers a retry when the list never loaded", () => {
    const html = render({ state: "failed" });
    expect(html).toContain("Your notifications couldn&#x27;t be loaded.");
    expect(html).toContain(">Try again<");
  });
});

function fakeSource(rows: Notification[]) {
  let list: List = { items: rows, unread: rows.filter((row) => !row.read).length };
  const source = {
    list: vi.fn(async () => list),
    read: vi.fn(async () => undefined),
    remove: vi.fn(async () => undefined),
    clear: vi.fn(async () => undefined),
  } satisfies NotificationsSource;
  return { source, set: (next: List) => (list = next) };
}

describe("the notifications store", () => {
  async function loaded(rows: Notification[]) {
    const fake = fakeSource(rows);
    const store = createNotificationsStore(fake.source);
    await store.resource.refresh();
    const state = () => store.resource.store.getState();
    return { ...fake, store, state };
  }

  it("marks one read at once, and tells the server", async () => {
    const { source, store, state } = await loaded([item(2, "B"), item(1, "A")]);
    await store.markRead(1);
    expect(state().value.unread).toBe(1);
    expect(state().value.items.map((each) => each.read)).toEqual([false, true]);
    expect(source.read).toHaveBeenCalledWith({ ids: [1] });
    await store.markRead(1);
    expect(source.read).toHaveBeenCalledTimes(1);
  });

  it("marks all read, removes one and clears all, each at once", async () => {
    const { source, store, state } = await loaded([item(3, "C"), item(2, "B", true), item(1, "A")]);
    await store.remove(3);
    expect(state().value).toMatchObject({ unread: 1, items: [{ id: 2 }, { id: 1 }] });
    expect(source.remove).toHaveBeenCalledWith(3);
    await store.remove(2);
    expect(state().value.unread).toBe(1);
    await store.markAllRead();
    expect(state().value).toMatchObject({ unread: 0, items: [{ id: 1, read: true }] });
    expect(source.read).toHaveBeenCalledWith({ all: true });
    await store.clear();
    expect(state().value).toEqual({ items: [], unread: 0 });
    expect(source.clear).toHaveBeenCalled();
  });

  it("takes a 404 as already gone and fetches the list again", async () => {
    const { source, store, state, set } = await loaded([item(2, "B"), item(1, "A")]);
    source.remove.mockRejectedValueOnce(new ApiError(404, "not_found", "There is no such notification."));
    set({ items: [item(2, "B")], unread: 1 });
    await expect(store.remove(1)).resolves.toBeUndefined();
    await vi.waitFor(() => expect(source.list).toHaveBeenCalledTimes(2));
    expect(state().value.items.map((each) => each.id)).toEqual([2]);
  });

  it("passes any other failure on, and fetches the list again so the screen matches the server", async () => {
    const { source, store, state } = await loaded([item(1, "A")]);
    source.read.mockRejectedValueOnce(new ApiError(0, "network", "Almanac can't be reached."));
    await expect(store.markAllRead()).rejects.toThrow("Almanac can't be reached.");
    await vi.waitFor(() => expect(state().value.unread).toBe(1));
  });
});

describe("pollWhileVisible", () => {
  function page(state: DocumentVisibilityState) {
    const listeners = new Set<() => void>();
    return {
      visibilityState: state,
      addEventListener: (_type: "visibilitychange", listener: () => void) => listeners.add(listener),
      removeEventListener: (_type: "visibilitychange", listener: () => void) => listeners.delete(listener),
      fire() {
        for (const listener of listeners) listener();
      },
      listeners,
    };
  }

  it("fetches at once, every minute while visible, and again when the tab comes back", () => {
    vi.useFakeTimers();
    const doc = page("visible");
    const refresh = vi.fn();
    const stop = pollWhileVisible(refresh, doc);
    expect(refresh).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(POLL_MS);
    expect(refresh).toHaveBeenCalledTimes(2);
    doc.visibilityState = "hidden";
    vi.advanceTimersByTime(3 * POLL_MS);
    doc.fire();
    expect(refresh).toHaveBeenCalledTimes(2);
    doc.visibilityState = "visible";
    doc.fire();
    expect(refresh).toHaveBeenCalledTimes(3);
    stop();
    vi.advanceTimersByTime(3 * POLL_MS);
    expect(refresh).toHaveBeenCalledTimes(3);
    expect(doc.listeners.size).toBe(0);
  });

  it("waits for a hidden tab to show before the first fetch", () => {
    vi.useFakeTimers();
    const doc = page("hidden");
    const refresh = vi.fn();
    pollWhileVisible(refresh, doc);
    expect(refresh).not.toHaveBeenCalled();
    doc.visibilityState = "visible";
    doc.fire();
    expect(refresh).toHaveBeenCalledTimes(1);
  });
});
