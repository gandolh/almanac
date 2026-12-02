import type { Calendar, Occurrence } from "@almanac/shared";
import { Fragment, createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DayHead, eventContent, eventTimeText, slotLabel, weekdayHead } from "./content";
import {
  VIEW_TYPES,
  clickEnd,
  displayTitle,
  moveChanges,
  occurrenceOf,
  occurrencePatch,
  plainDateOf,
  toEventInputs,
  wireSpan,
} from "./events";
import { holdSelection, releaseSelection } from "./selection";

const BUCHAREST = "Europe/Bucharest";

function calendar(id: number, extra: Partial<Calendar> = {}): Calendar {
  return {
    id,
    name: `Calendar ${id}`,
    color: "blue",
    visible: true,
    position: id,
    linked: false,
    createdAt: "2026-10-16T09:00:00Z",
    updatedAt: "2026-10-16T09:00:00Z",
    ...extra,
  };
}

function occurrence(id: string, extra: Partial<Occurrence> = {}): Occurrence {
  return {
    id,
    eventId: 1,
    seriesId: null,
    originalStart: null,
    calendarId: 1,
    title: "Standup",
    location: "",
    notes: "",
    allDay: false,
    start: "2026-10-16T07:00:00Z",
    end: "2026-10-16T07:30:00Z",
    repeat: null,
    reminderMinutes: null,
    ...extra,
  };
}

describe("toEventInputs", () => {
  const work = calendar(1, { color: "teal" });
  const gym = calendar(2, { color: "yellow" });
  const hidden = calendar(3, { visible: false });

  it("keeps the wire times and colours each event from its calendar", () => {
    const timed = occurrence("e1");
    const [event] = toEventInputs([timed], [work]);
    expect(event).toEqual({
      id: "e1",
      title: "Standup",
      start: "2026-10-16T07:00:00Z",
      end: "2026-10-16T07:30:00Z",
      allDay: false,
      color: "var(--color-cal-teal)",
      contrastColor: "var(--color-on-cal-teal)",
      extendedProps: { occurrence: timed },
    });
    expect(occurrenceOf(event as { extendedProps: Record<string, unknown> })).toBe(timed);
  });

  it("marks a linked calendar's events as not editable, and leaves the others alone", () => {
    const linked = calendar(4, { linked: true });
    const [fixed] = toEventInputs([occurrence("e1", { calendarId: 4 })], [linked]);
    expect(fixed?.editable).toBe(false);
    const [free] = toEventInputs([occurrence("e2")], [work]);
    expect(free).not.toHaveProperty("editable");
  });

  it("passes all-day dates through, end exclusive", () => {
    const [event] = toEventInputs(
      [occurrence("e2", { allDay: true, start: "2026-10-16", end: "2026-10-18", calendarId: 2 })],
      [gym],
    );
    expect(event).toMatchObject({
      allDay: true,
      start: "2026-10-16",
      end: "2026-10-18",
      color: "var(--color-cal-yellow)",
      contrastColor: "var(--color-on-cal-yellow)",
    });
  });

  it("drops hidden calendars and calendars it doesn't know (still loading, or just deleted)", () => {
    const events = toEventInputs(
      [
        occurrence("e1"),
        occurrence("e2", { calendarId: 2 }),
        occurrence("e3", { calendarId: 3 }),
        occurrence("e4", { calendarId: 9 }),
      ],
      [work, gym, hidden],
    );
    expect(events.map((event) => event.id)).toEqual(["e1", "e2"]);
    expect(toEventInputs([occurrence("e1")], [])).toEqual([]);
  });

  it("writes an empty title as Google does", () => {
    expect(toEventInputs([occurrence("e1", { title: "" })], [work])[0]?.title).toBe("(No title)");
    expect(displayTitle("  ")).toBe("(No title)");
    expect(displayTitle("Gym")).toBe("Gym");
  });

  it("an occurrence-less event (a selection's mirror) has none", () => {
    expect(occurrenceOf({ extendedProps: {} })).toBe(null);
  });
});

describe("FullCalendar's dates back on the wire", () => {
  const midnight16 = new Date("2026-10-15T21:00:00Z");
  const midnight18 = new Date("2026-10-17T21:00:00Z");

  it("takes an all-day date in the display time zone, and a timed one as the instant", () => {
    expect(plainDateOf(midnight16, BUCHAREST).toString()).toBe("2026-10-16");
    expect(plainDateOf(midnight16, "UTC").toString()).toBe("2026-10-15");
    expect(
      wireSpan(new Date("2026-10-16T07:15:30.500Z"), new Date("2026-10-16T08:15:30.500Z"), false, BUCHAREST),
    ).toEqual({
      start: "2026-10-16T07:15:30Z",
      end: "2026-10-16T08:15:30Z",
      allDay: false,
    });
  });

  it("makes a span, filling in an end FullCalendar left out", () => {
    expect(wireSpan(midnight16, midnight18, true, BUCHAREST)).toEqual({
      start: "2026-10-16",
      end: "2026-10-18",
      allDay: true,
    });
    expect(wireSpan(midnight16, null, true, BUCHAREST)).toEqual({
      start: "2026-10-16",
      end: "2026-10-17",
      allDay: true,
    });
    const ten = new Date("2026-10-16T07:00:00Z");
    expect(wireSpan(ten, new Date("2026-10-16T08:30:00Z"), false, BUCHAREST)).toEqual({
      start: "2026-10-16T07:00:00Z",
      end: "2026-10-16T08:30:00Z",
      allDay: false,
    });
    expect(wireSpan(ten, null, false, BUCHAREST)).toEqual({
      start: "2026-10-16T07:00:00Z",
      end: "2026-10-16T08:00:00Z",
      allDay: false,
    });
  });

  it("crosses a change of clocks by the instant: an all-day span over the October change stays whole days", () => {
    expect(wireSpan(new Date("2026-10-24T21:00:00Z"), new Date("2026-10-25T22:00:00Z"), true, BUCHAREST)).toEqual({
      start: "2026-10-25",
      end: "2026-10-26",
      allDay: true,
    });
  });

  it("widens a click (one snap on the hours) to an hour and leaves drags alone", () => {
    const snap = 15 * 60_000;
    const ten = new Date("2026-10-16T07:00:00Z");
    expect(clickEnd(ten, new Date("2026-10-16T07:15:00Z"), false, snap)?.toISOString()).toBe(
      "2026-10-16T08:00:00.000Z",
    );
    expect(clickEnd(ten, new Date("2026-10-16T07:30:00Z"), false, snap)).toBe(null);
    expect(clickEnd(midnight16, new Date("2026-10-16T21:00:00Z"), true, snap)).toBe(null);
  });
});

describe("a drag's patch", () => {
  const span = { start: "2026-10-16T08:00:00Z", end: "2026-10-16T08:30:00Z", allDay: false };

  it("sends allDay only when the event moved between the all-day row and the hours", () => {
    expect(moveChanges({ allDay: false }, span)).toEqual({ start: span.start, end: span.end });
    expect(moveChanges({ allDay: true }, span)).toEqual({ start: span.start, end: span.end, allDay: false });
  });

  it("names the scope and the original start for a series, nothing more for a one-off", () => {
    const changes = { start: span.start, end: span.end };
    expect(occurrencePatch(occurrence("e1"), changes, null)).toEqual({ changes });
    const generated = occurrence("s7:2026-10-16T07:00:00Z", {
      eventId: 7,
      seriesId: 7,
      originalStart: "2026-10-16T07:00:00Z",
    });
    expect(occurrencePatch(generated, changes, "following")).toEqual({
      scope: "following",
      occurrence: "2026-10-16T07:00:00Z",
      changes,
    });
    const moved = occurrence("e12", {
      eventId: 12,
      seriesId: 7,
      originalStart: "2026-10-16T07:00:00Z",
      start: "2026-10-16T09:00:00Z",
    });
    expect(occurrencePatch(moved, changes, "this")).toEqual({
      scope: "this",
      occurrence: "2026-10-16T07:00:00Z",
      changes,
    });
  });
});

describe("the views' words", () => {
  it("names FullCalendar's views", () => {
    expect(VIEW_TYPES).toEqual({ day: "timeGridDay", week: "timeGridWeek", month: "dayGridMonth" });
  });

  it("labels the hours and the events' times on a 24-hour clock", () => {
    const at = (hour: number, minute: number) => ({ hour, minute });
    expect(slotLabel({ date: at(8, 0), start: at(8, 0) })).toBe("08:00");
    expect(eventTimeText({ date: at(14, 30), start: at(14, 30), end: at(16, 0) })).toBe("14:30 – 16:00");
    expect(eventTimeText({ date: at(9, 5), start: at(9, 5), end: null })).toBe("09:05");
  });

  it("heads the columns Mon to Sun, with today's date marked", () => {
    expect([1, 2, 3, 4, 5, 6, 0].map(weekdayHead)).toEqual(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]);
    const html = renderToStaticMarkup(createElement(DayHead, { dow: 1, dayNumber: "19", today: true }));
    expect(html).toContain('data-today="true"');
    expect(html).toMatch(/>Mon<\/span>/);
    expect(html).toMatch(/>19<\/span>/);
    const sunday = renderToStaticMarkup(createElement(DayHead, { dow: 0, dayNumber: "", today: false }));
    expect(sunday).toMatch(/>Sun<\/span>/);
    expect(sunday).not.toContain("data-today=");
    expect(sunday.match(/<span/g)).toHaveLength(2);
  });
});

describe("an event's inside", () => {
  const block = { timeText: "10:00 – 11:00", timeClass: "time", titleClass: "title" };
  const week = { type: "timeGridWeek" };
  const at = (hour: number, minute: number) => new Date(Date.UTC(2026, 10, 11, hour, minute));
  const timed = (title: string, start: Date, end: Date) => ({ title, allDay: false, start, end });
  const markup = (inside: ReturnType<typeof eventContent>) =>
    renderToStaticMarkup(createElement(Fragment, null, inside as ReactNode));

  it("is FullCalendar's own in month and the all-day row, dragged ones too", () => {
    const standup = timed("Standup", at(10, 0), at(11, 0));
    expect(eventContent({ ...block, isMirror: false, event: standup, view: { type: "dayGridMonth" } })).toBe(true);
    expect(eventContent({ ...block, isMirror: true, event: standup, view: { type: "dayGridMonth" } })).toBe(true);
    expect(eventContent({ ...block, isMirror: false, event: { ...standup, allDay: true }, view: week })).toBe(true);
  });

  it("puts the time on a second line from 45 minutes: the range from an hour, the start in 11 px under it", () => {
    const hour = markup(
      eventContent({ ...block, isMirror: false, event: timed("Design review", at(11, 0), at(12, 0)), view: week }),
    );
    expect(hour).toContain("Design review");
    expect(hour).toContain("10:00 – 11:00");
    expect(hour).toContain("text-event-time");
    const short = markup(
      eventContent({ ...block, isMirror: false, event: timed("Groceries", at(17, 30), at(18, 15)), view: week }),
    );
    expect(short).toContain("text-[11px]");
    expect(short).toContain(">10:00<");
    expect(short).not.toContain("11:00");
    expect(short).not.toContain("@min-[120px]");
  });

  it("keeps a short block to one line, its start time dropping out where it is narrow", () => {
    const standup = markup(
      eventContent({ ...block, isMirror: false, event: timed("Team standup", at(9, 30), at(10, 0)), view: week }),
    );
    expect(standup).toContain("Team standup");
    expect(standup).toContain("@min-[120px]/ev:inline");
    expect(standup).toContain(">10:00<");
  });

  it("writes (No title) over the time of a selection's block", () => {
    const inside = eventContent({
      ...block,
      isMirror: true,
      event: { title: "", allDay: false, start: null, end: null },
      view: week,
    });
    expect(inside).not.toBe(true);
    expect(renderToStaticMarkup(createElement(Fragment, null, inside as ReactNode))).toBe(
      '<div class="time">10:00 – 11:00</div><div class="title">(No title)</div>',
    );
  });
});

describe("the selection", () => {
  it("is let go through whichever view holds it", () => {
    let cleared = 0;
    const unhold = holdSelection(() => {
      cleared += 1;
    });
    releaseSelection();
    unhold();
    releaseSelection();
    expect(cleared).toBe(1);
  });
});
