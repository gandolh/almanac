import { test as base, expect, type Page, type Route } from "@playwright/test";

export const NOW = "2026-11-11T08:30:00Z";

const API = "**/almanac-api/**";

type CalendarColor = "blue" | "green" | "orange" | "purple" | "red" | "pink";
interface FixtureCalendar {
  id: number;
  name: string;
  color: CalendarColor;
}

export const CALENDARS: readonly FixtureCalendar[] = [
  { id: 1, name: "Personal", color: "blue" },
  { id: 2, name: "Work", color: "green" },
  { id: 3, name: "Home", color: "orange" },
  { id: 4, name: "Fitness", color: "purple" },
];

export const LINKED_CALENDARS: readonly FixtureCalendar[] = [
  { id: 5, name: "Holidays in Romania", color: "red" },
  { id: 6, name: "Choir", color: "pink" },
];

interface FixtureEvent {
  id: number;
  calendarId: number;
  title: string;
  day: string;
  from: string | null;
  to: string | null;
  location?: string;
  notes?: string;
  reminderMinutes?: number | null;
  seriesId?: number;
}

const DAYS = [
  "2026-11-09",
  "2026-11-10",
  "2026-11-11",
  "2026-11-12",
  "2026-11-13",
  "2026-11-14",
  "2026-11-15",
] as const;
const [MON, TUE, WED, THU, FRI, SAT, SUN] = DAYS;

const STANDUP = { calendarId: 2, title: "Team standup", from: "09:30", to: "10:00", seriesId: 1 } as const;
const RUN = { calendarId: 4, title: "Run", from: "07:00", to: "07:45", seriesId: 2 } as const;

export const EVENTS: readonly FixtureEvent[] = [
  { id: 1, ...STANDUP, day: MON },
  { id: 2, calendarId: 2, title: "Planning", day: MON, from: "14:00", to: "15:30" },
  { id: 3, calendarId: 3, title: "Dentist", day: TUE, from: "08:30", to: "09:30" },
  { id: 4, ...STANDUP, day: TUE },
  { id: 5, ...RUN, day: WED },
  { id: 6, ...STANDUP, day: WED },
  {
    id: 7,
    calendarId: 2,
    title: "Design review",
    day: WED,
    from: "11:00",
    to: "12:00",
    location: "Room 2",
    notes: "Walk through the new layout and collect comments.",
    reminderMinutes: 15,
  },
  { id: 8, calendarId: 3, title: "Groceries", day: WED, from: "17:30", to: "18:15" },
  { id: 9, calendarId: 1, title: "Read", day: WED, from: "20:00", to: "21:00" },
  { id: 10, calendarId: 3, title: "Anniversary", day: THU, from: null, to: null },
  { id: 11, ...STANDUP, day: THU },
  { id: 12, calendarId: 2, title: "Release check", day: THU, from: "15:00", to: "16:00" },
  { id: 13, ...RUN, day: FRI },
  { id: 14, ...STANDUP, day: FRI },
  { id: 15, calendarId: 2, title: "One to one", day: FRI, from: "10:00", to: "10:45" },
  { id: 16, calendarId: 3, title: "Dinner with Alex", day: FRI, from: "19:00", to: "21:00", location: "Corner bistro" },
  { id: 17, calendarId: 4, title: "Yoga", day: SAT, from: "10:00", to: "11:00" },
  { id: 18, calendarId: 1, title: "Call home", day: SUN, from: "18:00", to: "18:30" },
];

const LINKED_EVENTS: readonly FixtureEvent[] = [
  { id: 101, calendarId: 5, title: "Bridge day", day: FRI, from: null, to: null },
  { id: 102, calendarId: 6, title: "Choir rehearsal", day: THU, from: "18:30", to: "20:00" },
];

function instant(day: string, time: string): string {
  const [hour = 0, minute = 0] = time.split(":").map(Number);
  const utc = new Date(`${day}T00:00:00Z`);
  utc.setUTCHours(hour - 2, minute);
  return utc.toISOString().replace(".000Z", "Z");
}

function occurrenceOf(event: FixtureEvent) {
  const allDay = event.from === null;
  const next = new Date(`${event.day}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  const start = allDay ? event.day : instant(event.day, event.from ?? "00:00");
  const end = allDay ? next.toISOString().slice(0, 10) : instant(event.day, event.to ?? "00:00");
  const repeat =
    event.seriesId === 1
      ? { freq: "weekly", byDay: ["MO", "TU", "WE", "TH", "FR"], end: { type: "never" } }
      : event.seriesId === 2
        ? { freq: "weekly", byDay: ["MO", "WE", "FR"], end: { type: "never" } }
        : null;
  return {
    id: `e${event.id}`,
    eventId: event.seriesId ?? event.id,
    seriesId: event.seriesId ?? null,
    originalStart: event.seriesId ? start : null,
    calendarId: event.calendarId,
    title: event.title,
    location: event.location ?? "",
    notes: event.notes ?? "",
    allDay,
    start,
    end,
    repeat,
    reminderMinutes: event.reminderMinutes ?? null,
  };
}

const OCCURRENCES = EVENTS.map(occurrenceOf);
const LINKED_OCCURRENCES = LINKED_EVENTS.map(occurrenceOf);

const LINKS = [
  {
    calendarId: 5,
    name: "Holidays in Romania",
    color: "red",
    kind: "public",
    eventCount: 42,
    lastSyncedAt: "2026-11-11T08:20:00.000Z",
    lastError: null,
    lastErrorAt: null,
    window: { from: "2025-11-11", to: "2028-11-11" },
  },
  {
    calendarId: 6,
    name: "Choir",
    color: "pink",
    kind: "private",
    eventCount: 18,
    lastSyncedAt: "2026-11-10T16:45:00.000Z",
    lastError: "not_found",
    lastErrorAt: "2026-11-11T08:15:00.000Z",
    window: { from: "2025-11-11", to: "2028-11-11" },
  },
] as const;

const NOW_ISO = "2026-11-11T08:30:00.000Z";

function json(route: Route, body: unknown, status = 200): Promise<void> {
  return route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
}

function when(value: string): number {
  return value.length === 10 ? Date.parse(`${value}T00:00:00+02:00`) : Date.parse(value);
}

export interface StubOptions {
  signedOut?: boolean;
  calendarsFail?: boolean;
  empty?: boolean;
  slow?: boolean;
  notifications?: boolean;
  linked?: boolean;
}

const NOTIFICATIONS = [
  {
    id: 3,
    kind: "reminder",
    title: "Team standup, 09:30",
    body: "",
    url: "/almanac/day/2026/11/11",
    createdAt: "2026-11-11T07:15:00.000Z",
    read: false,
  },
  {
    id: 2,
    kind: "reminder",
    title: "Dentist, 08:30",
    body: "Str. Mare 4",
    url: "/almanac/day/2026/11/10",
    createdAt: "2026-11-10T06:20:00.000Z",
    read: true,
  },
  {
    id: 1,
    kind: "reminder",
    title: "Planning, 14:00",
    body: "Room 2",
    url: "/almanac/day/2026/11/9",
    createdAt: "2026-11-09T11:45:00.000Z",
    read: true,
  },
] as const;

export const FEED_TOKENS = ["A", "B", "C", "D"].map((letter) => letter.repeat(43));

const IMPORT_REVIEW = {
  events: { oneOffs: 14, series: 3, exceptions: 2 },
  alreadyImported: 0,
  skipped: 1,
  notes: [
    {
      title: "Book club",
      start: "2026-11-06T17:00:00Z",
      reason: "repeat_dropped",
      detail:
        "It repeats every 2 weeks, which isn't one of Almanac's repeats, so only its first occurrence is imported.",
    },
    {
      title: "Budget review",
      start: "2026-12-10T08:00:00Z",
      reason: "time_zone_assumed",
      detail: `"W. Europe Standard Time" isn't a time zone Almanac knows, so its times are read in Europe/Bucharest.`,
    },
    { title: "Order toner", start: null, reason: "no_start", detail: "It has no start." },
  ],
};

export async function stubApi(page: Page, options: StubOptions = {}): Promise<void> {
  const feed = { on: false, made: 0 };
  let notifications: { id: number; read: boolean }[] = options.notifications
    ? NOTIFICATIONS.map((each) => ({ ...each }))
    : [];
  await page.route(API, async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.replace(/^\/almanac-api/, "");
    if (path.startsWith("/api/notifications")) {
      const method = request.method();
      if (method === "GET") {
        return json(route, { items: notifications, unread: notifications.filter((each) => !each.read).length });
      }
      if (method === "POST") {
        const body = request.postDataJSON() as { ids?: number[]; all?: true };
        notifications = notifications.map((each) =>
          body.all === true || body.ids?.includes(each.id) ? { ...each, read: true } : each,
        );
      } else if (path === "/api/notifications") notifications = [];
      else notifications = notifications.filter((each) => `/api/notifications/${each.id}` !== path);
      return route.fulfill({ status: 204 });
    }
    if (path === "/api/feed") {
      if (request.method() === "POST") {
        const token = FEED_TOKENS[feed.made % FEED_TOKENS.length] ?? "";
        feed.on = true;
        feed.made++;
        return json(route, { url: `${url.origin}/almanac-api/api/feed/${token}/almanac.ics`, createdAt: NOW_ISO }, 201);
      }
      if (request.method() === "DELETE") {
        feed.on = false;
        return route.fulfill({ status: 204 });
      }
      return json(route, { on: feed.on, createdAt: feed.on ? NOW_ISO : null });
    }
    if (path === "/api/import/ics") {
      const body = request.postDataJSON() as { calendarId?: number; newCalendarName?: string; dryRun: boolean };
      const name = body.newCalendarName ?? CALENDARS.find((calendar) => calendar.id === body.calendarId)?.name ?? "";
      const id = body.calendarId ?? (body.dryRun ? null : CALENDARS.length + 1);
      return json(route, { ...IMPORT_REVIEW, dryRun: body.dryRun, calendar: { id, name } });
    }
    if (path === "/api/links") {
      if (request.method() === "POST") return json(route, LINKS[0], 201);
      return json(route, { links: options.linked ? LINKS : [] });
    }
    if (path.startsWith("/api/links/")) return json(route, LINKS[0]);
    if (path === "/auth/session") {
      return options.signedOut
        ? json(route, { user: null, session: null, ward: { enabled: false, linked: false } })
        : json(route, {
            user: { id: "u1", username: "tess", role: "user", hasPassword: true },
            session: { origin: "local", expiresAt: Date.parse(NOW_ISO) + 7 * 24 * 3_600_000 },
            ward: { enabled: false, linked: false },
          });
    }
    if (path === "/api/settings") return json(route, { timeZone: "Europe/Bucharest" });
    if (path === "/api/calendars" && request.method() === "GET") {
      if (options.calendarsFail) return json(route, { error: "internal" }, 500);
      return json(route, {
        calendars: [...CALENDARS, ...(options.linked ? LINKED_CALENDARS : [])].map((calendar, position) => ({
          ...calendar,
          visible: true,
          position,
          linked: LINKED_CALENDARS.some((each) => each.id === calendar.id),
          createdAt: "2026-10-01T08:00:00Z",
          updatedAt: "2026-10-01T08:00:00Z",
        })),
      });
    }
    if (path === "/api/occurrences") {
      if (options.slow) return new Promise<void>(() => undefined);
      const from = when(url.searchParams.get("from") ?? "");
      const to = when(url.searchParams.get("to") ?? "");
      const found = options.empty
        ? []
        : [...OCCURRENCES, ...(options.linked ? LINKED_OCCURRENCES : [])].filter(
            (occurrence) => when(occurrence.start) < to && when(occurrence.end) > from,
          );
      return json(route, { occurrences: found });
    }
    if (path === "/api/search") {
      const q = (url.searchParams.get("q") ?? "").toLowerCase();
      const found = OCCURRENCES.filter((occurrence) =>
        `${occurrence.title} ${occurrence.location} ${occurrence.notes}`.toLowerCase().includes(q),
      );
      return json(route, { results: found, occurrences: found });
    }
    if (request.method() === "GET") return json(route, { error: "not_found" }, 404);
    return route.fulfill({ status: 204 });
  });
}

export async function freezeClock(page: Page): Promise<void> {
  await page.clock.install({ time: new Date(NOW) });
  await page.addInitScript(() => {
    const native = (
      globalThis as { Temporal?: { Now: object; Instant: { fromEpochMilliseconds(ms: number): unknown } } }
    ).Temporal;
    if (!native) return;
    Object.defineProperty(native.Now, "instant", {
      configurable: true,
      writable: true,
      value: () => native.Instant.fromEpochMilliseconds(Date.now()),
    });
  });
}

export async function chooseTheme(page: Page, theme: string): Promise<void> {
  await page.addInitScript((choice) => window.localStorage.setItem("almanac.theme", choice), theme);
}

export const test = base.extend<{ app: Page }>({
  app: async ({ page }, use, testInfo) => {
    await freezeClock(page);
    await chooseTheme(page, String(testInfo.project.metadata.theme));
    await stubApi(page);
    await use(page);
  },
});

export { expect };

export const SCREENS = [
  { name: "week", path: "week/2026/11/11" },
  { name: "day", path: "day/2026/11/11" },
  { name: "month", path: "month/2026/11/11" },
  { name: "year", path: "year/2026/11/11" },
  { name: "search", path: "search?q=team" },
] as const;
