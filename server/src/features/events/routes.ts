import { eventDeleteQuerySchema, eventInputSchema, eventPatchSchema, occurrenceSchema } from "@almanac/shared";
import type { FastifyPluginAsyncZod } from "@fastify/type-provider-zod";
import { z } from "zod";
import type { Db } from "../../db/open.js";
import { currentUserId } from "../../plugins/auth/guard.js";
import { ApiError } from "../../lib/api-error.js";
import { idParamsSchema } from "../../lib/id-params.js";
import type { SettingsStore } from "../settings/index.js";
import { createEvent, deleteEvent, updateEvent } from "./service.js";
import type { EventStore } from "./store.js";

function eventId(raw: string): number {
  const id = /^[1-9]\d{0,15}$/.test(raw) ? Number(raw) : Number.NaN;
  if (!Number.isSafeInteger(id)) throw new ApiError("not_found", "There is no such event.");
  return id;
}

export interface EventRoutesOptions {
  db: Db;
  events: EventStore;
  settings: SettingsStore;
}

export const eventRoutes: FastifyPluginAsyncZod<EventRoutesOptions> = async (app, { db, events, settings }) => {
  app.post(
    "/api/events",
    { schema: { body: eventInputSchema, response: { 201: occurrenceSchema } } },
    (request, reply) => {
      const userId = currentUserId(request);
      const occurrence = createEvent({ db, events }, userId, request.body, settings.get(userId).timeZone);
      reply.code(201);
      return occurrence;
    },
  );

  app.patch(
    "/api/events/:id",
    { schema: { params: idParamsSchema, body: eventPatchSchema, response: { 200: occurrenceSchema } } },
    (request) => {
      const userId = currentUserId(request);
      const id = eventId(request.params.id);
      return updateEvent({ db, events }, userId, id, request.body, settings.get(userId).timeZone);
    },
  );

  app.delete(
    "/api/events/:id",
    { schema: { params: idParamsSchema, querystring: eventDeleteQuerySchema, response: { 204: z.null() } } },
    (request, reply) => {
      const userId = currentUserId(request);
      const id = eventId(request.params.id);
      deleteEvent({ db, events }, userId, id, request.query);
      reply.code(204);
      return null;
    },
  );
};
