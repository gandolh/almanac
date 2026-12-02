export const PUBLIC_ADDRESS =
  "https://calendar.google.com/calendar/ical/en.romanian%23holiday%40group.v.calendar.google.com/public/basic.ics";

export const PRIVATE_ADDRESS =
  "https://calendar.google.com/calendar/ical/ana.example%40gmail.com/private-8f3c2a9d41b07e6f5c1d2e3f4a5b6c7d/basic.ics";

export const OTHER_PRIVATE_ADDRESS =
  "https://calendar.google.com/calendar/ical/c_0a1b2c3d4e5f%40group.calendar.google.com/private-1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d/basic.ics";

export interface GoogleFeedOptions {
  name?: string;
  stamp?: string;
}

const BUCHAREST_ZONE = [
  "BEGIN:VTIMEZONE",
  "TZID:Europe/Bucharest",
  "X-LIC-LOCATION:Europe/Bucharest",
  "BEGIN:DAYLIGHT",
  "TZOFFSETFROM:+0200",
  "TZOFFSETTO:+0300",
  "TZNAME:EEST",
  "DTSTART:19700329T030000",
  "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU",
  "END:DAYLIGHT",
  "BEGIN:STANDARD",
  "TZOFFSETFROM:+0300",
  "TZOFFSETTO:+0200",
  "TZNAME:EET",
  "DTSTART:19701025T040000",
  "RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU",
  "END:STANDARD",
  "END:VTIMEZONE",
];

export function googleFeed(options: GoogleFeedOptions, ...events: string[][]): string {
  const stamp = options.stamp ?? "20261202T101500Z";
  const lines = [
    "BEGIN:VCALENDAR",
    "PRODID:-//Google Inc//Google Calendar 70.9054//EN",
    "VERSION:2.0",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    ...(options.name === undefined ? [] : [`X-WR-CALNAME:${options.name}`]),
    "X-WR-TIMEZONE:Europe/Bucharest",
    ...BUCHAREST_ZONE,
  ];
  for (const event of events) {
    const at = event.findIndex((line) => line.startsWith("UID:"));
    const body = at < 0 ? event : [...event.slice(0, at), `DTSTAMP:${stamp}`, ...event.slice(at)];
    lines.push("BEGIN:VEVENT", ...body, "SEQUENCE:0", "TRANSP:OPAQUE", "END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return `${lines.join("\r\n")}\r\n`;
}

export const CHOIR = [
  "DTSTART;TZID=Europe/Bucharest:20261102T183000",
  "DTEND;TZID=Europe/Bucharest:20261102T200000",
  "RRULE:FREQ=WEEKLY;BYDAY=MO,WE;UNTIL=20261216T163000Z",
  "EXDATE;TZID=Europe/Bucharest:20261111T183000",
  "UID:choir-7d1e@google.com",
  "CREATED:20261020T090000Z",
  "LAST-MODIFIED:20261101T090000Z",
  "LOCATION:Sala Mică\\, str. Lungă 4",
  "STATUS:CONFIRMED",
  "SUMMARY:Choir rehearsal",
];

export const DENTIST = [
  "DTSTART:20261210T080000Z",
  "DTEND:20261210T090000Z",
  "UID:dentist-4a2b@google.com",
  "CREATED:20261020T090000Z",
  "DESCRIPTION:Bring the card",
  "STATUS:CONFIRMED",
  "SUMMARY:Dentist",
  "BEGIN:VALARM",
  "ACTION:DISPLAY",
  "DESCRIPTION:This is an event reminder",
  "TRIGGER:-P0DT0H30M0S",
  "END:VALARM",
];

export const NAME_DAY = [
  "DTSTART;VALUE=DATE:20261206",
  "DTEND;VALUE=DATE:20261207",
  "RRULE:FREQ=YEARLY",
  "UID:name-day-91c3@google.com",
  "STATUS:CONFIRMED",
  "SUMMARY:Nicolae's name day",
];
