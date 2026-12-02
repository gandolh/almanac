import { DAY_MS, addDays, formatInstant, parseInstant } from "@almanac/shared";
import { Temporal } from "temporal-polyfill";
import { wallOf, type Stamp } from "../import/index.js";
import type { Bounds } from "./window.js";

const TRANSITION_REACH_MS = 400 * DAY_MS;

export class Transitions {
  private readonly zones = new Map<string, number[]>();
  private readonly fromMs: number;
  private readonly toMs: number;

  constructor(bounds: Bounds) {
    this.fromMs = bounds.fromMs - TRANSITION_REACH_MS;
    this.toMs = bounds.toMs + TRANSITION_REACH_MS;
  }

  private of(zone: string): number[] {
    let found = this.zones.get(zone);
    if (found === undefined) {
      found = [];
      let at = Temporal.Instant.fromEpochMilliseconds(this.fromMs).toZonedDateTimeISO(zone);
      for (let next = at.getTimeZoneTransition("next"); next !== null; next = at.getTimeZoneTransition("next")) {
        if (next.epochMilliseconds > this.toMs) break;
        found.push(next.epochMilliseconds);
        at = next;
      }
      this.zones.set(zone, found);
    }
    return found;
  }

  calm(zone: string, fromMs: number, toMs: number): boolean {
    if (fromMs < this.fromMs || toMs > this.toMs) return false;
    return !this.of(zone).some((at) => at > fromMs && at <= toMs);
  }
}

export interface Length {
  zone: string;
  days: number;
  exactMs: number;
  wallMs: number;
  wall: Temporal.Duration;
}

export function dayCount(start: string, end: string): number {
  return Temporal.PlainDate.from(start).until(Temporal.PlainDate.from(end)).days;
}

export function lengthOf(stamp: Stamp, end: string): Length {
  if (stamp.allDay) {
    return { zone: "UTC", days: dayCount(stamp.date, end), exactMs: 0, wallMs: 0, wall: new Temporal.Duration() };
  }
  const endMs = parseInstant(end);
  const first = wallOf(stamp.ms, stamp.zone);
  const last = wallOf(endMs, stamp.zone);
  const asUtc = (at: Temporal.PlainDateTime) => at.toZonedDateTime("UTC").epochMilliseconds;
  return {
    zone: stamp.zone,
    days: 0,
    exactMs: endMs - stamp.ms,
    wallMs: asUtc(last) - asUtc(first),
    wall: first.until(last, { largestUnit: "days" }),
  };
}

export function occurrenceEnd(allDay: boolean, length: Length, transitions: Transitions, key: string): string {
  if (allDay) return addDays(key, length.days);
  const keyMs = parseInstant(key);
  if (length.wallMs > 0 && transitions.calm(length.zone, keyMs - DAY_MS, keyMs + length.wallMs + DAY_MS)) {
    return formatInstant(keyMs + length.wallMs);
  }
  const at = wallOf(keyMs, length.zone)
    .add(length.wall)
    .toZonedDateTime(length.zone, { disambiguation: "compatible" }).epochMilliseconds;
  return formatInstant(at > keyMs ? at : keyMs + length.exactMs);
}
