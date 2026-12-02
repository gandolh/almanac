import { IMPORT_MAX_EVENTS, isSkip } from "@almanac/shared";
import { describe, expect, it } from "vitest";
import { ApiError } from "../../lib/api-error.js";
import { GOOGLE_EXPORT, OUTLOOK_EXPORT, calendarFile } from "../../testing/ics-fixtures.js";
import { ImportLimitError } from "./limits.js";
import { NO_TITLE, parseIcs } from "./parse.js";

const ZONE = "Europe/Bucharest";
function parse(text: string) {
  const { events, notes } = parseIcs(text, { timeZone: ZONE });
  return { events: events.map(({ index: _index, ...event }) => event), notes: notes.map((each) => each.note) };
}

function only(text: string) {
  const { events, notes } = parse(text);
  expect(events).toHaveLength(1);
  return { event: events[0], notes };
}

const timed = (start: string, end: string, ...more: string[]) => [
  "UID:one",
  "SUMMARY:Walk",
  `DTSTART${start}`,
  `DTEND${end}`,
  ...more,
];

describe("parseIcs on a Google Calendar export", () => {
  const { events, notes } = parse(GOOGLE_EXPORT);

  it("reads a weekly series in its zone, with its excluded date and its reminder", () => {
    expect(events[0]).toEqual({
      uid: "3q9fk2m7d1s8a0p4t6v2b5n8c1@google.com",
      recurrenceId: null,
      content: {
        title: "Choir practice",
        location: "Church hall",
        notes: "",
        allDay: false,
        start: "2026-11-02T16:30:00Z",
        end: "2026-11-02T18:00:00Z",
        reminderMinutes: 30,
      },
      repeat: { freq: "weekly", byDay: ["MO", "WE"], end: { type: "never" } },
      tzid: "Europe/Bucharest",
      exdates: ["2026-11-11T16:30:00Z"],
    });
  });

  it("reads a changed occurrence as an exception of its series, keyed by the start it replaces", () => {
    const exception = events.find((event) => event.recurrenceId !== null);
    expect(exception).toMatchObject({
      uid: "3q9fk2m7d1s8a0p4t6v2b5n8c1@google.com",
      recurrenceId: "2026-11-18T16:30:00Z",
      content: { start: "2026-11-18T17:00:00Z", end: "2026-11-18T18:30:00Z", notes: "Starts late this week." },
      repeat: null,
      tzid: "Europe/Bucharest",
    });
  });

  it("reads an all-day event with its end date exclusive, and unescapes text", () => {
    expect(events[1]?.content).toMatchObject({
      title: "Christmas Eve",
      allDay: true,
      start: "2026-12-24",
      end: "2026-12-25",
    });
    expect(events[1]?.repeat).toBeNull();
    expect(events[2]?.content).toEqual({
      title: "Dentist",
      location: "Str. Exemplu 1, Timișoara",
      notes: "Bring the forms.\nAsk about the next check, too.",
      allDay: false,
      start: "2026-12-03T13:00:00Z",
      end: "2026-12-03T14:00:00Z",
      reminderMinutes: 60,
    });
  });

  it("imports an every-two-weeks rule as its first occurrence and lists it", () => {
    expect(events[3]).toMatchObject({
      repeat: null,
      exdates: [],
      content: { title: "Book club", start: "2026-11-06T17:00:00Z", end: "2026-11-06T19:00:00Z" },
    });
    expect(notes).toEqual([
      {
        title: "Book club",
        start: "2026-11-06T17:00:00Z",
        reason: "repeat_dropped",
        detail:
          "It repeats every 2 weeks, which isn't one of Almanac's repeats, so only its first occurrence is imported.",
      },
    ]);
  });

  it("returns the series and one-offs before the exceptions", () => {
    expect(events.map((event) => [event.content.title, event.recurrenceId !== null])).toEqual([
      ["Choir practice", false],
      ["Christmas Eve", false],
      ["Dentist", false],
      ["Book club", false],
      ["Choir practice", true],
    ]);
  });
});

describe("parseIcs on an Outlook export", () => {
  const { events, notes } = parse(OUTLOOK_EXPORT);

  it("reads a Windows time zone in the display zone and says so", () => {
    expect(events[0]?.content).toEqual({
      title: "Budget review",
      location: "Room 4",
      notes: "Quarterly numbers, then next year's plan. The room has a projector, so bring the slides on a stick.",
      allDay: false,
      start: "2026-12-10T08:00:00Z",
      end: "2026-12-10T09:30:00Z",
      reminderMinutes: 15,
    });
    expect(notes[0]).toEqual({
      title: "Budget review",
      start: "2026-12-10T08:00:00Z",
      reason: "time_zone_assumed",
      detail: `"W. Europe Standard Time" isn't a time zone Almanac knows, so its times are read in ${ZONE}.`,
    });
  });

  it("takes INTERVAL=1 and WKST as the plain weekly preset, ending on the date of the last occurrence", () => {
    expect(events[1]).toMatchObject({
      content: { title: "Team breakfast", start: "2026-11-05T07:00:00Z", end: "2026-11-05T07:30:00Z" },
      repeat: { freq: "weekly", byDay: ["TH"], end: { type: "until", date: "2027-01-28" } },
      tzid: "Europe/Berlin",
    });
  });

  it("drops the third Friday of the month, skips the broken event and ignores the task", () => {
    expect(events.map((event) => event.content.title)).toEqual(["Budget review", "Team breakfast", "Release planning"]);
    expect(events[2]?.repeat).toBeNull();
    expect(notes.slice(1).map(({ title, reason }) => [title, reason])).toEqual([
      ["Release planning", "repeat_dropped"],
      ["Broken line follows", "malformed"],
    ]);
    expect(notes[1]?.detail).toContain("repeats on a numbered weekday, such as the third Friday");
    expect(notes[2]?.detail).toMatch(/^It can't be read: invalid line/);
  });
});

describe("parseIcs times", () => {
  it("reads a TZID event in its own zone", () => {
    const { event, notes } = only(
      calendarFile(timed(";TZID=America/New_York:20260704T120000", ";TZID=America/New_York:20260704T130000")),
    );
    expect(event?.content).toMatchObject({ start: "2026-07-04T16:00:00Z", end: "2026-07-04T17:00:00Z" });
    expect(notes).toEqual([]);
  });

  it("reads a floating time in the display zone, quietly", () => {
    const { event, notes } = only(calendarFile(timed(":20261201T090000", ":20261201T093000")));
    expect(event?.content).toMatchObject({ start: "2026-12-01T07:00:00Z", end: "2026-12-01T07:30:00Z" });
    expect(notes).toEqual([]);
  });

  it("takes a DURATION instead of DTEND, and a date with no end as one day", () => {
    const { events } = parse(
      calendarFile(
        ["UID:a", "SUMMARY:Call", "DTSTART:20261201T090000Z", "DURATION:PT1H30M"],
        ["UID:b", "SUMMARY:Holiday", "DTSTART;VALUE=DATE:20261201"],
        ["UID:c", "SUMMARY:Trip", "DTSTART;VALUE=DATE:20261201", "DURATION:P1W"],
        ["UID:d", "SUMMARY:Same day", "DTSTART;VALUE=DATE:20261201", "DTEND;VALUE=DATE:20261201"],
      ),
    );
    expect(events.map((event) => [event.content.start, event.content.end])).toEqual([
      ["2026-12-01T09:00:00Z", "2026-12-01T10:30:00Z"],
      ["2026-12-01", "2026-12-02"],
      ["2026-12-01", "2026-12-08"],
      ["2026-12-01", "2026-12-02"],
    ]);
  });

  it("skips an event with no start, a start it can't read, or an end not after the start", () => {
    const { events, notes } = parse(
      calendarFile(
        ["UID:a", "SUMMARY:No start", "DTEND:20261201T100000Z"],
        ["UID:b", "SUMMARY:Bad start", "DTSTART:20261301T250000Z", "DTEND:20261201T100000Z"],
        ["UID:c", "SUMMARY:Backwards", "DTSTART:20261201T100000Z", "DTEND:20261201T090000Z"],
        ["UID:d", "SUMMARY:No length", "DTSTART:20261201T100000Z"],
        ["UID:e", "SUMMARY:Mixed", "DTSTART:20261201T100000Z", "DTEND;VALUE=DATE:20261202"],
      ),
    );
    expect(events).toEqual([]);
    expect(notes.map(({ title, reason }) => [title, reason])).toEqual([
      ["No start", "no_start"],
      ["Bad start", "malformed"],
      ["Backwards", "malformed"],
      ["No length", "malformed"],
      ["Mixed", "malformed"],
    ]);
    expect(notes.every((note) => isSkip(note.reason))).toBe(true);
  });

  it("skips an event whose length runs past any date, and reads the next one", () => {
    const { events, notes } = parse(
      calendarFile(
        ["UID:a", "SUMMARY:Timed", "DTSTART:20261201T090000Z", "DURATION:P999999999D"],
        ["UID:b", "SUMMARY:All day", "DTSTART;VALUE=DATE:20261201", "DURATION:P99999999999999999999W"],
        ["UID:c", "SUMMARY:Fine", "DTSTART;VALUE=DATE:20261201"],
      ),
    );
    expect(events.map((event) => event.content.title)).toEqual(["Fine"]);
    expect(notes.map(({ title, reason }) => [title, reason])).toEqual([
      ["Timed", "malformed"],
      ["All day", "malformed"],
    ]);
    expect(notes[0]?.detail).toMatch(/^It can't be read: /);
  });

  it("skips an event longer than Almanac allows, naming the field", () => {
    const { events, notes } = parse(
      calendarFile(["UID:a", "SUMMARY:Forever", "DTSTART;VALUE=DATE:20000101", "DTEND;VALUE=DATE:20300101"]),
    );
    expect(events).toEqual([]);
    expect(notes[0]?.detail).toBe("It can't be imported: end must be at most 3660 days after the start.");
  });
});

describe("parseIcs text and reminders", () => {
  it("cuts notes to Almanac's limit and lists the cut", () => {
    const { event, notes } = only(
      calendarFile(timed(":20261201T090000Z", ":20261201T100000Z", `DESCRIPTION:${"a".repeat(20_500)}`)),
    );
    expect(event?.content.notes).toHaveLength(20_000);
    expect(notes).toEqual([
      { title: "Walk", start: "2026-12-01T09:00:00Z", reason: "clipped", detail: "Cut its notes to 20000 characters." },
    ]);
  });

  it("names an event with no SUMMARY", () => {
    const { event } = only(calendarFile(["UID:a", "DTSTART:20261201T090000Z", "DTEND:20261201T100000Z"]));
    expect(event?.content.title).toBe(NO_TITLE);
  });

  it("takes the first relative VALARM when its minutes are a choice for the kind, else none", () => {
    const alarm = (...lines: string[]) => ["BEGIN:VALARM", "ACTION:DISPLAY", ...lines, "END:VALARM"];
    const reminder = (allDay: boolean, ...alarms: string[][]) =>
      only(
        calendarFile([
          "UID:a",
          "SUMMARY:Thing",
          ...(allDay
            ? ["DTSTART;VALUE=DATE:20261201", "DTEND;VALUE=DATE:20261202"]
            : ["DTSTART:20261201T090000Z", "DTEND:20261201T100000Z"]),
          ...alarms.flat(),
        ]),
      ).event?.content.reminderMinutes;
    expect(reminder(false, alarm("TRIGGER;VALUE=DATE-TIME:20261201T080000Z"), alarm("TRIGGER:-PT10M"))).toBe(10);
    expect(reminder(false, alarm("TRIGGER:PT0S"))).toBe(0);
    expect(reminder(false, alarm("TRIGGER:-PT7M"), alarm("TRIGGER:-PT10M"))).toBeNull();
    expect(reminder(false, alarm("TRIGGER;RELATED=END:-PT10M"))).toBeNull();
    expect(reminder(true, alarm("TRIGGER:-PT15H"))).toBe(900);
    expect(reminder(true, alarm("TRIGGER:PT9H"))).toBe(-540);
    expect(reminder(true, alarm("TRIGGER:-PT10M"))).toBeNull();
  });
});

describe("parseIcs repeats", () => {
  const series = (rule: string, ...more: string[]) =>
    parse(
      calendarFile([
        "UID:s",
        "SUMMARY:Series",
        "DTSTART;TZID=Europe/Bucharest:20261202T183000",
        "DTEND;TZID=Europe/Bucharest:20261202T193000",
        rule,
        ...more,
      ]),
    );
  const repeatOf = (rule: string) => series(rule).events[0]?.repeat;
  const droppedFor = (rule: string) => {
    const { events, notes } = series(rule);
    expect(events[0]?.repeat).toBeNull();
    expect(notes[0]?.reason).toBe("repeat_dropped");
    return notes[0]?.detail;
  };

  it("maps each preset", () => {
    expect(repeatOf("RRULE:FREQ=DAILY")).toEqual({ freq: "daily", end: { type: "never" } });
    expect(repeatOf("RRULE:FREQ=DAILY;BYDAY=MO,TU,WE,TH,FR")).toEqual({ freq: "weekdays", end: { type: "never" } });
    expect(repeatOf("RRULE:FREQ=WEEKLY;BYDAY=FR,MO,TU,WE,TH")).toEqual({ freq: "weekdays", end: { type: "never" } });
    expect(repeatOf("RRULE:FREQ=WEEKLY")).toEqual({ freq: "weekly", byDay: ["WE"], end: { type: "never" } });
    expect(repeatOf("RRULE:FREQ=MONTHLY;BYMONTHDAY=2;COUNT=5")).toEqual({
      freq: "monthly",
      end: { type: "count", count: 5 },
    });
    expect(repeatOf("RRULE:FREQ=YEARLY;BYMONTH=12;BYMONTHDAY=2")).toEqual({ freq: "yearly", end: { type: "never" } });
  });

  it("ends on the day before when UNTIL falls before that day's occurrence", () => {
    expect(repeatOf("RRULE:FREQ=DAILY;UNTIL=20261230T120000Z")?.end).toEqual({ type: "until", date: "2026-12-29" });
    expect(repeatOf("RRULE:FREQ=DAILY;UNTIL=20261230T163000Z")?.end).toEqual({ type: "until", date: "2026-12-30" });
    expect(repeatOf("RRULE:FREQ=DAILY;UNTIL=20261230")?.end).toEqual({ type: "until", date: "2026-12-30" });
    expect(repeatOf("RRULE:FREQ=DAILY;UNTIL=99991231")?.end).toEqual({ type: "never" });
  });

  it("drops every rule that isn't a preset, saying why", () => {
    expect(droppedFor("RRULE:FREQ=MONTHLY;BYMONTHDAY=1,15")).toContain("other days of the month");
    expect(droppedFor("RRULE:FREQ=MONTHLY;BYMONTHDAY=5")).toContain("other days of the month");
    expect(droppedFor("RRULE:FREQ=WEEKLY;BYDAY=WE;BYSETPOS=1")).toContain("a rule part Almanac's repeats don't have");
    expect(droppedFor("RRULE:FREQ=DAILY;COUNT=1000")).toContain("repeats 1000 times, more than Almanac's 730");
    expect(droppedFor("RRULE:FREQ=HOURLY")).toContain("more often than once a day");
    expect(droppedFor("RRULE:FREQ=DAILY;UNTIL=20261101")).toBe(
      "It ends before it starts, so only its first occurrence is imported.",
    );
    expect(droppedFor("RRULE:FREQ=DAILY;COUNT=5;UNTIL=20261230")).toContain(
      "has both an end date and a number of times",
    );
  });

  it("drops a rule with extra dates or a second rule", () => {
    expect(series("RRULE:FREQ=DAILY", "RDATE:20261225T163000Z").notes[0]?.detail).toContain("extra dates");
    expect(series("RRULE:FREQ=DAILY", "RRULE:FREQ=WEEKLY").notes[0]?.detail).toContain("more than one repeat rule");
  });

  it("keeps the excluded dates of a series and adds a cancelled occurrence to them", () => {
    const { events, notes } = parse(
      calendarFile(
        [
          "UID:s",
          "SUMMARY:Gym",
          "DTSTART;TZID=Europe/Bucharest:20261202T183000",
          "DTEND;TZID=Europe/Bucharest:20261202T193000",
          "RRULE:FREQ=WEEKLY;BYDAY=WE",
          "EXDATE:20261209T163000Z,20261216T163000Z",
        ],
        [
          "UID:s",
          "SUMMARY:Gym",
          "RECURRENCE-ID;TZID=Europe/Bucharest:20261223T183000",
          "DTSTART;TZID=Europe/Bucharest:20261223T183000",
          "DTEND;TZID=Europe/Bucharest:20261223T193000",
          "STATUS:CANCELLED",
        ],
      ),
    );
    expect(events).toHaveLength(1);
    expect(events[0]?.exdates).toEqual(["2026-12-09T16:30:00Z", "2026-12-16T16:30:00Z", "2026-12-23T16:30:00Z"]);
    expect(notes).toEqual([]);
  });

  it("skips a changed occurrence whose series isn't imported as a series", () => {
    const changed = [
      "UID:s",
      "SUMMARY:Moved",
      "RECURRENCE-ID:20261209T163000Z",
      "DTSTART:20261209T170000Z",
      "DTEND:20261209T180000Z",
    ];
    const alone = parse(calendarFile(changed));
    expect(alone.events).toEqual([]);
    expect(alone.notes).toEqual([
      {
        title: "Moved",
        start: "2026-12-09T17:00:00Z",
        reason: "no_series",
        detail: "The event it changes isn't in the file.",
      },
    ]);
    const dropped = parse(
      calendarFile(
        [
          "UID:s",
          "SUMMARY:Series",
          "DTSTART:20261202T163000Z",
          "DTEND:20261202T173000Z",
          "RRULE:FREQ=WEEKLY;INTERVAL=2",
        ],
        changed,
      ),
    );
    expect(dropped.events).toHaveLength(1);
    expect(dropped.notes.map((note) => note.reason)).toEqual(["repeat_dropped", "no_series"]);
  });

  it("keeps the first of two events with one UID, and of two changes to one occurrence", () => {
    const one = ["SUMMARY:Twice", "DTSTART:20261202T163000Z", "DTEND:20261202T173000Z"];
    const { events, notes } = parse(
      calendarFile(
        ["UID:t", ...one, "RRULE:FREQ=DAILY"],
        ["UID:t", ...one],
        ["UID:t", "SUMMARY:A", "RECURRENCE-ID:20261203T163000Z", "DTSTART:20261203T170000Z", "DTEND:20261203T180000Z"],
        ["UID:t", "SUMMARY:B", "RECURRENCE-ID:20261203T163000Z", "DTSTART:20261203T190000Z", "DTEND:20261203T200000Z"],
      ),
    );
    expect(events.map((event) => event.content.title)).toEqual(["Twice", "A"]);
    expect(notes.map(({ title, reason }) => [title, reason])).toEqual([
      ["Twice", "malformed"],
      ["B", "malformed"],
    ]);
  });
});

describe("parseIcs files", () => {
  it("refuses a file that isn't a calendar", () => {
    expect(() => parse("hello")).toThrow(ApiError);
    expect(() => parse("hello")).toThrow("This isn't an iCalendar file: it has no BEGIN:VCALENDAR.");
  });

  it("refuses more than the event limit, naming it", () => {
    const many = Array.from({ length: IMPORT_MAX_EVENTS + 1 }, (_, n) => [`UID:${n}`, "DTSTART;VALUE=DATE:20261201"]);
    const refused = () => parse(calendarFile(...many));
    expect(refused).toThrow(ImportLimitError);
    expect(refused).toThrow(
      `The file holds ${IMPORT_MAX_EVENTS + 1} events, and Almanac imports at most 2000 from one file.`,
    );
    expect(parse(calendarFile(...many.slice(1))).events).toHaveLength(IMPORT_MAX_EVENTS);
  });

  it("reads LF line ends, a byte order mark and folded lines", () => {
    const text = `\uFEFF${calendarFile(["UID:a", "SUMMARY:Long ti", " tle", "DTSTART;VALUE=DATE:20261201"]).replaceAll("\r\n", "\n")}`;
    expect(only(text).event?.content.title).toBe("Long title");
  });

  it("treats an event that never ends as malformed and reads the next one", () => {
    const text = [
      "BEGIN:VCALENDAR",
      "BEGIN:VEVENT",
      "UID:a",
      "SUMMARY:Open",
      "BEGIN:VEVENT",
      "UID:b",
      "SUMMARY:Closed",
      "DTSTART;VALUE=DATE:20261201",
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");
    const { events, notes } = parse(text);
    expect(events.map((event) => event.content.title)).toEqual(["Closed"]);
    expect(notes).toEqual([
      { title: "Open", start: null, reason: "malformed", detail: "It can't be read: it has no END:VEVENT." },
    ]);
  });
});
