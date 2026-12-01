import { addDays, occurrenceDate, parseInstant, dateInZone, type Occurrence, type PushPayload } from "@almanac/shared";

function clock(ms: number, timeZone: string): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(
    ms,
  );
}

function dayWord(date: string, from: string): string {
  if (date === from) return "today";
  if (date === addDays(from, 1)) return "tomorrow";
  const [, month, day] = date.split("-").map(Number);
  const name = new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" }).format(
    Date.UTC(2000, (month ?? 1) - 1, 1),
  );
  return `on ${day} ${name}`;
}

export function dayPath(webBase: string, date: string): string {
  const [year, month, day] = date.split("-").map(Number);
  return `${webBase}day/${year}/${month}/${day}`;
}

export function reminderPayload(occurrence: Occurrence, dueAt: number, timeZone: string, webBase: string): PushPayload {
  const date = occurrenceDate(occurrence, timeZone);
  const day = dayWord(date, dateInZone(dueAt, timeZone));
  let when: string;
  if (occurrence.allDay) when = day;
  else {
    const time = clock(parseInstant(occurrence.start), timeZone);
    when = day === "today" ? time : `${day} at ${time}`;
  }
  return {
    title: `${occurrence.title}, ${when}`,
    body: occurrence.location.trim(),
    url: dayPath(webBase, date),
    tag: `reminder:${occurrence.eventId}:${occurrence.start}`,
  };
}
