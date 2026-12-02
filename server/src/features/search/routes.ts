import {
  SEARCH_LIMIT,
  compareOccurrences,
  dateInZone,
  parseInstant,
  searchQuerySchema,
  searchResponseSchema,
  type Occurrence,
} from "@almanac/shared";
import type { FastifyPluginAsyncZod } from "@fastify/type-provider-zod";
import { currentUserId } from "../../plugins/auth/guard.js";
import type { CalendarStore } from "../calendars/index.js";
import {
  isSeries,
  rowOccurrence,
  searchOccurrence,
  seriesRepeats,
  type EventStore,
  type SourcedRecord,
} from "../events/index.js";
import type { SettingsStore } from "../settings/index.js";

export interface SearchRoutesOptions {
  calendars: Pick<CalendarStore, "list">;
  events: EventStore;
  settings: SettingsStore;
}

function linkedSeriesKey(row: SourcedRecord, linked: ReadonlySet<number>): string | undefined {
  if (!linked.has(row.calendarId) || row.source === null || row.source.recurrenceId === null) return undefined;
  return `${row.calendarId}\n${row.source.uid}`;
}

function oneOfEach(
  rows: readonly SourcedRecord[],
  linked: ReadonlySet<number>,
  isOver: (row: SourcedRecord) => boolean,
): SourcedRecord[] {
  const picked = new Map<string, SourcedRecord>();
  const kept: SourcedRecord[] = [];
  for (const row of rows) {
    const key = linkedSeriesKey(row, linked);
    if (key === undefined) {
      kept.push(row);
      continue;
    }
    const best = picked.get(key);
    if (best === undefined) {
      picked.set(key, row);
      continue;
    }
    const [rowOver, bestOver] = [isOver(row), isOver(best)];
    const better =
      rowOver === bestOver ? (rowOver ? row.start > best.start : row.start < best.start) : bestOver && !rowOver;
    if (better) picked.set(key, row);
  }
  return [...kept, ...picked.values()];
}

export const searchRoutes: FastifyPluginAsyncZod<SearchRoutesOptions> = async (
  app,
  { calendars, events, settings },
) => {
  app.get(
    "/api/search",
    { schema: { querystring: searchQuerySchema, response: { 200: searchResponseSchema } } },
    (request) => {
      const userId = currentUserId(request);
      const { q } = request.query;
      const { timeZone } = settings.get(userId);
      const now = Date.now();
      const today = dateInZone(now, timeZone);
      const repeatOf = seriesRepeats(events, userId);
      const upcoming: Occurrence[] = [];
      const past: Occurrence[] = [];
      const isUpcoming = (found: Pick<Occurrence, "allDay" | "end">) =>
        found.allDay ? found.end > today : parseInstant(found.end) > now;
      const sortOut = (found: Occurrence) => (isUpcoming(found) ? upcoming.push(found) : past.push(found));
      const linked = new Set(
        calendars
          .list(userId)
          .filter((calendar) => calendar.linked)
          .map((calendar) => calendar.id),
      );
      const rows = oneOfEach(events.search(userId, q), linked, (row) => !isUpcoming(row));
      for (const row of rows) {
        try {
          if (isSeries(row)) {
            const next = searchOccurrence(row, events.listExceptions(userId, row.id), now, today);
            if (next) sortOut(next);
          } else {
            sortOut(rowOccurrence(row, row.seriesId === null ? null : repeatOf(row.seriesId)));
          }
        } catch (err) {
          request.log.error({ err, eventId: row.id }, "skipped an event search could not place");
        }
      }
      const byStart = compareOccurrences(timeZone);
      const closest = [...upcoming.sort(byStart), ...past.sort((a, b) => byStart(b, a))].slice(0, SEARCH_LIMIT);
      return { results: closest.sort(byStart) };
    },
  );
};
