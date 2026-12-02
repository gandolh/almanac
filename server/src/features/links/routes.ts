import { linkAddressSchema, linkCreateSchema, linkListSchema, linkSchema } from "@almanac/shared";
import type { FastifyPluginAsyncZod } from "@fastify/type-provider-zod";
import { z } from "zod";
import { ApiError } from "../../lib/api-error.js";
import { currentUserId } from "../../plugins/auth/guard.js";
import { linkCalendar, listLinks, replaceAddress, syncNow, type LinkContext } from "./service.js";

const paramsSchema = z.object({ calendarId: z.string() });

function calendarId(raw: string): number {
  const id = /^[1-9]\d{0,15}$/.test(raw) ? Number(raw) : Number.NaN;
  if (!Number.isSafeInteger(id)) throw new ApiError("not_found", "There is no such linked calendar.");
  return id;
}

export type LinkRoutesOptions = Omit<LinkContext, "log">;

export const linkRoutes: FastifyPluginAsyncZod<LinkRoutesOptions> = async (app, options) => {
  const ctx: LinkContext = { ...options, log: app.log };

  app.get("/api/links", { schema: { response: { 200: linkListSchema } } }, (request) => ({
    links: listLinks(ctx, currentUserId(request)),
  }));

  app.post(
    "/api/links",
    { schema: { body: linkCreateSchema, response: { 201: linkSchema } } },
    async (request, reply) => {
      const link = await linkCalendar(ctx, currentUserId(request), request.body);
      reply.code(201);
      return link;
    },
  );

  app.put(
    "/api/links/:calendarId",
    { schema: { params: paramsSchema, body: linkAddressSchema, response: { 200: linkSchema } } },
    (request) => replaceAddress(ctx, currentUserId(request), calendarId(request.params.calendarId), request.body.url),
  );

  app.post(
    "/api/links/:calendarId/sync",
    { schema: { params: paramsSchema, response: { 200: linkSchema } } },
    (request) => syncNow(ctx, currentUserId(request), calendarId(request.params.calendarId)),
  );
};
