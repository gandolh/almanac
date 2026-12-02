import type { Calendar, EditScope, Occurrence } from "@almanac/shared";
import type { EventInput } from "@fullcalendar/react";
import { calendarColor, calendarInk } from "../data/calendars";
import type { EventPatchBody } from "../data/occurrences";
import { Temporal, wireInstant, type CalendarView } from "../dates";

export const VIEW_TYPES: Readonly<Record<CalendarView, string>> = {
  day: "timeGridDay",
  week: "timeGridWeek",
  month: "dayGridMonth",
};

const HOUR_MS = 3_600_000;

export function occurrenceOf(event: { extendedProps: Record<string, unknown> }): Occurrence | null {
  const occurrence = event.extendedProps.occurrence;
  return typeof occurrence === "object" && occurrence !== null ? (occurrence as Occurrence) : null;
}

export function displayTitle(title: string): string {
  return title.trim() === "" ? "(No title)" : title;
}

export function toEventInputs(occurrences: readonly Occurrence[], calendars: readonly Calendar[]): EventInput[] {
  const byId = new Map(calendars.map((calendar) => [calendar.id, calendar]));
  const events: EventInput[] = [];
  for (const occurrence of occurrences) {
    const calendar = byId.get(occurrence.calendarId);
    if (!calendar?.visible) continue;
    const color = calendarColor(calendar);
    events.push({
      id: occurrence.id,
      title: displayTitle(occurrence.title),
      start: occurrence.start,
      end: occurrence.end,
      allDay: occurrence.allDay,
      color,
      contrastColor: calendarInk(calendar.color),
      ...(calendar.linked ? { editable: false } : {}),
      extendedProps: { occurrence },
    });
  }
  return events;
}

function instantOf(date: Date): Temporal.Instant {
  return Temporal.Instant.fromEpochMilliseconds(date.getTime());
}

export function plainDateOf(date: Date, timeZone: string): Temporal.PlainDate {
  return instantOf(date).toZonedDateTimeISO(timeZone).toPlainDate();
}

export interface WireSpan {
  start: string;
  end: string;
  allDay: boolean;
}

export function wireSpan(start: Date, end: Date | null, allDay: boolean, timeZone: string): WireSpan {
  if (allDay) {
    const first = plainDateOf(start, timeZone);
    const after = end ? plainDateOf(end, timeZone) : first.add({ days: 1 });
    const last = Temporal.PlainDate.compare(after, first) > 0 ? after : first.add({ days: 1 });
    return { start: first.toString(), end: last.toString(), allDay };
  }
  const from = instantOf(start);
  const to = end && end.getTime() > start.getTime() ? instantOf(end) : from.add({ milliseconds: HOUR_MS });
  return { start: wireInstant(from), end: wireInstant(to), allDay };
}

export function clickEnd(start: Date, end: Date, allDay: boolean, snapMs: number): Date | null {
  if (allDay || end.getTime() - start.getTime() !== snapMs) return null;
  return new Date(start.getTime() + HOUR_MS);
}

export function moveChanges(occurrence: Pick<Occurrence, "allDay">, span: WireSpan): EventPatchBody["changes"] {
  return span.allDay === occurrence.allDay
    ? { start: span.start, end: span.end }
    : { start: span.start, end: span.end, allDay: span.allDay };
}

export function occurrencePatch(
  occurrence: Pick<Occurrence, "seriesId" | "originalStart" | "start">,
  changes: EventPatchBody["changes"],
  scope: EditScope | null,
): EventPatchBody {
  if (occurrence.seriesId === null || scope === null) return { changes };
  return { scope, occurrence: occurrence.originalStart ?? occurrence.start, changes };
}
