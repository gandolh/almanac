import { notificationListSchema, notificationReadSchema } from "@almanac/shared";
import type { FastifyPluginAsyncZod } from "@fastify/type-provider-zod";
import { z } from "zod";
import { ApiError } from "../../lib/api-error.js";
import { idParamsSchema } from "../../lib/id-params.js";
import { currentUserId } from "../../plugins/auth/guard.js";
import type { NotificationStore } from "./store.js";

const noSuchNotification = () => new ApiError("not_found", "There is no such notification.");

function notificationId(raw: string): number {
  const id = /^[1-9]\d{0,15}$/.test(raw) ? Number(raw) : Number.NaN;
  if (!Number.isSafeInteger(id)) throw noSuchNotification();
  return id;
}

export interface NotificationRoutesOptions {
  notifications: NotificationStore;
  now?: () => number;
}

export const notificationRoutes: FastifyPluginAsyncZod<NotificationRoutesOptions> = async (
  app,
  { notifications, now = Date.now },
) => {
  app.get("/api/notifications", { schema: { response: { 200: notificationListSchema } } }, (request) => {
    const userId = currentUserId(request);
    return { items: notifications.list(userId), unread: notifications.unread(userId) };
  });

  app.post(
    "/api/notifications/read",
    { schema: { body: notificationReadSchema, response: { 204: z.null() } } },
    (request, reply) => {
      const userId = currentUserId(request);
      const body = request.body;
      if ("all" in body) notifications.markAllRead(userId, now());
      else if (!notifications.markRead(userId, body.ids, now())) throw noSuchNotification();
      reply.code(204);
      return null;
    },
  );

  app.delete("/api/notifications", { schema: { response: { 204: z.null() } } }, (request, reply) => {
    notifications.clear(currentUserId(request));
    reply.code(204);
    return null;
  });

  app.delete(
    "/api/notifications/:id",
    { schema: { params: idParamsSchema, response: { 204: z.null() } } },
    (request, reply) => {
      const userId = currentUserId(request);
      if (!notifications.remove(userId, notificationId(request.params.id))) throw noSuchNotification();
      reply.code(204);
      return null;
    },
  );
};
