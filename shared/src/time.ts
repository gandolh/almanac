import { z } from "zod";

export const DEFAULT_TIME_ZONE = "Europe/Bucharest";

export const MAX_RANGE_DAYS = 400;

export const DAY_MS = 86_400_000;

const ZONE_NAME = /^(?:UTC|[A-Z][A-Za-z0-9_+-]*(?:\/[A-Z][A-Za-z0-9_+-]*)+)$/;

export function isIanaZone(zone: string): boolean {
  if (!ZONE_NAME.test(zone)) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;

export function formatInstant(ms: number): string {
  return new Date(Math.floor(ms / 1000) * 1000).toISOString().replace(/\.\d{3}Z$/, "Z");
}

export function parseInstant(iso: string): number {
  return Date.parse(iso);
}

function canonicalInstant(value: string): string | undefined {
  const ms = parseInstant(value);
  if (!Number.isFinite(ms)) return undefined;
  const instant = formatInstant(ms);
  return INSTANT.test(instant) && !instant.startsWith("0000") ? instant : undefined;
}

export const dateSchema = z.iso.date({ message: "must be a date as YYYY-MM-DD" });

export const instantSchema = z.iso
  .datetime({ offset: true, message: "must be an ISO date and time with Z or an offset" })
  .transform((value, ctx) => {
    const instant = canonicalInstant(value);
    if (instant === undefined) {
      ctx.addIssue({ code: "custom", message: "must be a real time between the years 1 and 9999" });
      return z.NEVER;
    }
    return instant;
  });

export const occurrenceKeySchema = z
  .string()
  .refine(
    (value) =>
      (DATE.test(value) && dateSchema.safeParse(value).success) ||
      (INSTANT.test(value) && canonicalInstant(value) === value),
    { message: "must be an occurrence key: 2026-10-16T07:00:00Z, or 2026-10-16 for an all-day event" },
  );
export type OccurrenceKey = z.infer<typeof occurrenceKeySchema>;

export function isDateKey(key: string): boolean {
  return DATE.test(key);
}

const dateFormats = new Map<string, Intl.DateTimeFormat>();

function dateFormat(timeZone: string): Intl.DateTimeFormat {
  let format = dateFormats.get(timeZone);
  if (format === undefined) {
    format = new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" });
    dateFormats.set(timeZone, format);
  }
  return format;
}

export function dateInZone(ms: number, timeZone: string): string {
  const parts = dateFormat(timeZone).formatToParts(ms);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? "";
  return `${part("year").padStart(4, "0")}-${part("month")}-${part("day")}`;
}

export function addDays(date: string, days: number): string {
  const [year = 0, month = 1, day = 1] = date.split("-").map(Number);
  const at = new Date(0);
  at.setUTCFullYear(year, month - 1, day + days);
  return at.toISOString().slice(0, 10);
}

export interface DateRange {
  start: string;
  end: string;
}

export function allDayRange(from: number, to: number, timeZone: string): DateRange {
  return { start: dateInZone(from, timeZone), end: addDays(dateInZone(to - 1, timeZone), 1) };
}
