import {
  EVENT_LOCATION_MAX,
  EVENT_NOTES_MAX,
  EVENT_TITLE_MAX,
  REPEAT_COUNT_MAX,
  WEEKDAYS,
  describeReminder,
  describeRepeat,
  isDateKey,
  remindersFor,
  startDate as seriesStartDate,
  type Calendar,
  type Occurrence,
  type Repeat,
  type RepeatFreq,
  type Weekday,
} from "@almanac/shared";
import { displayTitle } from "../calendar/events";
import type { EventInputBody, EventPatchBody } from "../data/occurrences";
import { Temporal, formatTime, parseDateKey, todayIn, wireInstant, zonedOf } from "../dates";
import type { AskScopeOptions } from "./scope";

export { EVENT_LOCATION_MAX, EVENT_NOTES_MAX, EVENT_TITLE_MAX, REPEAT_COUNT_MAX };

export type RepeatPreset = "none" | "daily" | "weekly" | "weekdays" | "monthly" | "yearly" | "custom";

export type RepeatEndKind = "never" | "until" | "count";

export interface RepeatDraft {
  preset: RepeatPreset;
  days: Weekday[];
  end: RepeatEndKind;
  until: string;
  count: string;
}

export interface EventDraft {
  title: string;
  calendarId: number | null;
  allDay: boolean;
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
  repeat: RepeatDraft;
  repeatTouched: boolean;
  origin: { repeat: Repeat | null; anchor: string } | null;
  location: string;
  notes: string;
  reminderMinutes: number | null;
}

export interface FormSeed {
  start?: string;
  end?: string;
  allDay?: boolean;
  title?: string;
  calendarId?: number | null;
}

const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;

function parseTime(text: string): Temporal.PlainTime | null {
  const match = TIME.exec(text);
  return match ? Temporal.PlainTime.from({ hour: Number(match[1]), minute: Number(match[2]) }) : null;
}

function dateTimeOf(date: string, time: string): Temporal.PlainDateTime | null {
  const day = parseDateKey(date);
  const clock = parseTime(time);
  return day && clock ? day.toPlainDateTime(clock) : null;
}

function startOf(draft: EventDraft): Temporal.PlainDateTime | null {
  return draft.allDay ? dateTimeOf(draft.startDate, "00:00") : dateTimeOf(draft.startDate, draft.startTime);
}

function endOf(draft: EventDraft): Temporal.PlainDateTime | null {
  return draft.allDay ? dateTimeOf(draft.endDate, "00:00") : dateTimeOf(draft.endDate, draft.endTime);
}

function minutesBetween(from: Temporal.PlainDateTime, to: Temporal.PlainDateTime): number {
  return Math.round(from.until(to, { largestUnit: "minute" }).total("minute"));
}

export function parseTimeText(text: string): string | null {
  const match = /^\s*(\d{1,2})(?:[:.]?(\d{2}))?\s*$/.exec(text);
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2] ?? "0");
  if (hour > 23 || minute > 59) return null;
  return formatTime({ hour, minute });
}

export function durationLabel(minutes: number): string {
  if (minutes < 60) return minutes === 1 ? "1 min" : `${minutes} mins`;
  const hours = Number((minutes / 60).toFixed(2));
  return hours === 1 ? "1 hr" : `${hours} hrs`;
}

export interface TimeOption {
  value: string;
  label: string;
}

const TIME_STEP = 15;

function slots(): string[] {
  const all: string[] = [];
  for (let minute = 0; minute < 24 * 60; minute += TIME_STEP) {
    all.push(formatTime({ hour: Math.floor(minute / 60), minute: minute % 60 }));
  }
  return all;
}

const SLOTS = slots();

export function startTimeOptions(): TimeOption[] {
  return SLOTS.map((value) => ({ value, label: value }));
}

export function endTimeOptions(draft: Pick<EventDraft, "startDate" | "startTime" | "endDate">): TimeOption[] {
  const start = dateTimeOf(draft.startDate, draft.startTime);
  if (!start) return startTimeOptions();
  const options: TimeOption[] = [];
  for (const value of SLOTS) {
    const end = dateTimeOf(draft.endDate, value);
    if (!end) return startTimeOptions();
    const minutes = minutesBetween(start, end);
    if (minutes > 0) options.push({ value, label: `${value} (${durationLabel(minutes)})` });
  }
  return options;
}

export function defaultSpan(
  timeZone: string,
  now: Temporal.Instant = Temporal.Now.instant(),
): { start: Temporal.PlainDateTime; end: Temporal.PlainDateTime } {
  const wall = now.toZonedDateTimeISO(timeZone).toPlainDateTime();
  const start = wall.round({ smallestUnit: "hour", roundingMode: "floor" }).add({ hours: 1 });
  return { start, end: start.add({ hours: 1 }) };
}

function dayOfWire(value: string | undefined, timeZone: string): Temporal.PlainDate | null {
  if (value === undefined) return null;
  if (isDateKey(value)) return parseDateKey(value);
  try {
    return zonedOf(value, timeZone).toPlainDate();
  } catch {
    return null;
  }
}

function momentOfWire(
  value: string | undefined,
  timeZone: string,
  time: Temporal.PlainTime,
): Temporal.PlainDateTime | null {
  if (value === undefined) return null;
  if (isDateKey(value)) return parseDateKey(value)?.toPlainDateTime(time) ?? null;
  try {
    return zonedOf(value, timeZone).toPlainDateTime();
  } catch {
    return null;
  }
}

export function draftOfSeed(
  seed: FormSeed,
  timeZone: string,
  now: Temporal.Instant = Temporal.Now.instant(),
): EventDraft {
  const fallback = defaultSpan(timeZone, now);
  let span: Pick<EventDraft, "startDate" | "startTime" | "endDate" | "endTime">;

  if (seed.allDay) {
    const first = dayOfWire(seed.start, timeZone) ?? todayIn(timeZone, now);
    const after = dayOfWire(seed.end, timeZone);
    let last = after ? after.subtract({ days: 1 }) : first;
    if (Temporal.PlainDate.compare(last, first) < 0) last = first;
    span = {
      startDate: first.toString(),
      startTime: formatTime(fallback.start),
      endDate: last.toString(),
      endTime: formatTime(fallback.end),
    };
  } else {
    const start = momentOfWire(seed.start, timeZone, fallback.start.toPlainTime()) ?? fallback.start;
    let end = momentOfWire(seed.end, timeZone, fallback.start.toPlainTime()) ?? start.add({ hours: 1 });
    if (Temporal.PlainDateTime.compare(end, start) <= 0) end = start.add({ hours: 1 });
    span = {
      startDate: start.toPlainDate().toString(),
      startTime: formatTime(start),
      endDate: end.toPlainDate().toString(),
      endTime: formatTime(end),
    };
  }

  return {
    title: seed.title ?? "",
    calendarId: seed.calendarId ?? null,
    allDay: seed.allDay === true,
    ...span,
    repeat: repeatDraftOf(null, span.startDate),
    repeatTouched: false,
    origin: null,
    location: "",
    notes: "",
    reminderMinutes: null,
  };
}

export function draftOfOccurrence(
  occurrence: Occurrence,
  timeZone: string,
  now: Temporal.Instant = Temporal.Now.instant(),
): EventDraft {
  const fallback = defaultSpan(timeZone, now);
  let span: Pick<EventDraft, "startDate" | "startTime" | "endDate" | "endTime">;
  if (occurrence.allDay) {
    const first = parseDateKey(occurrence.start) ?? todayIn(timeZone, now);
    let last = (parseDateKey(occurrence.end) ?? first.add({ days: 1 })).subtract({ days: 1 });
    if (Temporal.PlainDate.compare(last, first) < 0) last = first;
    span = {
      startDate: first.toString(),
      startTime: formatTime(fallback.start),
      endDate: last.toString(),
      endTime: formatTime(fallback.end),
    };
  } else {
    const start = zonedOf(occurrence.start, timeZone);
    const end = zonedOf(occurrence.end, timeZone);
    span = {
      startDate: start.toPlainDate().toString(),
      startTime: formatTime(start),
      endDate: end.toPlainDate().toString(),
      endTime: formatTime(end),
    };
  }
  const anchor = seriesStartDate(occurrence.originalStart ?? occurrence.start, timeZone);
  return {
    title: occurrence.title,
    calendarId: occurrence.calendarId,
    allDay: occurrence.allDay,
    ...span,
    repeat: repeatDraftOf(occurrence.repeat, anchor),
    repeatTouched: false,
    origin: { repeat: occurrence.repeat, anchor },
    location: occurrence.location,
    notes: occurrence.notes,
    reminderMinutes: occurrence.reminderMinutes,
  };
}

export function withStart(draft: EventDraft, change: Partial<Pick<EventDraft, "startDate" | "startTime">>): EventDraft {
  const next = { ...draft, ...change };
  const before = startOf(draft);
  const after = startOf(next);
  const end = endOf(draft);
  if (!before || !after || !end) return next;
  const length = minutesBetween(before, end);
  if (length < 0 || (length === 0 && !draft.allDay)) return next;
  const moved = end.add({ minutes: minutesBetween(before, after) });
  return draft.allDay
    ? { ...next, endDate: moved.toPlainDate().toString() }
    : { ...next, endDate: moved.toPlainDate().toString(), endTime: formatTime(moved) };
}

export function withEnd(draft: EventDraft, change: Partial<Pick<EventDraft, "endDate" | "endTime">>): EventDraft {
  return { ...draft, ...change };
}

export function withAllDay(draft: EventDraft, allDay: boolean): EventDraft {
  if (allDay === draft.allDay) return draft;
  return { ...withAllDayTimes(draft, allDay), reminderMinutes: null };
}

function withAllDayTimes(draft: EventDraft, allDay: boolean): EventDraft {
  if (allDay) {
    const start = parseDateKey(draft.startDate);
    const end = parseDateKey(draft.endDate);
    if (!start || !end) return { ...draft, allDay };
    const endsAtMidnight = draft.endTime === "00:00" && Temporal.PlainDate.compare(end, start) > 0;
    return { ...draft, allDay, endDate: (endsAtMidnight ? end.subtract({ days: 1 }) : end).toString() };
  }
  const start = dateTimeOf(draft.startDate, draft.startTime);
  const end = dateTimeOf(draft.endDate, draft.endTime);
  if (!start || !end || Temporal.PlainDateTime.compare(end, start) > 0) return { ...draft, allDay };
  const longer = start.add({ hours: 1 });
  return { ...draft, allDay, endDate: longer.toPlainDate().toString(), endTime: formatTime(longer) };
}

export interface DraftProblems {
  start?: string;
  end?: string;
  repeat?: string;
}

export function problemsOf(draft: EventDraft): DraftProblems {
  const problems: DraftProblems = {};
  const start = startOf(draft);
  const end = endOf(draft);
  if (!start) problems.start = "Enter a start date.";
  if (!end) problems.end = "Enter an end date.";
  else if (start) {
    if (draft.allDay) {
      if (Temporal.PlainDateTime.compare(end, start) < 0) problems.end = "The end date can't be before the start date.";
    } else if (Temporal.PlainDateTime.compare(end, start) <= 0) {
      problems.end = "The end must be after the start.";
    }
  }
  if (draft.repeat.preset !== "none" && (draft.repeatTouched || draft.origin === null)) {
    if (draft.repeat.end === "until") {
      const until = parseDateKey(draft.repeat.until);
      const first = parseDateKey(draft.startDate);
      if (!until) problems.repeat = "Enter the date the repeat ends.";
      else if (first && Temporal.PlainDate.compare(until, first) < 0)
        problems.repeat = "The repeat can't end before it starts.";
    } else if (draft.repeat.end === "count") {
      const count = Number(draft.repeat.count);
      if (!Number.isInteger(count) || count < 1 || count > REPEAT_COUNT_MAX) {
        problems.repeat = `Use a number of occurrences from 1 to ${REPEAT_COUNT_MAX}.`;
      }
    }
  }
  return problems;
}

export function hasProblems(problems: DraftProblems): boolean {
  return problems.start !== undefined || problems.end !== undefined || problems.repeat !== undefined;
}

function weekdayAt(date: string): Weekday {
  const day = parseDateKey(date);
  return day ? (WEEKDAYS[day.dayOfWeek - 1] ?? "MO") : "MO";
}

function inWeekOrder(days: readonly Weekday[]): Weekday[] {
  return WEEKDAYS.filter((day) => days.includes(day));
}

function defaultUntil(preset: RepeatPreset, startDate: string): string {
  const start = parseDateKey(startDate);
  if (!start) return "";
  const later =
    preset === "yearly"
      ? start.add({ years: 5 })
      : preset === "monthly"
        ? start.add({ years: 1 })
        : start.add({ months: 1 });
  return later.toString();
}

const DEFAULT_COUNT = "10";

export function repeatDraftOf(repeat: Repeat | null, anchor: string): RepeatDraft {
  const own = weekdayAt(anchor);
  const base: RepeatDraft = {
    preset: "none",
    days: [own],
    end: "never",
    until: defaultUntil("daily", anchor),
    count: DEFAULT_COUNT,
  };
  if (!repeat) return base;
  const draft: RepeatDraft = { ...base, preset: repeat.freq === "weekly" ? "weekly" : repeat.freq };
  if (repeat.freq === "weekly") {
    const days = inWeekOrder(repeat.byDay !== undefined && repeat.byDay.length > 0 ? repeat.byDay : [own]);
    draft.days = days;
    draft.preset = days.length === 1 && days[0] === own ? "weekly" : "custom";
  }
  draft.until = defaultUntil(draft.preset, anchor);
  if (repeat.end.type === "until") {
    draft.end = "until";
    draft.until = repeat.end.date;
  } else if (repeat.end.type === "count") {
    draft.end = "count";
    draft.count = String(repeat.end.count);
  }
  return draft;
}

export function repeatOf(draft: Pick<EventDraft, "repeat" | "startDate">): Repeat | null {
  const { repeat } = draft;
  const end: Repeat["end"] =
    repeat.end === "until"
      ? { type: "until", date: repeat.until }
      : repeat.end === "count"
        ? { type: "count", count: Number(repeat.count) }
        : { type: "never" };
  switch (repeat.preset) {
    case "none":
      return null;
    case "weekly":
      return { freq: "weekly", byDay: [weekdayAt(draft.startDate)], end };
    case "custom":
      return { freq: "weekly", byDay: inWeekOrder(repeat.days), end };
    default:
      return { freq: repeat.preset, end };
  }
}

export function currentRepeat(draft: EventDraft): Repeat | null {
  return !draft.repeatTouched && draft.origin ? draft.origin.repeat : repeatOf(draft);
}

export function repeatLabelDate(draft: EventDraft): string {
  return !draft.repeatTouched && draft.origin ? draft.origin.anchor : draft.startDate;
}

export interface RepeatOption {
  value: RepeatPreset;
  label: string;
}

export function repeatOptions(startDate: string, timeZone: string): RepeatOption[] {
  const known = parseDateKey(startDate) !== null;
  const label = (freq: RepeatFreq, plain: string): string =>
    known ? describeRepeat({ freq, end: { type: "never" } }, startDate, timeZone) : plain;
  return [
    { value: "none", label: "Does not repeat" },
    { value: "daily", label: label("daily", "Daily") },
    { value: "weekly", label: label("weekly", "Weekly") },
    { value: "weekdays", label: label("weekdays", "Every weekday (Monday to Friday)") },
    { value: "monthly", label: label("monthly", "Monthly") },
    { value: "yearly", label: label("yearly", "Annually") },
    { value: "custom", label: "Custom days…" },
  ];
}

export function repeatSummary(draft: EventDraft, timeZone: string): string | null {
  const repeat = currentRepeat(draft);
  if (!repeat) return null;
  const date = repeatLabelDate(draft);
  if (parseDateKey(date) === null) return null;
  return describeRepeat(repeat, date, timeZone);
}

export function choosePreset(repeat: RepeatDraft, preset: RepeatPreset, startDate: string): RepeatDraft {
  if (preset === repeat.preset) return repeat;
  const next: RepeatDraft = { ...repeat, preset };
  if (preset === "custom") {
    next.days = repeat.preset === "weekdays" ? ["MO", "TU", "WE", "TH", "FR"] : [weekdayAt(startDate)];
  }
  if (repeat.end === "until" && preset !== "none" && parseDateKey(repeat.until) === null)
    next.until = defaultUntil(preset, startDate);
  return next;
}

export function toggleDay(repeat: RepeatDraft, day: Weekday): RepeatDraft {
  const has = repeat.days.includes(day);
  if (has && repeat.days.length === 1) return repeat;
  return { ...repeat, days: inWeekOrder(has ? repeat.days.filter((each) => each !== day) : [...repeat.days, day]) };
}

export function chooseEnd(repeat: RepeatDraft, end: RepeatEndKind, startDate: string): RepeatDraft {
  const next: RepeatDraft = { ...repeat, end };
  if (end === "until") {
    const until = parseDateKey(repeat.until);
    const first = parseDateKey(startDate);
    if (!until || (first && Temporal.PlainDate.compare(until, first) < 0))
      next.until = defaultUntil(repeat.preset, startDate);
  }
  return next;
}

function normalized(repeat: Repeat | null, anchor: string): unknown {
  if (!repeat) return null;
  const days =
    repeat.freq === "weekly"
      ? inWeekOrder(repeat.byDay !== undefined && repeat.byDay.length > 0 ? repeat.byDay : [weekdayAt(anchor)])
      : null;
  const end =
    repeat.end.type === "until"
      ? ["until", repeat.end.date]
      : repeat.end.type === "count"
        ? ["count", repeat.end.count]
        : ["never"];
  return [repeat.freq, days, end];
}

export function sameRepeat(a: Repeat | null, b: Repeat | null, anchor: string): boolean {
  return JSON.stringify(normalized(a, anchor)) === JSON.stringify(normalized(b, anchor));
}

// Whether anything a person can set differs, by value. The calendars are the ones the form shows.
export function draftChanged(
  opened: EventDraft,
  draft: EventDraft,
  openedCalendar: number | null,
  calendar: number | null,
): boolean {
  const fields = ["title", "location", "notes", "startDate", "endDate", "allDay", "reminderMinutes"] as const;
  return (
    fields.some((field) => opened[field] !== draft[field]) ||
    (!draft.allDay && (opened.startTime !== draft.startTime || opened.endTime !== draft.endTime)) ||
    openedCalendar !== calendar ||
    !sameRepeat(currentRepeat(opened), currentRepeat(draft), repeatLabelDate(opened))
  );
}

export interface ReminderOption {
  value: string;
  label: string;
}

export function reminderValue(minutes: number | null): string {
  return minutes === null ? "none" : String(minutes);
}

export function reminderOfValue(value: string): number | null {
  return value === "none" ? null : Number(value);
}

function sentenceCase(text: string): string {
  return text.charAt(0).toLocaleUpperCase("en") + text.slice(1);
}

export function reminderOptions(allDay: boolean): ReminderOption[] {
  return [
    { value: "none", label: "None" },
    ...remindersFor(allDay).map((minutes) => ({
      value: reminderValue(minutes),
      label: sentenceCase(describeReminder(minutes, allDay)),
    })),
  ];
}

export interface WireTimes {
  start: string;
  end: string;
  allDay: boolean;
}

export function wireTimesOf(draft: EventDraft, timeZone: string): WireTimes | null {
  const start = startOf(draft);
  const end = endOf(draft);
  if (!start || !end) return null;
  if (draft.allDay) {
    return { start: start.toPlainDate().toString(), end: end.toPlainDate().add({ days: 1 }).toString(), allDay: true };
  }
  const instant = (moment: Temporal.PlainDateTime) =>
    wireInstant(moment.toZonedDateTime(timeZone, { disambiguation: "compatible" }).toInstant());
  return { start: instant(start), end: instant(end), allDay: false };
}

export function titleOf(draft: Pick<EventDraft, "title">): string {
  return displayTitle(draft.title).trim();
}

export function eventInputOf(draft: EventDraft, calendarId: number, timeZone: string): EventInputBody | null {
  if (hasProblems(problemsOf(draft))) return null;
  const times = wireTimesOf(draft, timeZone);
  if (!times) return null;
  return {
    calendarId,
    title: titleOf(draft),
    location: draft.location.trim(),
    notes: draft.notes.trim(),
    allDay: times.allDay,
    start: times.start,
    end: times.end,
    repeat: currentRepeat(draft),
    reminderMinutes: draft.reminderMinutes,
  };
}

export function changedFields(
  draft: EventDraft,
  occurrence: Occurrence,
  timeZone: string,
): EventPatchBody["changes"] | null {
  const input = eventInputOf(draft, draft.calendarId ?? occurrence.calendarId, timeZone);
  if (!input) return null;
  const changes: EventPatchBody["changes"] = {};
  if (input.calendarId !== occurrence.calendarId) changes.calendarId = input.calendarId;
  if (input.title !== occurrence.title) changes.title = input.title;
  if (input.location !== occurrence.location) changes.location = input.location;
  if (input.notes !== occurrence.notes) changes.notes = input.notes;
  if (input.allDay !== occurrence.allDay) changes.allDay = input.allDay;
  if (input.reminderMinutes !== occurrence.reminderMinutes) changes.reminderMinutes = input.reminderMinutes;
  const before = draftOfOccurrence(occurrence, timeZone);
  const moved =
    draft.allDay !== before.allDay ||
    draft.startDate !== before.startDate ||
    draft.endDate !== before.endDate ||
    (!draft.allDay && (draft.startTime !== before.startTime || draft.endTime !== before.endTime));
  if (moved) {
    changes.start = input.start;
    changes.end = input.end;
  }
  if (draft.repeatTouched) {
    const anchor = draft.origin?.anchor ?? draft.startDate;
    if (!sameRepeat(repeatOf(draft), occurrence.repeat, anchor)) changes.repeat = repeatOf(draft);
  }
  return changes;
}

export function changesRepeat(changes: EventPatchBody["changes"]): boolean {
  return "repeat" in changes;
}

export function scopeQuestion(changes: EventPatchBody["changes"]): AskScopeOptions {
  return { action: "edit", allowThis: !changesRepeat(changes) };
}

const LAST_CALENDAR_KEY = "almanac.lastCalendar";

export function readLastCalendar(): number | null {
  try {
    const stored = globalThis.localStorage?.getItem(LAST_CALENDAR_KEY);
    const id = stored ? Number(stored) : Number.NaN;
    return Number.isInteger(id) && id > 0 ? id : null;
  } catch {
    return null;
  }
}

export function rememberCalendar(id: number): void {
  try {
    globalThis.localStorage?.setItem(LAST_CALENDAR_KEY, String(id));
  } catch {
    // Private windows and blocked storage: the next event simply starts from the first calendar.
  }
}

export function pickCalendar(
  calendars: readonly Pick<Calendar, "id" | "visible">[],
  lastUsed: number | null,
): number | null {
  const last = calendars.find((calendar) => calendar.id === lastUsed);
  return (last ?? calendars.find((calendar) => calendar.visible) ?? calendars[0])?.id ?? null;
}

export type ErrorPlace = "when" | "repeat" | "general";

export function errorPlace(message: string): ErrorPlace {
  const field = /^(\w+)(?:\.\w+)*: /.exec(message)?.[1];
  if (field === "start" || field === "end" || field === "allDay") return "when";
  if (field === "repeat") return "repeat";
  return "general";
}
