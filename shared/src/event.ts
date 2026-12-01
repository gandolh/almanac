import { z } from "zod";
import {
  DAY_MS,
  MAX_RANGE_DAYS,
  dateInZone,
  dateSchema,
  instantSchema,
  occurrenceKeySchema,
  parseInstant,
} from "./time.js";

/** RFC 5545's weekday codes, Monday first (weeks start on Monday). */
export const WEEKDAYS = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"] as const;
export const weekdaySchema = z.enum(WEEKDAYS);
export type Weekday = z.infer<typeof weekdaySchema>;

export const REPEAT_FREQS = ["daily", "weekdays", "weekly", "monthly", "yearly"] as const;
export const repeatFreqSchema = z.enum(REPEAT_FREQS);
export type RepeatFreq = z.infer<typeof repeatFreqSchema>;

export const REPEAT_COUNT_MAX = 730;
export const REPEAT_UNTIL_MAX = "9998-12-31";

export const repeatEndSchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("never") }),
  z.strictObject({
    type: z.literal("until"),
    date: dateSchema.refine((date) => date <= REPEAT_UNTIL_MAX, {
      message: `must be on or before ${REPEAT_UNTIL_MAX}`,
    }),
  }),
  z.strictObject({
    type: z.literal("count"),
    count: z
      .number()
      .int()
      .min(1, { message: `must be 1 to ${REPEAT_COUNT_MAX}` })
      .max(REPEAT_COUNT_MAX, { message: `must be 1 to ${REPEAT_COUNT_MAX}` }),
  }),
]);
export type RepeatEnd = z.infer<typeof repeatEndSchema>;

function checkByDay(repeat: { freq: string; byDay?: unknown }, ctx: z.RefinementCtx): void {
  if (repeat.byDay !== undefined && repeat.freq !== "weekly") {
    ctx.addIssue({ code: "custom", path: ["byDay"], message: "is for a weekly repeat only" });
  }
}

export const repeatSchema = z
  .strictObject({
    freq: repeatFreqSchema,
    byDay: z
      .array(weekdaySchema)
      .min(1, { message: "pick at least one day" })
      .transform((days) => WEEKDAYS.filter((day) => days.includes(day)))
      .optional(),
    end: repeatEndSchema,
  })
  .superRefine(checkByDay);
export type Repeat = z.infer<typeof repeatSchema>;

export const storedRepeatSchema = z
  .strictObject({
    freq: repeatFreqSchema,
    byDay: z.array(weekdaySchema).min(1).optional(),
    end: repeatEndSchema,
  })
  .superRefine(checkByDay);

export const EDIT_SCOPES = ["this", "following", "all"] as const;
export const editScopeSchema = z.enum(EDIT_SCOPES);
export type EditScope = z.infer<typeof editScopeSchema>;

export const EVENT_TITLE_MAX = 200;
export const EVENT_LOCATION_MAX = 1000;
export const EVENT_NOTES_MAX = 20_000;
export const EVENT_LENGTH_MAX_DAYS = 3660;

export const TIMED_REMINDERS = [0, 5, 10, 15, 30, 60, 120, 1440] as const;
export const ALL_DAY_REMINDERS = [-540, 900] as const;

export function remindersFor(allDay: boolean): readonly number[] {
  return allDay ? ALL_DAY_REMINDERS : TIMED_REMINDERS;
}

export function describeReminder(minutes: number, allDay: boolean): string {
  if (allDay) {
    const days = Math.ceil(minutes / 1440);
    const clock = days * 1440 - minutes;
    const time = `${String(Math.floor(clock / 60)).padStart(2, "0")}:${String(clock % 60).padStart(2, "0")}`;
    const day = days === 0 ? "on the day" : days === 1 ? "the day before" : `${days} days before`;
    return `${day} at ${time}`;
  }
  if (minutes === 0) return "at the start";
  const unit = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"} before`;
  if (minutes % 1440 === 0) return unit(minutes / 1440, "day");
  if (minutes % 60 === 0) return unit(minutes / 60, "hour");
  return unit(minutes, "minute");
}

const titleSchema = z
  .string({ error: "an event needs a title" })
  .trim()
  .min(1, { message: "an event needs a title" })
  .max(EVENT_TITLE_MAX, { message: `must be at most ${EVENT_TITLE_MAX} characters` });

const eventFields = {
  calendarId: z.number({ error: "must be a calendar id" }).int().positive({ message: "must be a calendar id" }),
  title: titleSchema,
  location: z
    .string()
    .trim()
    .max(EVENT_LOCATION_MAX, { message: `must be at most ${EVENT_LOCATION_MAX} characters` }),
  notes: z
    .string()
    .trim()
    .max(EVENT_NOTES_MAX, { message: `must be at most ${EVENT_NOTES_MAX} characters` }),
  allDay: z.boolean(),
  start: z.string(),
  end: z.string(),
  repeat: repeatSchema.nullable(),
  reminderMinutes: z.number({ error: "must be a number of minutes, or null for none" }).int().nullable(),
};

function settleTimes<T extends { allDay: boolean; start: string; end: string; reminderMinutes: number | null }>(
  value: T,
  ctx: z.RefinementCtx,
): T {
  if (value.reminderMinutes !== null && !remindersFor(value.allDay).includes(value.reminderMinutes)) {
    const choices = remindersFor(value.allDay).join(", ");
    ctx.addIssue({
      code: "custom",
      path: ["reminderMinutes"],
      message: `must be null or one of ${choices} for ${value.allDay ? "an all-day" : "a timed"} event`,
    });
  }
  const parser = value.allDay ? dateSchema : instantSchema;
  const what = value.allDay
    ? "must be a date as YYYY-MM-DD for an all-day event"
    : "must be an ISO date and time with Z or an offset, such as 2026-10-16T10:00:00+03:00";
  const start = parser.safeParse(value.start);
  const end = parser.safeParse(value.end);
  if (!start.success) ctx.addIssue({ code: "custom", path: ["start"], message: what });
  if (!end.success) ctx.addIssue({ code: "custom", path: ["end"], message: what });
  if (!start.success || !end.success) return z.NEVER;
  if (end.data <= start.data) {
    ctx.addIssue({ code: "custom", path: ["end"], message: "must be after the start" });
    return z.NEVER;
  }
  if (parseInstant(end.data) - parseInstant(start.data) > EVENT_LENGTH_MAX_DAYS * DAY_MS) {
    ctx.addIssue({
      code: "custom",
      path: ["end"],
      message: `must be at most ${EVENT_LENGTH_MAX_DAYS} days after the start`,
    });
    return z.NEVER;
  }
  return { ...value, start: start.data, end: end.data };
}

export const eventInputSchema = z
  .strictObject({
    ...eventFields,
    location: eventFields.location.default(""),
    notes: eventFields.notes.default(""),
    repeat: eventFields.repeat.default(null),
    reminderMinutes: eventFields.reminderMinutes.default(null),
  })
  .transform(settleTimes);
export type EventInput = z.infer<typeof eventInputSchema>;

export const eventChangesSchema = z.strictObject(eventFields).partial();
export type EventChanges = z.infer<typeof eventChangesSchema>;

export const eventPatchSchema = z.strictObject({
  scope: editScopeSchema.optional(),
  occurrence: occurrenceKeySchema.optional(),
  changes: eventChangesSchema,
});
export type EventPatch = z.infer<typeof eventPatchSchema>;

export const eventDeleteQuerySchema = z.object({
  scope: editScopeSchema.optional(),
  occurrence: occurrenceKeySchema.optional(),
});
export type EventDeleteQuery = z.infer<typeof eventDeleteQuerySchema>;

export const occurrenceSchema = z.object({
  id: z.string(),
  eventId: z.number().int().positive(),
  seriesId: z.number().int().positive().nullable(),
  originalStart: occurrenceKeySchema.nullable(),
  calendarId: z.number().int().positive(),
  title: z.string(),
  location: z.string(),
  notes: z.string(),
  allDay: z.boolean(),
  start: occurrenceKeySchema,
  end: occurrenceKeySchema,
  repeat: storedRepeatSchema.nullable(),
  reminderMinutes: z.number().int().nullable(),
});
export type Occurrence = z.infer<typeof occurrenceSchema>;

export const occurrenceListSchema = z.object({ occurrences: z.array(occurrenceSchema) });
export type OccurrenceList = z.infer<typeof occurrenceListSchema>;

const queryInstant = z.preprocess(
  (value) => (typeof value === "string" ? value.replaceAll(" ", "+") : value),
  instantSchema,
);

export const occurrenceQuerySchema = z
  .object({ from: queryInstant, to: queryInstant })
  .superRefine(({ from, to }, ctx) => {
    const span = parseInstant(to) - parseInstant(from);
    if (span <= 0) ctx.addIssue({ code: "custom", path: ["to"], message: "must be after from" });
    else if (span > MAX_RANGE_DAYS * DAY_MS) {
      ctx.addIssue({ code: "custom", path: ["to"], message: `must be at most ${MAX_RANGE_DAYS} days after from` });
    }
  });
export type OccurrenceQuery = z.infer<typeof occurrenceQuerySchema>;

export function eventOccurrenceId(eventId: number): string {
  return `e${eventId}`;
}

export function seriesOccurrenceId(seriesId: number, key: string): string {
  return `s${seriesId}:${key}`;
}

export type ParsedOccurrenceId = { kind: "event"; eventId: number } | { kind: "series"; seriesId: number; key: string };

export function parseOccurrenceId(id: string): ParsedOccurrenceId | undefined {
  const row = /^e([1-9]\d{0,15})$/.exec(id);
  if (row) return { kind: "event", eventId: Number(row[1]) };
  const generated = /^s([1-9]\d{0,15}):(.+)$/.exec(id);
  if (generated && occurrenceKeySchema.safeParse(generated[2]).success) {
    return { kind: "series", seriesId: Number(generated[1]), key: generated[2] ?? "" };
  }
  return undefined;
}

export function occurrenceDate(occurrence: Pick<Occurrence, "allDay" | "start">, timeZone: string): string {
  return occurrence.allDay ? occurrence.start : dateInZone(parseInstant(occurrence.start), timeZone);
}

export function compareOccurrences(timeZone: string): (a: Occurrence, b: Occurrence) => number {
  const cmp = (x: string, y: string) => (x < y ? -1 : x > y ? 1 : 0);
  const dates = new Map<string, string>();
  const date = (occurrence: Occurrence) => {
    let found = dates.get(occurrence.start);
    if (found === undefined) {
      found = occurrenceDate(occurrence, timeZone);
      dates.set(occurrence.start, found);
    }
    return found;
  };
  return (a, b) =>
    cmp(date(a), date(b)) ||
    Number(b.allDay) - Number(a.allDay) ||
    cmp(a.start, b.start) ||
    cmp(b.end, a.end) ||
    cmp(a.id, b.id);
}
