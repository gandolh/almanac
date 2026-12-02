import {
  CALENDAR_NAME_MAX,
  IMPORT_MAX_BYTES,
  isDateKey,
  type ImportNote,
  type ImportReason,
  type ImportResult,
} from "@almanac/shared";
import { Temporal, formatDate, formatTime, zonedOf } from "../dates";

export const IMPORT_ACCEPT = ".ics,.ical,text/calendar";
export const NOTES_SHOWN = 20;
export const NEW_CALENDAR = "new";
export const FALLBACK_NAME = "Imported";

export const IMPORT_MESSAGES = {
  what: "Add the events of an .ics file to a calendar. In Google Calendar, Settings, Import and export, Export gives one file per calendar.",
  file: `An .ics file of at most ${IMPORT_MAX_BYTES / 1024 / 1024} MB. You see what it holds before anything is saved.`,
  tooLarge: `The file is larger than ${IMPORT_MAX_BYTES / 1024 / 1024} MB, the most Almanac imports at once.`,
  unreadable: "Couldn't read the file. Choose it again.",
  nothing: "Nothing new to import.",
  again: "Events already imported into this calendar are skipped, so importing the same file twice adds nothing.",
} as const;

export const REASON_LABELS: Readonly<Record<ImportReason, string>> = {
  repeat_dropped: "Repeat dropped",
  time_zone_assumed: "Time zone assumed",
  clipped: "Text cut to fit",
  no_start: "No start",
  malformed: "Can't be read",
  no_series: "Change without its event",
};

const CALENDAR_NAME = /^X-WR-CALNAME(?:;[^:\r\n]*)?:(.*)$/im;

function unescapeText(value: string): string {
  return value.replace(/\\([\\;,nN])/g, (_, char: string) => (char === "n" || char === "N" ? " " : char));
}

export function calendarNameFor(fileName: string, text: string): string {
  const header = text.slice(0, 64 * 1024).replace(/(?:\r\n|\n|\r)[ \t]/g, "");
  const named = CALENDAR_NAME.exec(header)?.[1];
  const raw =
    named !== undefined && named.trim() !== "" ? unescapeText(named) : fileName.replace(/\.(?:ics|ical)$/i, "");
  const name = raw.replace(/\s+/g, " ").trim().slice(0, CALENDAR_NAME_MAX).trim();
  return name === "" ? FALLBACK_NAME : name;
}

export function eventCount(result: Pick<ImportResult, "events">): number {
  const { oneOffs, series, exceptions } = result.events;
  return oneOffs + series + exceptions;
}

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

export function eventsText(count: number): string {
  return plural(count, "event", "events");
}

export function kindsText({ oneOffs, series, exceptions }: ImportResult["events"]): string {
  const parts = [
    oneOffs > 0 ? `${oneOffs} single` : "",
    series > 0 ? `${series} with a repeat` : "",
    exceptions > 0 ? plural(exceptions, "changed occurrence", "changed occurrences") : "",
  ];
  return parts.filter(Boolean).join(", ");
}

export function reasonCounts(notes: readonly ImportNote[]): [ImportReason, number][] {
  const counts = new Map<ImportReason, number>();
  for (const note of notes) counts.set(note.reason, (counts.get(note.reason) ?? 0) + 1);
  return (Object.keys(REASON_LABELS) as ImportReason[]).flatMap((reason) => {
    const count = counts.get(reason);
    return count === undefined ? [] : [[reason, count] as [ImportReason, number]];
  });
}

export function noteWhen(start: string | null, timeZone: string): string {
  if (start === null) return "";
  if (isDateKey(start)) return formatDate(Temporal.PlainDate.from(start));
  const at = zonedOf(start, timeZone);
  return `${formatDate(at)}, ${formatTime(at)}`;
}

export function importedText(result: ImportResult): string {
  const skipped = result.skipped > 0 ? `, ${result.skipped} skipped` : "";
  return `Imported ${eventsText(eventCount(result))} into ${result.calendar.name}${skipped}.`;
}
