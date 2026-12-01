import { WEEKDAYS, type Repeat, type RepeatEnd, type Weekday } from "./event.js";
import { DAY_MS, dateInZone, isDateKey, parseInstant } from "./time.js";

const WORKDAYS: readonly Weekday[] = ["MO", "TU", "WE", "TH", "FR"];

const WEEKDAY_NAMES: Record<Weekday, string> = {
  MO: "Monday",
  TU: "Tuesday",
  WE: "Wednesday",
  TH: "Thursday",
  FR: "Friday",
  SA: "Saturday",
  SU: "Sunday",
};

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

export function startDate(start: string, timeZone: string): string {
  return isDateKey(start) ? start : dateInZone(parseInstant(start), timeZone);
}

function dateParts(date: string): { year: number; month: number; day: number } {
  const [year = 1, month = 1, day = 1] = date.split("-").map(Number);
  return { year, month, day };
}

export function weekdayOf(date: string): Weekday {
  const { year, month, day } = dateParts(date);
  const at = new Date(0);
  at.setUTCFullYear(year, month - 1, day);
  return WEEKDAYS[(at.getUTCDay() + 6) % 7] ?? "MO";
}

function weeklyDays(repeat: Repeat, date: string): Weekday[] {
  return repeat.byDay !== undefined && repeat.byDay.length > 0
    ? WEEKDAYS.filter((day) => repeat.byDay?.includes(day))
    : [weekdayOf(date)];
}

const wallFormats = new Map<string, Intl.DateTimeFormat>();

function wallClock(ms: number, timeZone: string): number {
  let format = wallFormats.get(timeZone);
  if (format === undefined) {
    format = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
    });
    wallFormats.set(timeZone, format);
  }
  const parts = format.formatToParts(ms);
  const part = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  const at = new Date(0);
  at.setUTCFullYear(part("year"), part("month") - 1, part("day"));
  at.setUTCHours(part("hour"), part("minute"), part("second"), 0);
  return at.getTime();
}

function instantOfWallClock(wall: number, timeZone: string): number {
  const before = wallClock(wall - DAY_MS, timeZone) - (wall - DAY_MS);
  const after = wallClock(wall + DAY_MS, timeZone) - (wall + DAY_MS);
  const fits = [wall - before, wall - after].filter((ms) => wallClock(ms, timeZone) === wall);
  return fits.length > 0 ? Math.max(...fits) : wall - before;
}

function untilInstant(date: string, timeZone: string): string {
  const { year, month, day } = dateParts(date);
  const wall = new Date(0);
  wall.setUTCFullYear(year, month - 1, day);
  wall.setUTCHours(23, 59, 59, 0);
  const iso = new Date(instantOfWallClock(wall.getTime(), timeZone)).toISOString();
  return `${iso.slice(0, 4)}${iso.slice(5, 7)}${iso.slice(8, 10)}T${iso.slice(11, 13)}${iso.slice(14, 16)}${iso.slice(17, 19)}Z`;
}

function endPart(end: RepeatEnd, allDay: boolean, timeZone: string): string {
  switch (end.type) {
    case "never":
      return "";
    case "count":
      return `;COUNT=${end.count}`;
    case "until":
      return `;UNTIL=${allDay ? end.date.replaceAll("-", "") : untilInstant(end.date, timeZone)}`;
  }
}

export function repeatToRRule(repeat: Repeat, start: string, timeZone: string): string {
  const date = startDate(start, timeZone);
  const { month, day } = dateParts(date);
  const rule = {
    daily: () => "FREQ=DAILY",
    weekdays: () => `FREQ=WEEKLY;BYDAY=${WORKDAYS.join(",")}`,
    weekly: () => `FREQ=WEEKLY;BYDAY=${weeklyDays(repeat, date).join(",")}`,
    monthly: () => `FREQ=MONTHLY;BYMONTHDAY=${day}`,
    yearly: () => `FREQ=YEARLY;BYMONTH=${month};BYMONTHDAY=${day}`,
  }[repeat.freq]();
  return rule + endPart(repeat.end, isDateKey(start), timeZone);
}

const UNTIL_DATE = /^(\d{4})(\d{2})(\d{2})$/;
const UNTIL_INSTANT = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/;
const DAY_LIST = /^(?:MO|TU|WE|TH|FR|SA|SU)(?:,(?:MO|TU|WE|TH|FR|SA|SU))*$/;

function plainNumber(value: string | undefined): number | undefined {
  return value !== undefined && /^[1-9]\d{0,5}$/.test(value) ? Number(value) : undefined;
}

export function rruleToRepeat(rrule: string, start: string, timeZone: string): Repeat {
  const parts = new Map<string, string>();
  for (const part of rrule.replace(/^RRULE:/, "").split(";")) {
    const [name = "", value = "", ...rest] = part.split("=");
    if (rest.length > 0 || parts.has(name)) throw new Error(`Not a repeat preset: ${rrule}`);
    parts.set(name, value);
  }
  const known = new Set(["FREQ", "BYDAY", "BYMONTHDAY", "BYMONTH", "UNTIL", "COUNT"]);
  if ([...parts.keys()].some((name) => !known.has(name))) throw new Error(`Not a repeat preset: ${rrule}`);

  let end: RepeatEnd = { type: "never" };
  const until = parts.get("UNTIL");
  const count = parts.get("COUNT");
  if (until !== undefined && count !== undefined) throw new Error(`Not a repeat preset: ${rrule}`);
  if (count !== undefined) {
    const n = plainNumber(count);
    if (n === undefined) throw new Error(`Not a repeat preset: ${rrule}`);
    end = { type: "count", count: n };
  } else if (until !== undefined) {
    const asDate = UNTIL_DATE.exec(until);
    const asInstant = UNTIL_INSTANT.exec(until);
    if (asDate) end = { type: "until", date: `${asDate[1]}-${asDate[2]}-${asDate[3]}` };
    else if (asInstant) {
      const [, y, mo, d, h, mi, s] = asInstant;
      end = { type: "until", date: dateInZone(parseInstant(`${y}-${mo}-${d}T${h}:${mi}:${s}Z`), timeZone) };
    } else throw new Error(`Not a repeat preset: ${rrule}`);
  }

  const byDay = parts.get("BYDAY");
  if (byDay !== undefined && !DAY_LIST.test(byDay)) throw new Error(`Not a repeat preset: ${rrule}`);
  const freq = parts.get("FREQ");
  if (freq !== "WEEKLY" && byDay !== undefined) throw new Error(`Not a repeat preset: ${rrule}`);
  switch (freq) {
    case "DAILY":
      return { freq: "daily", end };
    case "WEEKLY": {
      const days = byDay === undefined ? [weekdayOf(startDate(start, timeZone))] : (byDay.split(",") as Weekday[]);
      const ordered = WEEKDAYS.filter((day) => days.includes(day));
      if (ordered.join(",") === WORKDAYS.join(",")) return { freq: "weekdays", end };
      return { freq: "weekly", byDay: ordered, end };
    }
    case "MONTHLY":
      return { freq: "monthly", end };
    case "YEARLY":
      return { freq: "yearly", end };
    default:
      throw new Error(`Not a repeat preset: ${rrule}`);
  }
}

function shortDate(date: string): string {
  const { year, month, day } = dateParts(date);
  return `${day} ${MONTH_NAMES[month - 1]?.slice(0, 3)} ${year}`;
}

export function describeRepeat(repeat: Repeat, start: string, timeZone: string): string {
  const date = startDate(start, timeZone);
  const { month, day } = dateParts(date);
  const what = {
    daily: () => "Daily",
    weekdays: () => "Every weekday (Monday to Friday)",
    weekly: () =>
      `Weekly on ${weeklyDays(repeat, date)
        .map((d) => WEEKDAY_NAMES[d])
        .join(", ")}`,
    monthly: () => `Monthly on day ${day}`,
    yearly: () => `Annually on ${day} ${MONTH_NAMES[month - 1]}`,
  }[repeat.freq]();
  switch (repeat.end.type) {
    case "never":
      return what;
    case "until":
      return `${what}, until ${shortDate(repeat.end.date)}`;
    case "count":
      return `${what}, ${repeat.end.count} ${repeat.end.count === 1 ? "time" : "times"}`;
  }
}
