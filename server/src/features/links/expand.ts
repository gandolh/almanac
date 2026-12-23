import {
  DAY_MS,
  EVENT_LOCATION_MAX,
  EVENT_NOTES_MAX,
  EVENT_TITLE_MAX,
  LINK_MAX_EVENTS,
  addDays,
  eventInputSchema,
  formatInstant,
  parseInstant,
} from "@almanac/shared";
import { Temporal } from "temporal-polyfill";
import {
  NO_TITLE,
  clip,
  endOf,
  keyOf,
  occurrenceKeyOf,
  paramOf,
  parseBlock,
  properties,
  property,
  readStamp,
  splitEvents,
  textOf,
  uidOf,
  valuesOf,
  wallOf,
  type EventBlock,
  type JProperty,
  type SeriesClock,
  type Stamp,
} from "../import/index.js";
import { calendarNameOf } from "./calendar-name.js";
import { Transitions, dayCount, lengthOf, occurrenceEnd } from "./ends.js";
import { ruleKeys } from "./rule.js";
import { boundsOf, inWindow, type Bounds, type LinkWindow } from "./window.js";

export interface LinkedRow {
  uid: string;
  recurrenceId: string | null;
  title: string;
  location: string;
  notes: string;
  allDay: boolean;
  start: string;
  end: string;
  tzid: string;
}

type LinkedContent = Omit<LinkedRow, "uid" | "recurrenceId" | "tzid">;

export interface ExpandedCalendar {
  name: string | null;
  rows: LinkedRow[];
  skipped: number;
  tooMany: boolean;
}

// A linked event with no length shows as this long, the step of the form's time list.
const NO_LENGTH_MS = 15 * 60 * 1000;

interface Read {
  uid: string;
  recurrence: JProperty | undefined;
  cancelled: boolean;
  stamp: Stamp;
  end: string;
  title: string;
  location: string;
  notes: string;
  rules: string[];
  rdates: JProperty[];
  exdates: JProperty[];
}

const RAW_RULE = /^RRULE(?:;[^:]*)?:(.*)$/i;

function rawRules(block: EventBlock): string[] {
  const rules: string[] = [];
  for (const line of block.lines) {
    const found = RAW_RULE.exec(line);
    if (found) rules.push((found[1] ?? "").trim());
  }
  return rules;
}

function readEnd(component: ReturnType<typeof parseBlock>, stamp: Stamp, timeZone: string): string | undefined {
  const end = endOf(component, stamp, timeZone);
  if (!("problem" in end)) return end.end;
  // Only a timed event can have no length: an all-day one with no end takes its day.
  return end.noLength && !stamp.allDay ? formatInstant(stamp.ms + NO_LENGTH_MS) : undefined;
}

function readBlock(block: EventBlock, timeZone: string): Read | undefined {
  const component = parseBlock(block);
  const startProp = property(component, "dtstart");
  if (startProp === undefined) return undefined;
  const stamp = readStamp(startProp, timeZone);
  if (stamp === undefined) return undefined;
  const end = readEnd(component, stamp, timeZone);
  if (end === undefined) return undefined;
  const field = (name: string, max: number) => clip(textOf(component, name), max).text;
  return {
    uid: uidOf(component, block),
    recurrence: property(component, "recurrence-id"),
    cancelled: textOf(component, "status").trim().toUpperCase() === "CANCELLED",
    stamp,
    end,
    title: field("summary", EVENT_TITLE_MAX) || NO_TITLE,
    location: field("location", EVENT_LOCATION_MAX),
    notes: field("description", EVENT_NOTES_MAX),
    rules: rawRules(block),
    rdates: properties(component, "rdate"),
    exdates: properties(component, "exdate"),
  };
}

function clockOf(stamp: Stamp, timeZone: string): SeriesClock {
  if (stamp.allDay) return { allDay: true, zone: timeZone, time: Temporal.PlainTime.from("00:00") };
  return { allDay: false, zone: stamp.zone, time: wallOf(stamp.ms, stamp.zone).toPlainTime() };
}

function zoneOfRow(stamp: Stamp, timeZone: string): string {
  return stamp.allDay ? timeZone : stamp.zone;
}

function seriesKeys(master: Read, clock: SeriesClock, timeZone: string, bounds: Bounds): Set<string> {
  const keys = new Set<string>();
  const after = master.stamp.allDay
    ? new Date(
        Temporal.PlainDate.from(addDays(bounds.window.from, -dayCount(master.stamp.date, master.end))).toZonedDateTime(
          "UTC",
        ).epochMilliseconds,
      )
    : new Date(bounds.fromMs - (parseInstant(master.end) - master.stamp.ms) - DAY_MS);
  const before = master.stamp.allDay
    ? new Date(Temporal.PlainDate.from(bounds.window.to).toZonedDateTime("UTC").epochMilliseconds)
    : new Date(bounds.toMs);
  if (master.rules.length === 0) keys.add(keyOf(master.stamp));
  for (const rule of master.rules) {
    for (const key of ruleKeys(rule, master.stamp, clock, after, before)) keys.add(key);
  }
  for (const prop of master.rdates) {
    for (const value of valuesOf(prop)) {
      const key = occurrenceKeyOf(Array.isArray(value) ? value[0] : value, paramOf(prop, "tzid"), clock, timeZone);
      if (key !== undefined) keys.add(key);
    }
  }
  return keys;
}

function excludedKeys(master: Read, clock: SeriesClock, timeZone: string): Set<string> {
  const keys = new Set<string>();
  for (const prop of master.exdates) {
    for (const value of valuesOf(prop)) {
      const key = occurrenceKeyOf(value, paramOf(prop, "tzid"), clock, timeZone);
      if (key !== undefined) keys.add(key);
    }
  }
  return keys;
}

function contentOf(read: Read): LinkedContent {
  return {
    title: read.title,
    location: read.location,
    notes: read.notes,
    allDay: read.stamp.allDay,
    start: keyOf(read.stamp),
    end: read.end,
  };
}

function checked(content: LinkedContent): LinkedContent | undefined {
  const parsed = eventInputSchema.safeParse({ calendarId: 1, ...content, repeat: null, reminderMinutes: null });
  if (!parsed.success) return undefined;
  const { title, location, notes, allDay, start, end } = parsed.data;
  return { title, location, notes, allDay, start, end };
}

class Collector {
  readonly rows: LinkedRow[] = [];
  readonly keys = new Set<string>();
  skipped = 0;

  private readonly bounds: Bounds;
  private readonly max: number;

  constructor(bounds: Bounds, max: number) {
    this.bounds = bounds;
    this.max = max;
  }

  get tooMany(): boolean {
    return this.rows.length > this.max;
  }

  add(uid: string, recurrenceId: string | null, content: LinkedContent, tzid: string): void {
    if (!inWindow(content, this.bounds)) return;
    const key = `${uid}\n${recurrenceId ?? ""}`;
    if (this.keys.has(key)) {
      this.skipped++;
      return;
    }
    const valid = checked(content);
    if (valid === undefined) {
      this.skipped++;
      return;
    }
    this.keys.add(key);
    this.rows.push({ uid, recurrenceId, ...valid, tzid });
  }
}

interface Occurrence {
  key: string;
  content: LinkedContent;
  tzid: string;
}

function expandSeries(
  master: Read,
  changes: readonly Read[],
  timeZone: string,
  bounds: Bounds,
  transitions: Transitions,
  out: Collector,
) {
  const clock = clockOf(master.stamp, timeZone);
  const length = lengthOf(master.stamp, master.end);
  const keys = seriesKeys(master, clock, timeZone, bounds);
  const excluded = excludedKeys(master, clock, timeZone);
  const moved = new Map<string, Read>();
  let unread = 0;
  for (const change of changes) {
    const recurrence = change.recurrence;
    const key = recurrence && occurrenceKeyOf(valuesOf(recurrence)[0], paramOf(recurrence, "tzid"), clock, timeZone);
    if (key === undefined) unread++;
    else if (change.cancelled) excluded.add(key);
    else if (moved.has(key)) unread++;
    else moved.set(key, change);
  }
  const tzid = zoneOfRow(master.stamp, timeZone);
  const found: Occurrence[] = [];
  for (const key of [...keys].sort()) {
    if (excluded.has(key) || moved.has(key)) continue;
    found.push({
      key,
      content: { ...contentOf(master), start: key, end: occurrenceEnd(master.stamp.allDay, length, transitions, key) },
      tzid,
    });
  }
  for (const [key, change] of moved) {
    if (!excluded.has(key)) found.push({ key, content: contentOf(change), tzid: zoneOfRow(change.stamp, timeZone) });
  }
  out.skipped += unread;
  for (const { key, content, tzid: zone } of found) {
    out.add(master.uid, key, content, zone);
    if (out.tooMany) return;
  }
}

function orphanKey(change: Read, timeZone: string): string | undefined {
  if (change.recurrence === undefined) return undefined;
  const stamp = readStamp(change.recurrence, timeZone);
  return stamp === undefined ? undefined : keyOf(stamp);
}

export function expandCalendar(
  text: string,
  window: LinkWindow,
  timeZone: string,
  max: number = LINK_MAX_EVENTS,
): ExpandedCalendar {
  const bounds = boundsOf(window, timeZone);
  const out = new Collector(bounds, max);
  const transitions = new Transitions(bounds);
  const masters = new Map<string, Read>();
  const changes = new Map<string, Read[]>();

  for (const block of splitEvents(text).blocks) {
    let read: Read | undefined;
    try {
      read = readBlock(block, timeZone);
    } catch {
      read = undefined;
    }
    if (read === undefined) out.skipped++;
    else if (read.recurrence !== undefined) changes.set(read.uid, [...(changes.get(read.uid) ?? []), read]);
    else if (masters.has(read.uid)) out.skipped++;
    else masters.set(read.uid, read);
  }

  const result = (): ExpandedCalendar => ({
    name: calendarNameOf(text),
    rows: out.tooMany ? [] : out.rows,
    skipped: out.skipped,
    tooMany: out.tooMany,
  });

  for (const master of masters.values()) {
    if (master.cancelled) continue;
    if (master.rules.length === 0 && master.rdates.length === 0) {
      out.add(master.uid, null, contentOf(master), zoneOfRow(master.stamp, timeZone));
    } else {
      try {
        expandSeries(master, changes.get(master.uid) ?? [], timeZone, bounds, transitions, out);
      } catch {
        out.skipped++;
      }
    }
    if (out.tooMany) return result();
  }

  for (const [uid, orphans] of changes) {
    if (masters.has(uid)) continue;
    for (const change of orphans) {
      if (change.cancelled) continue;
      const key = orphanKey(change, timeZone);
      if (key === undefined) out.skipped++;
      else out.add(uid, key, contentOf(change), zoneOfRow(change.stamp, timeZone));
      if (out.tooMany) return result();
    }
  }
  return result();
}
