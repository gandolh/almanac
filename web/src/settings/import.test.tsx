// @vitest-environment jsdom
import type { Calendar, ImportResult } from "@almanac/shared";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StrictMode, createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  importIcs: vi.fn(),
  refresh: vi.fn(() => Promise.resolve()),
  notify: vi.fn(),
  toast: vi.fn(),
}));

vi.mock("../auth/session", () => ({}));
vi.mock("./import-api", () => ({ importIcs: mocks.importIcs }));
vi.mock("../data/settings", () => ({ useSettings: () => ({ timeZone: "Europe/Bucharest" }) }));
vi.mock("../data/occurrences", () => ({ notifyOccurrencesChanged: mocks.notify }));
vi.mock("../components/ui/Toast", () => ({ showToast: mocks.toast }));
vi.mock("../data/calendars", () => ({
  useCalendars: () => ({ calendars: [...CALENDARS, HOLIDAYS], refresh: mocks.refresh }),
  ownCalendars: (calendars: Calendar[]) => calendars.filter((calendar) => !calendar.linked),
}));

import { Import, ImportPanel, type ImportPanelProps } from "./ImportCard";
import { IMPORT_MESSAGES, calendarNameFor, importedText, kindsText, noteWhen, reasonCounts } from "./import-file";

const CALENDARS: Calendar[] = [
  {
    id: 1,
    name: "Personal",
    color: "blue",
    visible: true,
    position: 0,
    linked: false,
    createdAt: "2026-10-01T08:00:00Z",
    updatedAt: "2026-10-01T08:00:00Z",
  },
  {
    id: 2,
    name: "Work",
    color: "green",
    visible: true,
    position: 1,
    linked: false,
    createdAt: "2026-10-01T08:00:00Z",
    updatedAt: "2026-10-01T08:00:00Z",
  },
];

const HOLIDAYS: Calendar = {
  id: 3,
  name: "Holidays in Romania",
  color: "red",
  visible: true,
  position: 2,
  linked: true,
  createdAt: "2026-10-01T08:00:00Z",
  updatedAt: "2026-10-01T08:00:00Z",
};

const FILE_TEXT = "BEGIN:VCALENDAR\r\nX-WR-CALNAME:Choir\\, and home\r\nEND:VCALENDAR\r\n";

function result(fields: Partial<ImportResult> = {}): ImportResult {
  return {
    dryRun: true,
    calendar: { id: null, name: "Choir, and home" },
    events: { oneOffs: 3, series: 1, exceptions: 1 },
    alreadyImported: 0,
    skipped: 1,
    notes: [
      {
        title: "Book club",
        start: "2026-11-06T17:00:00Z",
        reason: "repeat_dropped",
        detail: "It repeats every 2 weeks.",
      },
      { title: "Broken", start: null, reason: "malformed", detail: "It can't be read." },
    ],
    ...fields,
  };
}

const text = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, " ");

const panel = (props: Partial<ImportPanelProps>) =>
  renderToStaticMarkup(
    createElement(ImportPanel, {
      calendars: CALENDARS,
      timeZone: "Europe/Bucharest",
      file: null,
      target: "new",
      review: null,
      ...props,
    }),
  );

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("the import helpers", () => {
  it("names a new calendar after the file's calendar name, else after the file", () => {
    expect(calendarNameFor("export.ics", FILE_TEXT)).toBe("Choir, and home");
    expect(calendarNameFor("x.ics", "BEGIN:VCALENDAR\r\nX-WR-CALNAME:Long na\r\n me\r\n")).toBe("Long name");
    expect(calendarNameFor("Team rota.ICS", "BEGIN:VCALENDAR\r\n")).toBe("Team rota");
    expect(calendarNameFor(".ics", "BEGIN:VCALENDAR\r\nX-WR-CALNAME: \r\n")).toBe("Imported");
    expect(calendarNameFor(`${"a".repeat(80)}.ics`, "")).toHaveLength(60);
  });

  it("says what is imported, by kind, and the result with the skipped count", () => {
    expect(kindsText({ oneOffs: 3, series: 1, exceptions: 1 })).toBe("3 single, 1 with a repeat, 1 changed occurrence");
    expect(kindsText({ oneOffs: 0, series: 2, exceptions: 0 })).toBe("2 with a repeat");
    expect(importedText(result())).toBe("Imported 5 events into Choir, and home, 1 skipped.");
    expect(importedText(result({ events: { oneOffs: 1, series: 0, exceptions: 0 }, skipped: 0 }))).toBe(
      "Imported 1 event into Choir, and home.",
    );
  });

  it("counts the list by reason in a fixed order, and dates an item in the display zone", () => {
    const { notes } = result();
    expect(reasonCounts([...notes, ...notes].reverse())).toEqual([
      ["repeat_dropped", 2],
      ["malformed", 2],
    ]);
    expect(noteWhen("2026-11-06T17:00:00Z", "Europe/Bucharest")).toBe("6 Nov 2026, 19:00");
    expect(noteWhen("2026-12-24", "Europe/Bucharest")).toBe("24 Dec 2026");
    expect(noteWhen(null, "Europe/Bucharest")).toBe("");
  });
});

describe("the Import card", () => {
  it("asks for a file first, with a new calendar as the default and the user's calendars to pick", () => {
    const html = panel({});
    expect(text(html)).toContain("No file chosen");
    expect(text(html)).toContain("Choose file");
    expect(html).toMatch(/<option value="new" selected="">New calendar named after the file<\/option>/);
    expect(html).toContain(">Personal</option>");
    expect(html).toContain(">Work</option>");
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Review<\/button>/);
  });

  it("names the chosen file and the calendar it would make", () => {
    const html = panel({ file: { name: "export.ics", text: FILE_TEXT } });
    expect(text(html)).toContain("export.ics");
    expect(text(html)).toContain("It will be called Choir, and home.");
    expect(html).not.toMatch(/disabled=""[^>]*>Review</);
    expect(text(panel({ file: { name: "export.ics", text: FILE_TEXT }, target: "2" }))).not.toContain(
      "It will be called",
    );
  });

  it("reviews the counts per kind and the list before anything is written", () => {
    const html = panel({ file: { name: "export.ics", text: FILE_TEXT }, review: result() });
    const shown = text(html);
    expect(shown).toContain("export.ics into a new calendar, Choir, and home.");
    expect(shown).toContain("Events to import 3 single, 1 with a repeat, 1 changed occurrence 5");
    expect(shown).toContain("Already imported 0");
    expect(shown).toContain("Repeat dropped 1");
    expect(shown).toContain("Can't be read 1");
    expect(shown).toContain("Book club 6 Nov 2026, 19:00 Repeat dropped. It repeats every 2 weeks.");
    expect(shown).toContain("Import 5 events");
    expect(shown).toContain("Cancel");
  });

  it("shows the first 20 items of a longer list and says how many more there are", () => {
    const notes = Array.from({ length: 32 }, (_, n) => ({
      title: `Event ${n}`,
      start: null,
      reason: "malformed" as const,
      detail: "It can't be read.",
    }));
    const html = panel({ file: { name: "a.ics", text: "" }, review: result({ notes }) });
    expect(html.match(/<li /g)).toHaveLength(20);
    expect(text(html)).toContain("And 12 more not shown.");
  });

  it("says why there is nothing to import on a second import", () => {
    const again = result({
      calendar: { id: 2, name: "Work" },
      events: { oneOffs: 0, series: 0, exceptions: 0 },
      alreadyImported: 5,
      skipped: 0,
      notes: [],
    });
    const shown = text(panel({ file: { name: "a.ics", text: "" }, review: again }));
    expect(shown).toContain("a.ics into Work.");
    expect(shown).toContain("Already imported 5");
    expect(shown).toContain(`${IMPORT_MESSAGES.nothing} ${IMPORT_MESSAGES.again}`);
    expect(shown).not.toContain("Import 0");
    expect(shown).toContain("Back");
  });

  it("shows an error as an alert and the result as a status", () => {
    expect(panel({ error: "The file is too big." })).toMatch(/role="alert"[^>]*>The file is too big\.</);
    expect(panel({ done: "Imported 5 events into Work." })).toMatch(
      /role="status"[^>]*>Imported 5 events into Work\.</,
    );
  });
});

describe("importing a file", () => {
  const file = new File([FILE_TEXT], "export.ics", { type: "text/calendar" });

  it("reviews, then imports into a new calendar, refreshes the calendars and tells the views", async () => {
    const user = userEvent.setup();
    mocks.importIcs
      .mockResolvedValueOnce(result())
      .mockResolvedValueOnce(result({ dryRun: false, calendar: { id: 9, name: "Choir, and home" } }));
    render(
      <StrictMode>
        <Import />
      </StrictMode>,
    );
    expect(document.activeElement).toBe(document.body);
    await user.upload(screen.getByLabelText("Calendar file"), file);
    await screen.findByText("It will be called Choir, and home.");
    await user.click(screen.getByRole("button", { name: "Review" }));
    expect(mocks.importIcs).toHaveBeenLastCalledWith({
      newCalendarName: "Choir, and home",
      ics: FILE_TEXT,
      dryRun: true,
    });
    const confirm = await screen.findByRole("button", { name: "Import 5 events" });
    expect(document.activeElement).toBe(confirm);
    await user.click(confirm);
    expect(mocks.importIcs).toHaveBeenLastCalledWith({
      newCalendarName: "Choir, and home",
      ics: FILE_TEXT,
      dryRun: false,
    });
    await screen.findByRole("status");
    expect(mocks.refresh).toHaveBeenCalledTimes(1);
    expect(mocks.notify).toHaveBeenCalledTimes(1);
    expect(mocks.toast).toHaveBeenCalledWith("Imported 5 events into Choir, and home, 1 skipped.");
    expect(screen.getByRole("status").textContent).toBe("Imported 5 events into Choir, and home, 1 skipped.");
    expect(screen.getByText("No file chosen")).toBeTruthy();
  });

  it("offers My calendars only, not a linked calendar", () => {
    render(<Import />);
    const options = [...screen.getByLabelText("Import into").querySelectorAll("option")].map(
      (each) => each.textContent,
    );
    expect(options).toEqual(["New calendar named after the file", "Personal", "Work"]);
  });

  it("imports into a calendar of the user's without refreshing the list", async () => {
    const user = userEvent.setup();
    mocks.importIcs.mockResolvedValue(result({ calendar: { id: 2, name: "Work" } }));
    render(<Import />);
    await user.upload(screen.getByLabelText("Calendar file"), file);
    await user.selectOptions(screen.getByLabelText("Import into"), "2");
    await user.click(await screen.findByRole("button", { name: "Review" }));
    await user.click(await screen.findByRole("button", { name: "Import 5 events" }));
    expect(mocks.importIcs).toHaveBeenLastCalledWith({ calendarId: 2, ics: FILE_TEXT, dryRun: false });
    await screen.findByRole("status");
    expect(mocks.refresh).not.toHaveBeenCalled();
    expect(mocks.notify).toHaveBeenCalledTimes(1);
  });

  it("refuses a file over the limit without sending it, and shows the server's message", async () => {
    const user = userEvent.setup();
    render(<Import />);
    const big = new File(["x"], "big.ics");
    Object.defineProperty(big, "size", { value: 6 * 1024 * 1024 });
    await user.upload(screen.getByLabelText("Calendar file"), big);
    expect((await screen.findByRole("alert")).textContent).toBe(IMPORT_MESSAGES.tooLarge);
    expect(mocks.importIcs).not.toHaveBeenCalled();

    const { ApiError } = await import("../api");
    mocks.importIcs.mockRejectedValueOnce(new ApiError(422, "validation", "The file holds 2001 events."));
    await user.upload(screen.getByLabelText("Calendar file"), file);
    await user.click(await screen.findByRole("button", { name: "Review" }));
    expect((await screen.findByRole("alert")).textContent).toBe("The file holds 2001 events.");
  });
});
