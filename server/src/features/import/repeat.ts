import {
  REPEAT_COUNT_MAX,
  REPEAT_UNTIL_MAX,
  WEEKDAYS,
  addDays,
  weekdayOf,
  type Repeat,
  type RepeatEnd,
  type Weekday,
} from "@almanac/shared";
import { Temporal } from "temporal-polyfill";
import { readValue, wallOf, type SeriesClock } from "./values.js";

export type Preset = { repeat: Repeat } | { dropped: string };

const KNOWN_PARTS = new Set(["freq", "interval", "count", "until", "byday", "bymonthday", "bymonth", "wkst"]);
const PLAIN_DAY = /^(?:MO|TU|WE|TH|FR|SA|SU)$/;
const WORKDAYS = "MO,TU,WE,TH,FR";
const UNITS: Record<string, string> = {
  DAILY: "days",
  WEEKLY: "weeks",
  MONTHLY: "months",
  YEARLY: "years",
};

function list(value: unknown): unknown[] {
  if (value === undefined) return [];
  return Array.isArray(value) ? value : [value];
}

function dropped(why: string): Preset {
  return { dropped: why };
}

function notPreset(why: string): Preset {
  return dropped(`${why}, which isn't one of Almanac's repeats`);
}

function weekly(days: readonly Weekday[], end: RepeatEnd): Repeat {
  const ordered = WEEKDAYS.filter((day) => days.includes(day));
  if (ordered.join(",") === WORKDAYS) return { freq: "weekdays", end };
  return { freq: "weekly", byDay: ordered, end };
}

function untilDate(value: unknown, start: string, clock: SeriesClock): string | undefined {
  const stamp = readValue(value, undefined, clock.zone);
  if (stamp === undefined) return undefined;
  if (stamp.allDay) return stamp.date;
  const wall = wallOf(stamp.ms, clock.allDay ? stamp.zone : clock.zone);
  const date = wall.toPlainDate().toString();
  if (clock.allDay || date === start) return date;
  return Temporal.PlainTime.compare(wall.toPlainTime(), clock.time) < 0 ? addDays(date, -1) : date;
}

function endOf(rule: Record<string, unknown>, start: string, clock: SeriesClock): RepeatEnd | string {
  const { count, until } = rule;
  if (count !== undefined && until !== undefined) return "has both an end date and a number of times";
  if (count !== undefined) {
    if (typeof count !== "number" || !Number.isInteger(count) || count < 1)
      return "has a number of times that can't be read";
    if (count > REPEAT_COUNT_MAX) return `repeats ${count} times, more than Almanac's ${REPEAT_COUNT_MAX}`;
    return { type: "count", count };
  }
  if (until === undefined) return { type: "never" };
  const date = untilDate(until, start, clock);
  if (date === undefined) return "has an end date that can't be read";
  if (date < start) return "ends before it starts";
  return date > REPEAT_UNTIL_MAX ? { type: "never" } : { type: "until", date };
}

export function presetOf(rule: Record<string, unknown>, start: string, clock: SeriesClock): Preset {
  if (Object.keys(rule).some((part) => !KNOWN_PARTS.has(part)))
    return dropped("uses a rule part Almanac's repeats don't have");
  const freq = typeof rule.freq === "string" ? rule.freq : "";
  const unit = UNITS[freq];
  if (unit === undefined) return notPreset("repeats more often than once a day");
  if (rule.interval !== undefined && rule.interval !== 1)
    return notPreset(`repeats every ${String(rule.interval)} ${unit}`);

  const days = list(rule.byday);
  if (days.some((day) => typeof day !== "string" || !PLAIN_DAY.test(day))) {
    return notPreset("repeats on a numbered weekday, such as the third Friday");
  }
  const monthDays = list(rule.bymonthday);
  const months = list(rule.bymonth);
  const [, month = 0, day = 0] = start.split("-").map(Number);

  const end = endOf(rule, start, clock);
  if (typeof end === "string") return dropped(end);
  const byDay = days as Weekday[];

  switch (freq) {
    case "DAILY":
    case "WEEKLY":
      if (monthDays.length > 0 || months.length > 0) return notPreset("repeats on set days of the month or year");
      if (freq === "DAILY" && byDay.length === 0) return { repeat: { freq: "daily", end } };
      return { repeat: weekly(byDay.length > 0 ? byDay : [weekdayOf(start)], end) };
    case "MONTHLY":
      if (byDay.length > 0 || months.length > 0) return notPreset("repeats on set weekdays or months");
      if (monthDays.length > 0 && (monthDays.length > 1 || monthDays[0] !== day)) {
        return notPreset("repeats on other days of the month than the one it starts on");
      }
      return { repeat: { freq: "monthly", end } };
    default:
      if (byDay.length > 0) return notPreset("repeats on set weekdays");
      if (months.length > 1 || (months.length === 1 && months[0] !== month)) {
        return notPreset("repeats in other months than the one it starts in");
      }
      if (monthDays.length > 1 || (monthDays.length === 1 && monthDays[0] !== day)) {
        return notPreset("repeats on other days than the one it starts on");
      }
      return { repeat: { freq: "yearly", end } };
  }
}
