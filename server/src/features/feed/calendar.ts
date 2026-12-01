import { isIanaZone } from "@almanac/shared";
import { Temporal } from "temporal-polyfill";
import type { EventRecord } from "../events/index.js";
import { escapeText, joinLines } from "./ics.js";
import { formatLocal, vtimezoneLines } from "./vtimezone.js";

const PRODUCT_ID = "-//Almanac//Calendar feed//EN";

/** How often a calendar app should look again, for the apps that read the hint (RFC 7986). */
const REFRESH_INTERVAL = "PT1H";

export interface FeedCalendarOptions {
  events: readonly EventRecord[];
  timeZone: string;
  now: Date;
}

function utcValue(iso: string): string {
  return `${new Date(iso).toISOString().slice(0, 19).replaceAll("-", "").replaceAll(":", "")}Z`;
}

function dateValue(date: string): string {
  return date.replaceAll("-", "");
}

function localValue(instant: string, tzid: string): string {
  return formatLocal(Temporal.Instant.from(instant).toZonedDateTimeISO(tzid).toPlainDateTime());
}

export function uidOf(event: Pick<EventRecord, "id" | "createdAt">): string {
  return `event-${event.id}-${utcValue(event.createdAt)}@almanac`;
}

function zoneOf(event: EventRecord): string {
  return isIanaZone(event.tzid) ? event.tzid : "UTC";
}

function timeLines(event: EventRecord): string[] {
  if (event.allDay) return [`DTSTART;VALUE=DATE:${dateValue(event.start)}`, `DTEND;VALUE=DATE:${dateValue(event.end)}`];
  if (event.rrule !== null) {
    const zone = zoneOf(event);
    return [
      `DTSTART;TZID=${zone}:${localValue(event.start, zone)}`,
      `DTEND;TZID=${zone}:${localValue(event.end, zone)}`,
    ];
  }
  return [`DTSTART:${utcValue(event.start)}`, `DTEND:${utcValue(event.end)}`];
}

function keyValue(series: EventRecord, key: string): { params: string; value: string } {
  if (series.allDay) return { params: ";VALUE=DATE", value: dateValue(key) };
  const zone = zoneOf(series);
  return { params: `;TZID=${zone}`, value: localValue(key, zone) };
}

function contentLines(event: EventRecord): string[] {
  const lines = [
    `DTSTAMP:${utcValue(event.updatedAt)}`,
    `CREATED:${utcValue(event.createdAt)}`,
    `LAST-MODIFIED:${utcValue(event.updatedAt)}`,
    `SUMMARY:${escapeText(event.title)}`,
  ];
  if (event.location !== "") lines.push(`LOCATION:${escapeText(event.location)}`);
  if (event.notes !== "") lines.push(`DESCRIPTION:${escapeText(event.notes)}`);
  return lines;
}

function eventLines(event: EventRecord): string[] {
  const lines = ["BEGIN:VEVENT", `UID:${uidOf(event)}`, ...timeLines(event)];
  if (event.rrule !== null) {
    lines.push(`RRULE:${event.rrule.replace(/^RRULE:/, "")}`);
    for (const key of event.exdates) {
      const { params, value } = keyValue(event, key);
      lines.push(`EXDATE${params}:${value}`);
    }
  }
  lines.push(...contentLines(event), "END:VEVENT");
  return lines;
}

function exceptionLines(exception: EventRecord, series: EventRecord, originalStart: string): string[] {
  const { params, value } = keyValue(series, originalStart);
  return [
    "BEGIN:VEVENT",
    `UID:${uidOf(series)}`,
    `RECURRENCE-ID${params}:${value}`,
    ...timeLines(exception),
    ...contentLines(exception),
    "END:VEVENT",
  ];
}

export function feedCalendar({ events, timeZone, now }: FeedCalendarOptions): string {
  const byId = new Map(events.map((event) => [event.id, event]));
  const exceptions = new Map<number, EventRecord[]>();
  const rows: EventRecord[] = [];
  for (const event of [...events].sort((a, b) => a.id - b.id)) {
    const series = event.seriesId === null ? undefined : byId.get(event.seriesId);
    if (series !== undefined && series.rrule !== null && event.originalStart !== null) {
      exceptions.set(series.id, [...(exceptions.get(series.id) ?? []), event]);
    } else {
      rows.push(event);
    }
  }

  const zones = new Set([isIanaZone(timeZone) ? timeZone : "UTC"]);
  for (const event of rows) if (event.rrule !== null && !event.allDay) zones.add(zoneOf(event));
  const year = now.getUTCFullYear();

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    `PRODID:${PRODUCT_ID}`,
    "CALSCALE:GREGORIAN",
    "X-WR-CALNAME:Almanac",
    `X-WR-TIMEZONE:${[...zones][0] ?? "UTC"}`,
    `REFRESH-INTERVAL;VALUE=DURATION:${REFRESH_INTERVAL}`,
    `X-PUBLISHED-TTL:${REFRESH_INTERVAL}`,
  ];
  for (const zone of [...zones].sort()) lines.push(...vtimezoneLines(zone, year));
  for (const event of rows) {
    lines.push(...eventLines(event));
    const own = (exceptions.get(event.id) ?? []).sort((a, b) =>
      (a.originalStart ?? "") < (b.originalStart ?? "") ? -1 : 1,
    );
    for (const exception of own) lines.push(...exceptionLines(exception, event, exception.originalStart ?? ""));
  }
  lines.push("END:VCALENDAR");
  return joinLines(lines);
}
