import {
  allDayRange,
  compareOccurrences,
  occurrenceListSchema,
  occurrenceQuerySchema,
  parseInstant,
  type Occurrence,
} from "@almanac/shared";
import type { FastifyPluginAsyncZod } from "@fastify/type-provider-zod";
import { currentUserId } from "../../plugins/auth/guard.js";
import { expandSeries, isSeries, rowOccurrence, seriesRepeats, type EventStore } from "../events/index.js";
import type { SettingsStore } from "../settings/index.js";

export interface OccurrenceRoutesOptions {
  events: EventStore;
  settings: SettingsStore;
}

export const occurrenceRoutes: FastifyPluginAsyncZod<OccurrenceRoutesOptions> = async (app, { events, settings }) => {
  app.get(
    "/api/occurrences",
    { schema: { querystring: occurrenceQuerySchema, response: { 200: occurrenceListSchema } } },
    (request) => {
      const userId = currentUserId(request);
      const { from: fromInstant, to: toInstant } = request.query;
      const from = parseInstant(fromInstant);
      const to = parseInstant(toInstant);
      const { timeZone } = settings.get(userId);
      const range = { from, to, dates: allDayRange(from, to, timeZone) };

      const found: Occurrence[] = [];
      const repeatOf = seriesRepeats(events, userId);
      for (const row of events.listInRange(userId, range)) {
        found.push(rowOccurrence(row, row.seriesId === null ? null : repeatOf(row.seriesId)));
      }
      for (const series of events.listSeries(userId, range)) {
        if (!isSeries(series)) continue;
        try {
          found.push(...expandSeries(series, events.listExceptions(userId, series.id), range));
        } catch (err) {
          request.log.error({ err, seriesId: series.id }, "skipped a series that would not expand");
        }
      }
      return { occurrences: found.sort(compareOccurrences(timeZone)) };
    },
  );
};
