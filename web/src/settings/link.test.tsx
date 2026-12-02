// @vitest-environment jsdom
import { LINK_ERROR_MESSAGES, NOT_A_GOOGLE_ADDRESS, SYNCED_JUST_NOW, type Link } from "@almanac/shared";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../api";

const mocks = vi.hoisted(() => ({
  links: [] as unknown[],
  create: vi.fn(),
  replace: vi.fn(),
  sync: vi.fn(),
  refresh: vi.fn(() => Promise.resolve()),
  refreshCalendars: vi.fn(() => Promise.resolve()),
  removeCalendar: vi.fn(() => Promise.resolve()),
  forget: vi.fn(),
  notify: vi.fn(),
  toast: vi.fn(),
}));

vi.mock("../auth/session", () => ({}));
vi.mock("../data/settings", () => ({ useSettings: () => ({ timeZone: "Europe/Bucharest" }) }));
vi.mock("../data/occurrences", () => ({ notifyOccurrencesChanged: mocks.notify }));
vi.mock("../components/ui/Toast", () => ({ showToast: mocks.toast }));
vi.mock("../data/calendars", () => ({
  useCalendars: () => ({ refresh: mocks.refreshCalendars, remove: mocks.removeCalendar }),
  calendarColor: (calendar: { color: string }) => `var(--color-cal-${calendar.color})`,
}));
vi.mock("../data/links", () => ({
  useLinks: () => ({
    links: mocks.links,
    create: mocks.create,
    replace: mocks.replace,
    sync: mocks.sync,
    refresh: mocks.refresh,
  }),
  forgetLink: mocks.forget,
}));

import { GoogleCalendar } from "./LinkCard";
import { statusText, syncedText } from "./link-status";

const NOW = Date.parse("2026-11-11T08:30:00Z");

function link(fields: Partial<Link> = {}): Link {
  return {
    calendarId: 7,
    name: "Holidays in Romania",
    color: "red",
    kind: "public",
    eventCount: 40,
    lastSyncedAt: "2026-11-11T08:29:30Z",
    lastError: null,
    lastErrorAt: null,
    window: { from: "2025-11-11", to: "2028-11-11" },
    ...fields,
  };
}

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ["Date"] });
  vi.setSystemTime(NOW);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.clearAllMocks();
  mocks.links = [];
});

describe("the status line", () => {
  const at = (iso: string | null) => syncedText(iso, NOW, "Europe/Bucharest");

  it("counts minutes under an hour", () => {
    expect(at("2026-11-11T08:29:30Z")).toBe("Synced just now");
    expect(at("2026-11-11T08:29:00Z")).toBe("Synced 1 minute ago");
    expect(at("2026-11-11T08:00:00Z")).toBe("Synced 30 minutes ago");
  });

  it("gives the time today in the display time zone, and the date before", () => {
    expect(at("2026-11-11T05:12:00Z")).toBe("Synced at 07:12");
    expect(at("2026-10-16T09:00:00Z")).toBe("Synced on 16 Oct");
    expect(at("2025-10-16T09:00:00Z")).toBe("Synced on 16 Oct 2025");
    expect(at(null)).toBe("Not synced yet");
  });

  it("puts the error's message first, then the last sync", () => {
    const failed = { lastError: "unavailable", lastSyncedAt: "2026-11-11T05:12:00Z" } as const;
    expect(statusText(failed, NOW, "Europe/Bucharest")).toBe(`${LINK_ERROR_MESSAGES.unavailable} Synced at 07:12.`);
    expect(statusText({ lastError: "refused", lastSyncedAt: null }, NOW, "Europe/Bucharest")).toBe(
      LINK_ERROR_MESSAGES.refused,
    );
  });
});

describe("the Google Calendar card", () => {
  it("names the steps in Google's words and asks for the secret address", () => {
    render(<GoogleCalendar />);
    expect(screen.getByText(/checks it for changes every 15 minutes/)).toBeTruthy();
    const steps = screen.getAllByRole("listitem").map((item) => item.textContent);
    expect(steps).toEqual([
      "In Google Calendar on a computer, open Settings.",
      "Under Settings for my calendars, pick the calendar.",
      "Open Integrate calendar and copy the Secret address in iCal format.",
    ]);
    const field = screen.getByLabelText<HTMLInputElement>("Secret address");
    expect(field.type).toBe("url");
    expect(field.autocomplete).toBe("off");
    expect(field.placeholder).toBe("");
  });

  it("links the address, says how many events came, and empties the field", async () => {
    const user = userEvent.setup();
    mocks.create.mockResolvedValue(link());
    render(<GoogleCalendar />);
    await user.type(screen.getByLabelText("Secret address"), "https://calendar.example/basic.ics");
    await user.click(screen.getByRole("button", { name: "Link calendar" }));
    expect(mocks.create).toHaveBeenCalledWith({ url: "https://calendar.example/basic.ics" });
    await vi.waitFor(() => expect(mocks.toast).toHaveBeenCalledWith("Linked Holidays in Romania, 40 events"));
    expect(mocks.refreshCalendars).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText<HTMLInputElement>("Secret address").value).toBe("");
  });

  it("shows Linking… while the first sync runs", async () => {
    const user = userEvent.setup();
    let finish: (value: Link) => void = () => undefined;
    mocks.create.mockReturnValue(new Promise<Link>((resolve) => (finish = resolve)));
    render(<GoogleCalendar />);
    await user.type(screen.getByLabelText("Secret address"), "https://calendar.example/basic.ics");
    await user.click(screen.getByRole("button", { name: "Link calendar" }));
    expect((await screen.findByRole("button", { name: "Linking…" })).hasAttribute("disabled")).toBe(true);
    finish(link());
    await screen.findByRole("button", { name: "Link calendar" });
  });

  it("shows the server's 422 message under the field and keeps the address", async () => {
    const user = userEvent.setup();
    mocks.create.mockRejectedValue(new ApiError(422, "validation", NOT_A_GOOGLE_ADDRESS));
    render(<GoogleCalendar />);
    await user.type(screen.getByLabelText("Secret address"), "https://example.com/x");
    await user.click(screen.getByRole("button", { name: "Link calendar" }));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe(NOT_A_GOOGLE_ADDRESS);
    expect(screen.getByLabelText("Secret address").getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByLabelText<HTMLInputElement>("Secret address").value).toBe("https://example.com/x");
    expect(mocks.toast).not.toHaveBeenCalled();
  });

  it("lists each linked calendar with its status and two buttons", () => {
    mocks.links = [link()];
    render(<GoogleCalendar />);
    expect(screen.getByText("Holidays in Romania")).toBeTruthy();
    expect(screen.getByText("Synced just now")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Sync now" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Remove" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Replace address" })).toBeNull();
  });

  it("syncs a calendar on request", async () => {
    const user = userEvent.setup();
    mocks.links = [link()];
    mocks.sync.mockResolvedValue(link());
    render(<GoogleCalendar />);
    await user.click(screen.getByRole("button", { name: "Sync now" }));
    expect(mocks.sync).toHaveBeenCalledWith(7);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("shows the 429 message under the row's status, then clears it on the next sync", async () => {
    const user = userEvent.setup();
    mocks.links = [link()];
    mocks.sync.mockRejectedValueOnce(new ApiError(429, "rate_limited", SYNCED_JUST_NOW)).mockResolvedValue(link());
    render(<GoogleCalendar />);
    await user.click(screen.getByRole("button", { name: "Sync now" }));
    expect((await screen.findByRole("alert")).textContent).toBe(SYNCED_JUST_NOW);
    expect(mocks.toast).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Sync now" }));
    await vi.waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
  });

  it("offers Replace address on a not_found row and saves the new one", async () => {
    const user = userEvent.setup();
    mocks.links = [link({ lastError: "not_found", lastErrorAt: "2026-11-11T08:00:00Z" })];
    mocks.replace.mockResolvedValue(link());
    render(<GoogleCalendar />);
    expect(screen.getByText(/Google Calendar no longer answers this address/)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Replace address" }));
    const fields = screen.getAllByLabelText("Secret address");
    expect(fields).toHaveLength(2);
    await user.type(fields[1] as HTMLElement, "https://calendar.example/new.ics");
    await user.click(screen.getByRole("button", { name: "Save address" }));
    expect(mocks.replace).toHaveBeenCalledWith(7, "https://calendar.example/new.ics");
    await vi.waitFor(() => expect(screen.getAllByLabelText("Secret address")).toHaveLength(1));
  });

  it("shows a refused replacement under the row's field", async () => {
    const user = userEvent.setup();
    mocks.links = [link({ lastError: "not_found", lastErrorAt: "2026-11-11T08:00:00Z" })];
    mocks.replace.mockRejectedValue(new ApiError(422, "validation", NOT_A_GOOGLE_ADDRESS));
    render(<GoogleCalendar />);
    await user.click(screen.getByRole("button", { name: "Replace address" }));
    await user.type(screen.getAllByLabelText("Secret address")[1] as HTMLElement, "https://example.com/x");
    await user.click(screen.getByRole("button", { name: "Save address" }));
    expect((await screen.findByRole("alert")).textContent).toBe(NOT_A_GOOGLE_ADDRESS);
  });

  it("asks before removing, then removes the calendar and says so", async () => {
    const user = userEvent.setup();
    mocks.links = [link()];
    render(<GoogleCalendar />);
    await user.click(screen.getByRole("button", { name: "Remove" }));
    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText("Remove calendar")).toBeTruthy();
    expect(dialog.textContent).toContain(
      "Holidays in Romania and its events leave Almanac. Google Calendar keeps them. The secret address works until you press Reset beside it in Google Calendar.",
    );
    expect(within(dialog).getByRole("button", { name: "Cancel" })).toBeTruthy();
    await user.click(within(dialog).getByRole("button", { name: "Remove" }));
    await vi.waitFor(() => expect(mocks.toast).toHaveBeenCalledWith("Removed Holidays in Romania"));
    expect(mocks.removeCalendar).toHaveBeenCalledWith(7);
    expect(mocks.forget).toHaveBeenCalledWith(7);
    expect(mocks.notify).toHaveBeenCalled();
  });
});
