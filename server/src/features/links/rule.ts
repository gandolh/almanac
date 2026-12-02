import { formatInstant } from "@almanac/shared";
import { RRuleTemporal } from "rrule-temporal";
import { Temporal } from "temporal-polyfill";
import type { SeriesClock, Stamp } from "../import/index.js";

const FLOATING_UNTIL = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})$/;

function untilInUtc(value: string, clock: SeriesClock): string {
  const found = FLOATING_UNTIL.exec(value);
  if (!found) return value;
  const [, year, month, day, hour, minute, second] = found;
  if (clock.allDay) return `${year}${month}${day}`;
  const wall = Temporal.PlainDateTime.from(`${year}-${month}-${day}T${hour}:${minute}:${second}`);
  const utc = wall.toZonedDateTime(clock.zone, { disambiguation: "compatible" }).withTimeZone("UTC");
  const pad = (n: number, size = 2) => String(n).padStart(size, "0");
  return `${pad(utc.year, 4)}${pad(utc.month)}${pad(utc.day)}T${pad(utc.hour)}${pad(utc.minute)}${pad(utc.second)}Z`;
}

function ruleString(rule: string, clock: SeriesClock): string {
  const parts = rule.split(";").map((part) => {
    const [name = "", value = ""] = part.split("=");
    return name.trim().toUpperCase() === "UNTIL" ? `UNTIL=${untilInUtc(value.trim(), clock)}` : part;
  });
  return `RRULE:${parts.join(";")}`;
}

function zonedOf(stamp: Stamp): Temporal.ZonedDateTime {
  return stamp.allDay
    ? Temporal.PlainDate.from(stamp.date).toZonedDateTime("UTC")
    : Temporal.Instant.fromEpochMilliseconds(stamp.ms).toZonedDateTimeISO(stamp.zone);
}

export function ruleKeys(rule: string, stamp: Stamp, clock: SeriesClock, after: Date, before: Date): string[] {
  const expander = new RRuleTemporal({
    temporal: Temporal,
    rruleString: ruleString(rule, clock),
    dtstart: zonedOf(stamp),
    includeDtstart: true,
  });
  return expander
    .between(after, before, true)
    .map((at) => (stamp.allDay ? at.toPlainDate().toString() : formatInstant(at.epochMilliseconds)));
}
