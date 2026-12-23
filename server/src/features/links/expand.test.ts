import { Temporal } from "temporal-polyfill";
import { describe, expect, it } from "vitest";
import { CHOIR, NAME_DAY, googleFeed } from "../../testing/link-fixtures.js";
import { calendarNameOf } from "./calendar-name.js";
import { expandCalendar, type LinkedRow } from "./expand.js";
import { windowEnd, windowOf } from "./window.js";

const ZONE = "Europe/Bucharest";
const NOW = Date.parse("2026-12-02T10:00:00Z");
const WINDOW = windowOf(NOW, ZONE);

function expand(...events: string[][]) {
  return expandCalendar(googleFeed({ name: "Choir and home" }, ...events), WINDOW, ZONE);
}

const keysOf = (rows: readonly LinkedRow[]) => rows.map((row) => row.recurrenceId);
const startsOf = (rows: readonly LinkedRow[]) => rows.map((row) => row.start);

describe("the window", () => {
  it("runs from 12 months before today to 24 months after, in the display time zone", () => {
    expect(WINDOW).toEqual({ from: "2025-12-02", to: "2028-12-02" });
    expect(windowOf(Date.parse("2026-12-01T22:30:00Z"), ZONE).from).toBe("2025-12-02");
    expect(windowOf(Date.parse("2026-12-01T22:30:00Z"), "UTC").from).toBe("2025-12-01");
    expect(windowEnd("2025-12-02")).toBe("2028-12-02");
  });
});

describe("expandCalendar", () => {
  it("expands a weekly series on its days, without its excluded date", () => {
    const { rows, skipped } = expand(CHOIR);
    expect(skipped).toBe(0);
    expect(keysOf(rows)).toEqual(
      [
        "2026-11-02",
        "2026-11-04",
        "2026-11-09",
        "2026-11-16",
        "2026-11-18",
        "2026-11-23",
        "2026-11-25",
        "2026-11-30",
        "2026-12-02",
        "2026-12-07",
        "2026-12-09",
        "2026-12-14",
        "2026-12-16",
      ].map((date) => `${date}T16:30:00Z`),
    );
    expect(rows[0]).toEqual({
      uid: "choir-7d1e@google.com",
      recurrenceId: "2026-11-02T16:30:00Z",
      title: "Choir rehearsal",
      location: "Sala Mică, str. Lungă 4",
      notes: "",
      allDay: false,
      start: "2026-11-02T16:30:00Z",
      end: "2026-11-02T18:00:00Z",
      tzid: ZONE,
    });
  });

  it("puts a moved occurrence at its own time, drops a cancelled one, and one moved out of the window", () => {
    const moved = [
      "RECURRENCE-ID;TZID=Europe/Bucharest:20261118T183000",
      "DTSTART;TZID=Europe/Bucharest:20261119T190000",
      "DTEND;TZID=Europe/Bucharest:20261119T203000",
      "UID:choir-7d1e@google.com",
      "SUMMARY:Choir rehearsal (Thursday)",
    ];
    const cancelled = [
      "RECURRENCE-ID;TZID=Europe/Bucharest:20261123T183000",
      "DTSTART;TZID=Europe/Bucharest:20261123T183000",
      "DTEND;TZID=Europe/Bucharest:20261123T200000",
      "UID:choir-7d1e@google.com",
      "STATUS:CANCELLED",
      "SUMMARY:Choir rehearsal",
    ];
    const away = [
      "RECURRENCE-ID;TZID=Europe/Bucharest:20261125T183000",
      "DTSTART;TZID=Europe/Bucharest:20290107T183000",
      "DTEND;TZID=Europe/Bucharest:20290107T200000",
      "UID:choir-7d1e@google.com",
      "SUMMARY:Choir rehearsal",
    ];
    const { rows } = expand(CHOIR, moved, cancelled, away);
    const keys = keysOf(rows);
    expect(keys).not.toContain("2026-11-23T16:30:00Z");
    expect(keys).not.toContain("2026-11-25T16:30:00Z");
    expect(rows).toHaveLength(11);
    expect(rows.find((row) => row.recurrenceId === "2026-11-18T16:30:00Z")).toMatchObject({
      title: "Choir rehearsal (Thursday)",
      start: "2026-11-19T17:00:00Z",
      end: "2026-11-19T18:30:00Z",
    });
  });

  it("takes a change that moves an occurrence into the window", () => {
    const series = [
      "DTSTART;TZID=Europe/Bucharest:20251103T100000",
      "DTEND;TZID=Europe/Bucharest:20251103T110000",
      "RRULE:FREQ=WEEKLY;COUNT=2",
      "UID:old-series@google.com",
      "SUMMARY:Old series",
    ];
    const change = [
      "RECURRENCE-ID;TZID=Europe/Bucharest:20251110T100000",
      "DTSTART;TZID=Europe/Bucharest:20251210T100000",
      "DTEND;TZID=Europe/Bucharest:20251210T110000",
      "UID:old-series@google.com",
      "SUMMARY:Old series, moved",
    ];
    const { rows } = expand(series, change);
    expect(rows).toEqual([
      expect.objectContaining({ recurrenceId: "2025-11-10T08:00:00Z", start: "2025-12-10T08:00:00Z" }),
    ]);
  });

  it("gives every occurrence of a rule outside the presets: every two weeks, and the third Friday", () => {
    const fortnightly = [
      "DTSTART:20261201T090000Z",
      "DTEND:20261201T093000Z",
      "RRULE:FREQ=WEEKLY;WKST=SU;INTERVAL=2;BYDAY=TU;COUNT=4",
      "UID:fortnightly@google.com",
      "SUMMARY:Review",
    ];
    const thirdFriday = [
      "DTSTART;TZID=Europe/Bucharest:20261120T180000",
      "DTEND;TZID=Europe/Bucharest:20261120T200000",
      "RRULE:FREQ=MONTHLY;BYDAY=3FR;COUNT=5",
      "UID:third-friday@google.com",
      "SUMMARY:Book club",
    ];
    const { rows } = expand(fortnightly, thirdFriday);
    expect(startsOf(rows.filter((row) => row.uid === "fortnightly@google.com"))).toEqual([
      "2026-12-01T09:00:00Z",
      "2026-12-15T09:00:00Z",
      "2026-12-29T09:00:00Z",
      "2027-01-12T09:00:00Z",
    ]);
    expect(startsOf(rows.filter((row) => row.uid === "third-friday@google.com"))).toEqual([
      "2026-11-20T16:00:00Z",
      "2026-12-18T16:00:00Z",
      "2027-01-15T16:00:00Z",
      "2027-02-19T16:00:00Z",
      "2027-03-19T16:00:00Z",
    ]);
  });

  it("keeps an all-day series as dates with the end exclusive, inside the window", () => {
    const { rows } = expand(
      NAME_DAY.map((line) => line.replace("20261206", "20201206").replace("20261207", "20201207")),
    );
    expect(
      rows.map(({ recurrenceId, start, end, allDay, tzid }) => ({ recurrenceId, start, end, allDay, tzid })),
    ).toEqual(
      ["2025", "2026", "2027"].map((year) => ({
        recurrenceId: `${year}-12-06`,
        start: `${year}-12-06`,
        end: `${year}-12-07`,
        allDay: true,
        tzid: ZONE,
      })),
    );
  });

  it("cuts an endless daily series at the window, and leaves out a series over before it", () => {
    const endless = [
      "DTSTART:20200101T070000Z",
      "DTEND:20200101T080000Z",
      "RRULE:FREQ=DAILY",
      "UID:walk@google.com",
      "SUMMARY:Morning walk",
    ];
    const over = [
      "DTSTART:20190101T070000Z",
      "DTEND:20190101T080000Z",
      "RRULE:FREQ=WEEKLY;UNTIL=20200101T000000Z",
      "UID:over@google.com",
      "SUMMARY:Old class",
    ];
    const { rows } = expand(endless, over);
    expect(rows.every((row) => row.uid === "walk@google.com")).toBe(true);
    expect(rows).toHaveLength(Temporal.PlainDate.from("2025-12-02").until("2028-12-02").days);
    expect(rows[0]?.start).toBe("2025-12-02T07:00:00Z");
    expect(rows.at(-1)?.start).toBe("2028-12-01T07:00:00Z");
  });

  it("keeps a series' wall-clock time across the spring clock change in its own zone", () => {
    const { rows } = expand([
      "DTSTART;TZID=Europe/Bucharest:20270326T090000",
      "DTEND;TZID=Europe/Bucharest:20270326T100000",
      "RRULE:FREQ=DAILY;COUNT=4",
      "UID:yoga@google.com",
      "SUMMARY:Yoga",
    ]);
    expect(rows.map(({ start, end }) => [start, end])).toEqual([
      ["2027-03-26T07:00:00Z", "2027-03-26T08:00:00Z"],
      ["2027-03-27T07:00:00Z", "2027-03-27T08:00:00Z"],
      ["2027-03-28T06:00:00Z", "2027-03-28T07:00:00Z"],
      ["2027-03-29T06:00:00Z", "2027-03-29T07:00:00Z"],
    ]);
  });

  it("reads a floating end of a repeat in the series' zone", () => {
    const { rows } = expand([
      "DTSTART;TZID=Europe/Bucharest:20261202T090000",
      "DTEND;TZID=Europe/Bucharest:20261202T093000",
      "RRULE:FREQ=DAILY;UNTIL=20261205T090000",
      "UID:standup@google.com",
      "SUMMARY:Standup",
    ]);
    expect(startsOf(rows)).toEqual([
      "2026-12-02T07:00:00Z",
      "2026-12-03T07:00:00Z",
      "2026-12-04T07:00:00Z",
      "2026-12-05T07:00:00Z",
    ]);
  });

  it("reads a Windows zone name in the display time zone", () => {
    const { rows, skipped } = expand([
      "DTSTART;TZID=W. Europe Standard Time:20261215T100000",
      "DTEND;TZID=W. Europe Standard Time:20261215T110000",
      "UID:outlook-invite@google.com",
      "SUMMARY:Call with the office",
    ]);
    expect(skipped).toBe(0);
    expect(rows).toEqual([
      expect.objectContaining({
        recurrenceId: null,
        start: "2026-12-15T08:00:00Z",
        end: "2026-12-15T09:00:00Z",
        tzid: ZONE,
      }),
    ]);
  });

  it("skips and counts an event it can't read, and keeps the rest", () => {
    const { rows, skipped } = expand(
      ["UID:no-start@google.com", "SUMMARY:No start"],
      ["DTSTART:20261299T100000Z", "UID:bad-date@google.com", "SUMMARY:Bad date"],
      ["DTSTART:20261210T100000Z", "DTEND:20261210T110000Z", "RRULE:FREQ=SOMETIMES", "UID:bad-rule@google.com"],
      ["DTSTART:20261210T100000Z", "DTEND:20261210T110000Z", "UID:fine@google.com", "SUMMARY:Fine"],
    );
    expect(skipped).toBe(3);
    expect(rows.map((row) => row.uid)).toEqual(["fine@google.com"]);
  });

  it("gives nothing for a cancelled event, a title to an untitled one, and ignores its alarms", () => {
    const { rows } = expand(
      [
        "DTSTART:20261210T100000Z",
        "DTEND:20261210T110000Z",
        "RRULE:FREQ=DAILY;COUNT=3",
        "UID:cancelled@google.com",
        "STATUS:CANCELLED",
        "SUMMARY:Called off",
      ],
      [
        "DTSTART:20261211T100000Z",
        "DTEND:20261211T110000Z",
        "UID:untitled@google.com",
        "SUMMARY:",
        "BEGIN:VALARM",
        "ACTION:DISPLAY",
        "TRIGGER:-PT10M",
        "END:VALARM",
      ],
    );
    expect(rows).toEqual([
      {
        uid: "untitled@google.com",
        recurrenceId: null,
        title: "(No title)",
        location: "",
        notes: "",
        allDay: false,
        start: "2026-12-11T10:00:00Z",
        end: "2026-12-11T11:00:00Z",
        tzid: "UTC",
      },
    ]);
  });

  it("shows a change whose main event isn't in the file, keyed by its own occurrence", () => {
    const { rows } = expand([
      "RECURRENCE-ID:20261214T090000Z",
      "DTSTART:20261214T100000Z",
      "DTEND:20261214T110000Z",
      "UID:invited-once@google.com",
      "SUMMARY:Planning (one invitation)",
    ]);
    expect(rows).toEqual([
      expect.objectContaining({ uid: "invited-once@google.com", recurrenceId: "2026-12-14T09:00:00Z" }),
    ]);
  });

  it("says too many past its cap, with no rows", () => {
    const text = googleFeed({}, [
      "DTSTART:20261201T070000Z",
      "DTEND:20261201T080000Z",
      "RRULE:FREQ=DAILY",
      "UID:walk@google.com",
      "SUMMARY:Morning walk",
    ]);
    expect(expandCalendar(text, WINDOW, ZONE, 10)).toMatchObject({ tooMany: true, rows: [] });
    expect(expandCalendar(text, WINDOW, ZONE).tooMany).toBe(false);
  });
});

describe("calendarNameOf", () => {
  it("reads X-WR-CALNAME, unescaped and clipped to 60 characters", () => {
    expect(calendarNameOf(googleFeed({ name: "Choir\\, home and work" }))).toBe("Choir, home and work");
    expect(calendarNameOf(googleFeed({ name: "Home\\nWork \\\\ Gym\\; C:\\\\new" }))).toBe("Home Work \\ Gym; C:\\new");
    expect(calendarNameOf(googleFeed({ name: "x".repeat(70) }))).toBe("x".repeat(60));
    expect(calendarNameOf(googleFeed({ name: " " }))).toBeNull();
    expect(calendarNameOf(googleFeed({}))).toBeNull();
  });
});

describe("an event with no length", () => {
  const event = (uid: string, ...lines: string[]) => [
    "DTSTART;TZID=Europe/Bucharest:20261207T100000",
    ...lines,
    `UID:${uid}@google.com`,
    "SUMMARY:Call",
  ];

  it.each([
    ["ends when it starts", "DTEND;TZID=Europe/Bucharest:20261207T100000"],
    ["has a length of zero", "DURATION:PT0S"],
    ["has no end", undefined],
  ])("shows for 15 minutes when it %s", (_name, line) => {
    const { rows, skipped } = expand(event("point", ...(line === undefined ? [] : [line])));
    expect(skipped).toBe(0);
    expect(rows.map(({ start, end }) => [start, end])).toEqual([["2026-12-07T08:00:00Z", "2026-12-07T08:15:00Z"]]);
  });

  it("gives every occurrence of a series 15 minutes, a changed one too", () => {
    const series = event("weekly", "RRULE:FREQ=WEEKLY;COUNT=3");
    const changed = [
      "RECURRENCE-ID;TZID=Europe/Bucharest:20261214T100000",
      "DTSTART;TZID=Europe/Bucharest:20261215T120000",
      "DTEND;TZID=Europe/Bucharest:20261215T120000",
      "UID:weekly@google.com",
      "SUMMARY:Call, moved",
    ];
    const { rows, skipped } = expand(series, changed);
    expect(skipped).toBe(0);
    expect(rows.map(({ start, end }) => [start, end]).sort()).toEqual([
      ["2026-12-07T08:00:00Z", "2026-12-07T08:15:00Z"],
      ["2026-12-15T10:00:00Z", "2026-12-15T10:15:00Z"],
      ["2026-12-21T08:00:00Z", "2026-12-21T08:15:00Z"],
    ]);
  });

  it("still leaves out one that ends before it starts, and counts it", () => {
    const { rows, skipped } = expand(event("backwards", "DTEND;TZID=Europe/Bucharest:20261207T090000"));
    expect(rows).toEqual([]);
    expect(skipped).toBe(1);
  });
});
