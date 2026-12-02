import { formatInstant, isIanaZone } from "@almanac/shared";
import { Temporal } from "temporal-polyfill";
import { paramOf, valuesOf, type JProperty } from "./blocks.js";

export interface Zone {
  zone: string;
  unknown: string | null;
}

export type Stamp =
  | { allDay: true; date: string }
  | { allDay: false; ms: number; zone: string; unknown: string | null; floating: boolean };

export interface Span {
  weeks: number;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  negative: boolean;
}

const UTC_NAMES = new Set(["UTC", "GMT", "Z", "ETC/UTC", "ETC/GMT"]);
const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DATE_TIME = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(Z?)$/;
const DATE_AS_TIME = /^(\d{4})-(\d{2})-(\d{2})T::$/;
const DURATION = /^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/;

export function zoneOf(tzid: string | undefined, displayZone: string): Zone {
  if (tzid === undefined) return { zone: displayZone, unknown: null };
  const name = tzid.trim();
  if (isIanaZone(name)) return { zone: name, unknown: null };
  if (UTC_NAMES.has(name.toUpperCase())) return { zone: "UTC", unknown: null };
  return { zone: displayZone, unknown: name };
}

function plainDate(value: string): Temporal.PlainDate | undefined {
  const found = DATE.exec(value) ?? DATE_AS_TIME.exec(value);
  if (!found) return undefined;
  const [, year, month, day] = found.map(Number);
  try {
    return Temporal.PlainDate.from({ year: year ?? 0, month: month ?? 0, day: day ?? 0 }, { overflow: "reject" });
  } catch {
    return undefined;
  }
}

function plainDateTime(value: string): { wall: Temporal.PlainDateTime; utc: boolean } | undefined {
  const found = DATE_TIME.exec(value);
  if (!found) return undefined;
  const [year, month, day, hour, minute, second] = found.slice(1, 7).map(Number);
  try {
    const wall = Temporal.PlainDateTime.from(
      { year: year ?? 0, month: month ?? 0, day: day ?? 0, hour, minute, second },
      { overflow: "reject" },
    );
    return { wall, utc: found[7] === "Z" };
  } catch {
    return undefined;
  }
}

function onWall(wall: Temporal.PlainDateTime, zone: string): number {
  return wall.toZonedDateTime(zone, { disambiguation: "compatible" }).epochMilliseconds;
}

export function readValue(value: unknown, tzid: string | undefined, displayZone: string): Stamp | undefined {
  if (typeof value !== "string") return undefined;
  const date = plainDate(value);
  if (date) return { allDay: true, date: date.toString() };
  const found = plainDateTime(value);
  if (!found) return undefined;
  if (found.utc) {
    return { allDay: false, ms: onWall(found.wall, "UTC"), zone: "UTC", unknown: null, floating: false };
  }
  const { zone, unknown } = zoneOf(tzid, displayZone);
  return { allDay: false, ms: onWall(found.wall, zone), zone, unknown, floating: tzid === undefined };
}

export function readStamp(prop: JProperty, displayZone: string): Stamp | undefined {
  return readValue(valuesOf(prop)[0], paramOf(prop, "tzid"), displayZone);
}

export function readSpan(value: unknown): Span | undefined {
  if (typeof value !== "string") return undefined;
  const found = DURATION.exec(value.trim());
  if (!found || value.trim().endsWith("T") || !found.slice(2).some((part) => part !== undefined)) return undefined;
  const [weeks, days, hours, minutes, seconds] = found.slice(2).map((part) => Number(part ?? 0));
  return {
    weeks: weeks ?? 0,
    days: days ?? 0,
    hours: hours ?? 0,
    minutes: minutes ?? 0,
    seconds: seconds ?? 0,
    negative: found[1] === "-",
  };
}

export function spanSeconds(span: Span): number {
  const total = (((span.weeks * 7 + span.days) * 24 + span.hours) * 60 + span.minutes) * 60 + span.seconds;
  return span.negative ? -total : total;
}

export function addSpan(ms: number, zone: string, span: Span): number {
  return Temporal.Instant.fromEpochMilliseconds(ms)
    .toZonedDateTimeISO(zone)
    .add({ weeks: span.weeks, days: span.days, hours: span.hours, minutes: span.minutes, seconds: span.seconds })
    .epochMilliseconds;
}

export function wallOf(ms: number, zone: string): Temporal.PlainDateTime {
  return Temporal.Instant.fromEpochMilliseconds(ms).toZonedDateTimeISO(zone).toPlainDateTime();
}

export interface SeriesClock {
  allDay: boolean;
  zone: string;
  time: Temporal.PlainTime;
}

export function occurrenceKeyOf(
  value: unknown,
  tzid: string | undefined,
  series: SeriesClock,
  displayZone: string,
): string | undefined {
  const stamp = readValue(value, tzid, displayZone);
  if (stamp === undefined) return undefined;
  if (series.allDay) {
    return stamp.allDay ? stamp.date : wallOf(stamp.ms, stamp.zone).toPlainDate().toString();
  }
  if (stamp.allDay) {
    return formatInstant(onWall(Temporal.PlainDate.from(stamp.date).toPlainDateTime(series.time), series.zone));
  }
  if (stamp.floating) return formatInstant(onWall(wallOf(stamp.ms, stamp.zone), series.zone));
  return formatInstant(stamp.ms);
}
