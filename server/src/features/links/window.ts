import { LINK_MONTHS_AHEAD, LINK_MONTHS_BACK, dateInZone, parseInstant } from "@almanac/shared";
import { Temporal } from "temporal-polyfill";

export interface LinkWindow {
  from: string;
  to: string;
}

export interface Bounds {
  window: LinkWindow;
  fromMs: number;
  toMs: number;
}

export function windowOf(now: number, timeZone: string): LinkWindow {
  const today = Temporal.PlainDate.from(dateInZone(now, timeZone));
  return {
    from: today.subtract({ months: LINK_MONTHS_BACK }).toString(),
    to: today.add({ months: LINK_MONTHS_AHEAD }).toString(),
  };
}

export function windowEnd(from: string): string {
  return Temporal.PlainDate.from(from)
    .add({ months: LINK_MONTHS_BACK + LINK_MONTHS_AHEAD })
    .toString();
}

export function boundsOf(window: LinkWindow, timeZone: string): Bounds {
  const midnight = (date: string) => Temporal.PlainDate.from(date).toZonedDateTime(timeZone).epochMilliseconds;
  return { window, fromMs: midnight(window.from), toMs: midnight(window.to) };
}

export function inWindow(times: { allDay: boolean; start: string; end: string }, bounds: Bounds): boolean {
  if (times.allDay) return times.end > bounds.window.from && times.start < bounds.window.to;
  return parseInstant(times.end) > bounds.fromMs && parseInstant(times.start) < bounds.toMs;
}
