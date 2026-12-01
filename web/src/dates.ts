import { Temporal } from "temporal-polyfill";

export { Temporal };

export type View = "day" | "week" | "month" | "year";

export type CalendarView = Exclude<View, "year">;

export const VIEWS: readonly View[] = ["day", "week", "month", "year"];

export const VIEW_LABELS: Readonly<Record<View, string>> = { day: "Day", week: "Week", month: "Month", year: "Year" };

export const DEFAULT_VIEW: View = "month";

export function isView(value: string): value is View {
  return (VIEWS as readonly string[]).includes(value);
}

export const MONTH_NAMES = [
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

export const MONTH_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

export const WEEKDAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;
export const WEEKDAY_SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
export const WEEKDAY_INITIALS = ["M", "T", "W", "T", "F", "S", "S"] as const;

export const WEEK_STARTS_ON = 1;

export function monthName(month: number): string {
  return MONTH_NAMES[month - 1] ?? "";
}

export function monthShort(month: number): string {
  return MONTH_SHORT[month - 1] ?? "";
}

export function weekdayName(dayOfWeek: number): string {
  return WEEKDAY_NAMES[dayOfWeek - 1] ?? "";
}

export function weekdayShort(dayOfWeek: number): string {
  return WEEKDAY_SHORT[dayOfWeek - 1] ?? "";
}

export function todayIn(timeZone: string, now: Temporal.Instant = Temporal.Now.instant()): Temporal.PlainDate {
  return now.toZonedDateTimeISO(timeZone).toPlainDate();
}

export function zonedOf(instant: string, timeZone: string): Temporal.ZonedDateTime {
  return Temporal.Instant.from(instant).toZonedDateTimeISO(timeZone);
}

export function wireInstant(instant: Temporal.Instant): string {
  return instant.round({ smallestUnit: "second", roundingMode: "floor" }).toString({ smallestUnit: "second" });
}

export function instantRange(span: DateSpan, timeZone: string): { from: string; to: string } {
  return {
    from: wireInstant(span.start.toZonedDateTime({ timeZone }).toInstant()),
    to: wireInstant(span.end.toZonedDateTime({ timeZone }).toInstant()),
  };
}

export function dateKey(date: Temporal.PlainDate): string {
  return date.toString();
}

const DATE_KEY = /^(\d{4})-(\d{2})-(\d{2})$/;

export function parseDateKey(key: string): Temporal.PlainDate | null {
  const match = DATE_KEY.exec(key);
  if (!match) return null;
  return dateFrom(Number(match[1]), Number(match[2]), Number(match[3]));
}

export function dateFrom(year: number, month: number, day: number): Temporal.PlainDate | null {
  if (![year, month, day].every(Number.isInteger) || year < 1 || year > 9999) return null;
  try {
    return Temporal.PlainDate.from({ year, month, day }, { overflow: "reject" });
  } catch {
    return null;
  }
}

export function sameDate(a: Temporal.PlainDate, b: Temporal.PlainDate): boolean {
  return Temporal.PlainDate.compare(a, b) === 0;
}

export interface DateSpan {
  start: Temporal.PlainDate;
  end: Temporal.PlainDate;
}

export function startOfWeek(date: Temporal.PlainDate): Temporal.PlainDate {
  return date.subtract({ days: (date.dayOfWeek - WEEK_STARTS_ON + 7) % 7 });
}

export function visibleRange(view: View, date: Temporal.PlainDate): DateSpan {
  switch (view) {
    case "day":
      return { start: date, end: date.add({ days: 1 }) };
    case "week": {
      const start = startOfWeek(date);
      return { start, end: start.add({ days: 7 }) };
    }
    case "month": {
      const first = date.with({ day: 1 });
      const last = first.add({ months: 1 }).subtract({ days: 1 });
      return { start: startOfWeek(first), end: startOfWeek(last).add({ days: 7 }) };
    }
    case "year": {
      const start = date.with({ month: 1, day: 1 });
      return { start, end: start.add({ years: 1 }) };
    }
  }
}

export function datesOf(span: DateSpan): Temporal.PlainDate[] {
  const dates: Temporal.PlainDate[] = [];
  for (let day = span.start; Temporal.PlainDate.compare(day, span.end) < 0; day = day.add({ days: 1 })) dates.push(day);
  return dates;
}

export function monthWeeks(month: Temporal.PlainYearMonth, weeks = 6): Temporal.PlainDate[][] {
  const start = startOfWeek(month.toPlainDate({ day: 1 }));
  return Array.from({ length: weeks }, (_, week) =>
    Array.from({ length: 7 }, (_, day) => start.add({ days: week * 7 + day })),
  );
}

export function stepDate(view: View, date: Temporal.PlainDate, by: number): Temporal.PlainDate {
  switch (view) {
    case "day":
      return date.add({ days: by });
    case "week":
      return date.add({ weeks: by });
    case "month":
      return date.add({ months: by }, { overflow: "constrain" });
    case "year":
      return date.add({ years: by }, { overflow: "constrain" });
  }
}

export const RANGE_DASH = " – ";

export function rangeTitle(view: View, date: Temporal.PlainDate): string {
  switch (view) {
    case "day":
      return `${date.day} ${monthName(date.month)} ${date.year}`;
    case "week": {
      const { start, end } = visibleRange("week", date);
      const last = end.subtract({ days: 1 });
      if (start.year !== last.year) {
        return `${monthShort(start.month)} ${start.year}${RANGE_DASH}${monthShort(last.month)} ${last.year}`;
      }
      if (start.month !== last.month)
        return `${monthShort(start.month)}${RANGE_DASH}${monthShort(last.month)} ${last.year}`;
      return `${start.day}${RANGE_DASH}${last.day} ${monthShort(last.month)} ${last.year}`;
    }
    case "month":
      return monthTitle(date);
    case "year":
      return String(date.year);
  }
}

export function rangeTitleShort(view: View, date: Temporal.PlainDate): string {
  switch (view) {
    case "day":
      return formatDate(date);
    case "week": {
      const { start, end } = visibleRange("week", date);
      const last = end.subtract({ days: 1 });
      if (start.year !== last.year)
        return `${monthShort(start.month)} ’${yy(start.year)}–${monthShort(last.month)} ’${yy(last.year)}`;
      if (start.month !== last.month) return `${monthShort(start.month)}–${monthShort(last.month)} ${last.year}`;
      return `${monthShort(last.month)} ${last.year}`;
    }
    case "month":
      return `${monthShort(date.month)} ${date.year}`;
    case "year":
      return String(date.year);
  }
}

function yy(year: number): string {
  return String(year % 100).padStart(2, "0");
}

export function monthTitle(month: { year: number; month: number }): string {
  return `${monthName(month.month)} ${month.year}`;
}

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

export function formatTime(time: { readonly hour: number; readonly minute: number }): string {
  return `${pad2(time.hour)}:${pad2(time.minute)}`;
}

export function formatDate(date: { readonly year: number; readonly month: number; readonly day: number }): string {
  return `${date.day} ${monthShort(date.month)} ${date.year}`;
}

export function formatDayLong(date: {
  readonly dayOfWeek: number;
  readonly month: number;
  readonly day: number;
}): string {
  return `${weekdayName(date.dayOfWeek)}, ${date.day} ${monthName(date.month)}`;
}

export function formatDayFull(date: Temporal.PlainDate): string {
  return `${formatDayLong(date)} ${date.year}`;
}
