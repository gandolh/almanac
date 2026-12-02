import { IMPORT_MAX_BYTES, importRequestSchema, importResultSchema } from "@almanac/shared";
import type { FastifyError } from "fastify";
import type { FastifyPluginAsyncZod } from "@fastify/type-provider-zod";
import type { Db } from "../../db/open.js";
import { currentUserId } from "../../plugins/auth/guard.js";
import type { CalendarStore } from "../calendars/index.js";
import type { EventStore } from "../events/index.js";
import type { SettingsStore } from "../settings/index.js";
import { fileTooLarge } from "./limits.js";
import { importIcs } from "./service.js";

export const IMPORT_BODY_LIMIT = 2 * IMPORT_MAX_BYTES;

export interface ImportRoutesOptions {
  db: Db;
  calendars: CalendarStore;
  events: EventStore;
  settings: SettingsStore;
}

export const importRoutes: FastifyPluginAsyncZod<ImportRoutesOptions> = async (
  app,
  { db, calendars, events, settings },
) => {
  app.setErrorHandler((error: FastifyError) => {
    if (error.code === "FST_ERR_CTP_BODY_TOO_LARGE") throw fileTooLarge();
    throw error;
  });

  app.post(
    "/api/import/ics",
    { bodyLimit: IMPORT_BODY_LIMIT, schema: { body: importRequestSchema, response: { 200: importResultSchema } } },
    (request) => {
      const userId = currentUserId(request);
      return importIcs({ db, calendars, events }, userId, request.body, settings.get(userId).timeZone);
    },
  );
};
