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
import { isSeries, rowOccurrence, searchOccurrence, seriesRepeats, type EventStore } from "../events/index.js";
import type { SettingsStore } from "../settings/index.js";

export interface SearchRoutesOptions {
  events: EventStore;
  settings: SettingsStore;
}

export const searchRoutes: FastifyPluginAsyncZod<SearchRoutesOptions> = async (app, { events, settings }) => {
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
      const sortOut = (found: Occurrence) =>
        (found.allDay ? found.end > today : parseInstant(found.end) > now) ? upcoming.push(found) : past.push(found);
      for (const row of events.search(userId, q)) {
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
