import type { Occurrence } from "@almanac/shared";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Temporal } from "../dates";
import { isOnDay } from "../year/days";
import { DayRows, rowTime } from "./DayRows";

const ZONE = "Europe/Bucharest";

function occurrence(
  id: string,
  title: string,
  start: string,
  end: string,
  extra: Partial<Occurrence> = {},
): Occurrence {
  return {
    id,
    eventId: 1,
    seriesId: null,
    originalStart: null,
    calendarId: 1,
    title,
    location: "",
    notes: "",
    allDay: false,
    start,
    end,
    repeat: null,
    reminderMinutes: null,
    ...extra,
  };
}

const RUN = occurrence("a", "Run", "2026-11-11T05:00:00Z", "2026-11-11T05:45:00Z");
const STANDUP = occurrence("b", "Team standup", "2026-11-11T07:30:00Z", "2026-11-11T08:00:00Z");
const REVIEW = occurrence("c", "Design review", "2026-11-11T09:00:00Z", "2026-11-11T10:00:00Z", { location: "Room 2" });

const day = (date: string) => Temporal.PlainDate.from(date);

// Bucharest is UTC+2 in November.
const TRIP = occurrence("d", "Trip", "2026-11-14T08:00:00Z", "2026-11-16T10:00:00Z");
const TRAIN = occurrence("e", "Night train", "2026-11-10T20:00:00Z", "2026-11-11T04:00:00Z");

function rows(now: string | null, list: Occurrence[] = [RUN, STANDUP, REVIEW]): string {
  return renderToStaticMarkup(
    createElement(DayRows, {
      occurrences: list,
      calendars: [],
      day: day("2026-11-11"),
      timeZone: ZONE,
      now,
      onOpen: () => undefined,
    }),
  );
}

describe("rowTime", () => {
  it("writes the range on the display zone's clock, or All day", () => {
    expect(rowTime(RUN, day("2026-11-11"), ZONE)).toBe("07:00 – 07:45");
    expect(rowTime({ allDay: true, start: "2026-11-12", end: "2026-11-13" }, day("2026-11-12"), ZONE)).toBe("All day");
  });

  it("says from, all day and until on the days of a longer event", () => {
    const times = ["2026-11-14", "2026-11-15", "2026-11-16"].map((date) => rowTime(TRIP, day(date), ZONE));
    expect(times).toEqual(["From 10:00", "All day", "Until 12:00"]);
  });

  it("keeps both times on the first day of an event over within 24 hours", () => {
    const times = ["2026-11-10", "2026-11-11"].map((date) => rowTime(TRAIN, day(date), ZONE));
    expect(times).toEqual(["22:00 – 06:00", "Until 06:00"]);
  });

  it("writes an event that ends at midnight on its own day only", () => {
    const party = occurrence("f", "Party", "2026-11-11T18:00:00Z", "2026-11-11T22:00:00Z");
    expect(rowTime(party, day("2026-11-11"), ZONE)).toBe("20:00 – 00:00");
    expect(isOnDay(party, day("2026-11-12"), ZONE)).toBe(false);
  });

  it("says All day for a longer event on every day it covers from midnight to midnight", () => {
    const away = occurrence("g", "Away", "2026-11-13T22:00:00Z", "2026-11-15T22:00:00Z");
    const times = ["2026-11-14", "2026-11-15"].map((date) => rowTime(away, day(date), ZONE));
    expect(times).toEqual(["All day", "All day"]);
  });
});

describe("DayRows", () => {
  it("puts the now rule between the rows the clock is between", () => {
    const html = rows("10:30");
    expect(html.indexOf("Team standup")).toBeLessThan(html.indexOf('aria-label="Now, 10:30"'));
    expect(html.indexOf('aria-label="Now, 10:30"')).toBeLessThan(html.indexOf("Design review"));
  });

  it("puts it last when every row has started, and leaves it out on another day", () => {
    const html = rows("12:00");
    expect(html.indexOf("Design review")).toBeLessThan(html.indexOf('aria-label="Now, 12:00"'));
    expect(rows(null)).not.toContain("Now,");
  });

  it("puts the now rule before tonight's event when the night train and breakfast are over", () => {
    const breakfast = occurrence("h", "Breakfast", "2026-11-11T06:00:00Z", "2026-11-11T06:30:00Z");
    const dinner = occurrence("i", "Dinner", "2026-11-11T17:00:00Z", "2026-11-11T18:00:00Z");
    const html = rows("15:29", [TRAIN, breakfast, dinner]);
    const rule = html.indexOf('aria-label="Now, 15:29"');
    expect(html.indexOf("Breakfast")).toBeLessThan(rule);
    expect(rule).toBeLessThan(html.indexOf("Dinner"));
    expect(html).toContain("Until 06:00");
  });

  it("shows the place under the title", () => {
    expect(rows(null)).toMatch(/Design review<\/span><span[^>]*>.*Room 2/);
  });
});
