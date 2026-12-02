import { createHash } from "node:crypto";
import {
  EVENT_LOCATION_MAX,
  EVENT_NOTES_MAX,
  EVENT_TITLE_MAX,
  IMPORT_MAX_EVENTS,
  addDays,
  eventInputSchema,
  formatInstant,
  remindersFor,
  type ImportNote,
  type ImportReason,
  type Repeat,
} from "@almanac/shared";
import { ApiError } from "../../lib/api-error.js";
import {
  paramOf,
  parseBlock,
  properties,
  property,
  rawSummary,
  splitEvents,
  subcomponents,
  textOf,
  valuesOf,
  type EventBlock,
  type JComponent,
  type JProperty,
} from "./blocks.js";
import { tooManyEvents } from "./limits.js";
import { presetOf } from "./repeat.js";
import {
  addSpan,
  occurrenceKeyOf,
  readSpan,
  readStamp,
  spanSeconds,
  wallOf,
  type SeriesClock,
  type Stamp,
} from "./values.js";

export const NO_TITLE = "(No title)";

export interface ImportedContent {
  title: string;
  location: string;
  notes: string;
  allDay: boolean;
  start: string;
  end: string;
  reminderMinutes: number | null;
}

export interface ImportedEvent {
  uid: string;
  recurrenceId: string | null;
  content: ImportedContent;
  repeat: Repeat | null;
  tzid: string;
  exdates: string[];
}

export interface ParsedFile {
  events: ImportedEvent[];
  notes: ImportNote[];
}

export interface ParseOptions {
  timeZone: string;
}

interface Noted {
  index: number;
  note: ImportNote;
}

interface Read {
  index: number;
  uid: string;
  recurrence: JProperty | undefined;
  cancelled: boolean;
  stamp: Stamp;
  content: ImportedContent;
  changes: Noted[];
  rules: JProperty[];
  extraDates: boolean;
  exdates: JProperty[];
}

const ANY_CALENDAR_ID = 1;

function noted(index: number, title: string, start: string | null, reason: ImportReason, detail: string): Noted {
  return { index, note: { title, start, reason, detail } };
}

function messageOf(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error);
  return text.length > 120 ? `${text.slice(0, 119)}…` : text;
}

function clip(value: string, max: number): { text: string; cut: boolean } {
  const trimmed = value.trim();
  if (trimmed.length <= max) return { text: trimmed, cut: false };
  let cut = trimmed.slice(0, max);
  if (/[\uD800-\uDBFF]$/.test(cut)) cut = cut.slice(0, -1);
  return { text: cut.trimEnd(), cut: true };
}

function keyOf(stamp: Stamp): string {
  return stamp.allDay ? stamp.date : formatInstant(stamp.ms);
}

type End = { end: string; unknown: string | null } | { problem: string };

function endOf(component: JComponent, start: Stamp, displayZone: string): End {
  const endProp = property(component, "dtend");
  const spanProp = property(component, "duration");
  if (endProp) {
    const end = readStamp(endProp, displayZone);
    if (end === undefined) return { problem: "Its end can't be read." };
    if (end.allDay !== start.allDay)
      return { problem: "Its start and its end are of different kinds, a date and a time." };
    if (end.allDay && start.allDay) {
      if (end.date < start.date) return { problem: "It ends before it starts." };
      return { end: end.date === start.date ? addDays(start.date, 1) : end.date, unknown: null };
    }
    if (!end.allDay && !start.allDay) {
      if (end.ms < start.ms) return { problem: "It ends before it starts." };
      if (end.ms === start.ms) return { problem: "It ends when it starts, and an event needs a length." };
      return { end: formatInstant(end.ms), unknown: end.unknown };
    }
  }
  if (spanProp) {
    const span = readSpan(valuesOf(spanProp)[0]);
    if (span === undefined || span.negative) return { problem: "Its length can't be read." };
    if (start.allDay) return { end: addDays(start.date, Math.max(1, span.weeks * 7 + span.days)), unknown: null };
    const ms = addSpan(start.ms, start.zone, span);
    if (ms <= start.ms) return { problem: "It ends when it starts, and an event needs a length." };
    return { end: formatInstant(ms), unknown: null };
  }
  if (start.allDay) return { end: addDays(start.date, 1), unknown: null };
  return { problem: "It has no end." };
}

function reminderOf(component: JComponent, allDay: boolean): number | null {
  for (const alarm of subcomponents(component, "valarm")) {
    const trigger = property(alarm, "trigger");
    if (trigger === undefined || trigger[2] !== "duration") continue;
    if ((paramOf(trigger, "related") ?? "START").toUpperCase() !== "START") return null;
    const span = readSpan(valuesOf(trigger)[0]);
    if (span === undefined) return null;
    const before = 0 - spanSeconds(span);
    if (before % 60 !== 0) return null;
    return remindersFor(allDay).includes(before / 60) ? before / 60 : null;
  }
  return null;
}

function uidOf(component: JComponent, block: EventBlock): string {
  const uid = textOf(component, "uid").trim();
  if (uid !== "") return uid;
  return `sha256:${createHash("sha256").update(block.lines.join("\n")).digest("hex")}`;
}

function clippedNote(index: number, title: string, start: string, cuts: [string, number][]): Noted {
  const parts = cuts.map(([field, max]) => `its ${field} to ${max} characters`);
  return noted(index, title, start, "clipped", `Cut ${parts.join(" and ")}.`);
}

function zoneNote(index: number, title: string, start: string, unknown: string, zone: string): Noted {
  return noted(
    index,
    title,
    start,
    "time_zone_assumed",
    `"${unknown}" isn't a time zone Almanac knows, so its times are read in ${zone}.`,
  );
}

function readBlock(block: EventBlock, displayZone: string): Read | Noted {
  let component: JComponent;
  try {
    component = parseBlock(block);
  } catch (error) {
    return noted(
      block.index,
      rawSummary(block).trim() || NO_TITLE,
      null,
      "malformed",
      `It can't be read: ${messageOf(error)}.`,
    );
  }

  const cuts: [string, number][] = [];
  const field = (name: string, label: string, max: number) => {
    const { text, cut } = clip(textOf(component, name), max);
    if (cut) cuts.push([label, max]);
    return text;
  };
  const title = field("summary", "title", EVENT_TITLE_MAX) || NO_TITLE;
  const location = field("location", "location", EVENT_LOCATION_MAX);
  const notes = field("description", "notes", EVENT_NOTES_MAX);

  const startProp = property(component, "dtstart");
  if (startProp === undefined) return noted(block.index, title, null, "no_start", "It has no start.");
  const stamp = readStamp(startProp, displayZone);
  if (stamp === undefined) return noted(block.index, title, null, "malformed", "Its start can't be read.");
  const start = keyOf(stamp);
  const end = endOf(component, stamp, displayZone);
  if ("problem" in end) return noted(block.index, title, start, "malformed", end.problem);

  const changes: Noted[] = [];
  if (cuts.length > 0) changes.push(clippedNote(block.index, title, start, cuts));
  const unknown = (!stamp.allDay && stamp.unknown) || end.unknown;
  if (unknown) changes.push(zoneNote(block.index, title, start, unknown, displayZone));

  return {
    index: block.index,
    uid: uidOf(component, block),
    recurrence: property(component, "recurrence-id"),
    cancelled: textOf(component, "status").trim().toUpperCase() === "CANCELLED",
    stamp,
    content: {
      title,
      location,
      notes,
      allDay: stamp.allDay,
      start,
      end: end.end,
      reminderMinutes: reminderOf(component, stamp.allDay),
    },
    changes,
    rules: properties(component, "rrule"),
    extraDates: properties(component, "rdate").length > 0,
    exdates: properties(component, "exdate"),
  };
}

function clockOf(stamp: Stamp, displayZone: string): SeriesClock {
  if (stamp.allDay) return { allDay: true, zone: displayZone, time: wallOf(0, "UTC").toPlainTime() };
  return { allDay: false, zone: stamp.zone, time: wallOf(stamp.ms, stamp.zone).toPlainTime() };
}

function startDateOf(stamp: Stamp, clock: SeriesClock): string {
  return stamp.allDay ? stamp.date : wallOf(stamp.ms, clock.zone).toPlainDate().toString();
}

function repeatOf(item: Read, clock: SeriesClock): { repeat: Repeat } | { dropped: string } {
  if (item.extraDates) return { dropped: "has extra dates besides its rule" };
  if (item.rules.length > 1) return { dropped: "has more than one repeat rule" };
  const rule = item.rules[0] && valuesOf(item.rules[0])[0];
  if (typeof rule !== "object" || rule === null) return { dropped: "has a repeat rule that can't be read" };
  return presetOf(rule as Record<string, unknown>, startDateOf(item.stamp, clock), clock);
}

function checked(item: Read, repeat: Repeat | null): { content: ImportedContent } | { problem: string } {
  const parsed = eventInputSchema.safeParse({ calendarId: ANY_CALENDAR_ID, ...item.content, repeat });
  if (parsed.success) {
    const { title, location, notes, allDay, start, end, reminderMinutes } = parsed.data;
    return { content: { title, location, notes, allDay, start, end, reminderMinutes } };
  }
  const issue = parsed.error.issues[0];
  const path = issue?.path.map(String).join(".") ?? "";
  return { problem: `It can't be imported: ${path ? `${path} ` : ""}${issue?.message ?? "is not valid"}.` };
}

export function parseIcs(text: string, { timeZone }: ParseOptions): ParsedFile {
  const { calendar, blocks } = splitEvents(text);
  if (!calendar) throw new ApiError("validation", "This isn't an iCalendar file: it has no BEGIN:VCALENDAR.");
  if (blocks.length > IMPORT_MAX_EVENTS) throw tooManyEvents(blocks.length);

  const notes: Noted[] = [];
  const masters = new Map<string, Read>();
  const changes: Read[] = [];
  for (const block of blocks) {
    const item = readBlock(block, timeZone);
    if ("note" in item) notes.push(item);
    else if (item.recurrence !== undefined) changes.push(item);
    else if (masters.has(item.uid)) {
      notes.push(
        noted(
          item.index,
          item.content.title,
          item.content.start,
          "malformed",
          "The file holds it twice; the first one is imported.",
        ),
      );
    } else masters.set(item.uid, item);
  }

  const events: ImportedEvent[] = [];
  const series = new Map<string, { event: ImportedEvent; clock: SeriesClock; keys: Set<string> }>();
  for (const item of masters.values()) {
    if (item.cancelled) continue;
    const clock = clockOf(item.stamp, timeZone);
    let repeat: Repeat | null = null;
    const dropped: Noted[] = [];
    if (item.rules.length > 0 || item.extraDates) {
      const preset = repeatOf(item, clock);
      if ("repeat" in preset) repeat = preset.repeat;
      else {
        dropped.push(
          noted(
            item.index,
            item.content.title,
            item.content.start,
            "repeat_dropped",
            `It ${preset.dropped}, which isn't one of Almanac's repeats, so only its first occurrence is imported.`,
          ),
        );
      }
    }
    const result = checked(item, repeat);
    if ("problem" in result) {
      notes.push(noted(item.index, item.content.title, item.content.start, "malformed", result.problem));
      continue;
    }
    notes.push(...dropped, ...item.changes);
    const exdates = new Set<string>();
    if (repeat !== null) {
      for (const prop of item.exdates) {
        for (const value of valuesOf(prop)) {
          const key = occurrenceKeyOf(value, paramOf(prop, "tzid"), clock, timeZone);
          if (key !== undefined) exdates.add(key);
        }
      }
    }
    const event: ImportedEvent = {
      uid: item.uid,
      recurrenceId: null,
      content: result.content,
      repeat,
      tzid: repeat !== null && !clock.allDay ? clock.zone : timeZone,
      exdates: [],
    };
    events.push(event);
    if (repeat !== null) series.set(item.uid, { event, clock, keys: exdates });
  }

  const seen = new Set<string>();
  for (const item of changes) {
    const master = masters.get(item.uid);
    if (master?.cancelled) continue;
    const parent = series.get(item.uid);
    if (parent === undefined) {
      if (item.cancelled) continue;
      const why = master
        ? "Its repeating event is imported without its repeat, so this changed occurrence has no series to join."
        : "Its repeating event isn't in the file.";
      notes.push(noted(item.index, item.content.title, item.content.start, "no_series", why));
      continue;
    }
    const recurrence = item.recurrence;
    const key =
      recurrence && occurrenceKeyOf(valuesOf(recurrence)[0], paramOf(recurrence, "tzid"), parent.clock, timeZone);
    if (!key) {
      notes.push(
        noted(item.index, item.content.title, item.content.start, "malformed", "Its RECURRENCE-ID can't be read."),
      );
      continue;
    }
    if (item.cancelled) {
      parent.keys.add(key);
      continue;
    }
    if (seen.has(`${item.uid}\n${key}`)) {
      notes.push(
        noted(
          item.index,
          item.content.title,
          item.content.start,
          "malformed",
          "The file changes this occurrence twice; the first change is imported.",
        ),
      );
      continue;
    }
    const result = checked(item, null);
    if ("problem" in result) {
      notes.push(noted(item.index, item.content.title, item.content.start, "malformed", result.problem));
      continue;
    }
    seen.add(`${item.uid}\n${key}`);
    notes.push(...item.changes);
    events.push({
      uid: item.uid,
      recurrenceId: key,
      content: result.content,
      repeat: null,
      tzid: parent.event.tzid,
      exdates: [],
    });
  }
  for (const { event, keys } of series.values()) event.exdates = [...keys].sort();

  notes.sort((a, b) => a.index - b.index);
  return { events, notes: notes.map((each) => each.note) };
}
