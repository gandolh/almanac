import {
  PUSH_TEST_TITLE,
  pushKeySchema,
  pushSubscriptionDeleteSchema,
  pushSubscriptionInputSchema,
  pushTestResultSchema,
} from "@almanac/shared";
import type { FastifyPluginAsyncZod } from "@fastify/type-provider-zod";
import { z } from "zod";
import type { Config } from "../../config.js";
import { ApiError } from "../../lib/api-error.js";
import { currentUserId } from "../../plugins/auth/guard.js";
import type { PushService } from "./service.js";
import type { PushSubscriptionStore } from "./store.js";

export interface PushRoutesOptions {
  config: Config;
  push: PushService | undefined;
  pushSubscriptions: PushSubscriptionStore;
}

export const pushRoutes: FastifyPluginAsyncZod<PushRoutesOptions> = async (
  app,
  { config, push, pushSubscriptions },
) => {
  const pushOn = (): PushService => {
    if (push === undefined) throw new ApiError("not_found", "Notifications aren't set up on this server.");
    return push;
  };

  app.get("/api/push/key", { schema: { response: { 200: pushKeySchema } } }, (request) => {
    currentUserId(request);
    return { publicKey: pushOn().publicKey };
  });

  app.put(
    "/api/push/subscriptions",
    { schema: { body: pushSubscriptionInputSchema, response: { 204: z.null() } } },
    (request, reply) => {
      const userId = currentUserId(request);
      pushOn();
      const { endpoint, keys } = request.body;
      pushSubscriptions.save(userId, { endpoint, p256dh: keys.p256dh, auth: keys.auth });
      reply.code(204);
      return null;
    },
  );

  app.delete(
    "/api/push/subscriptions",
    { schema: { body: pushSubscriptionDeleteSchema, response: { 204: z.null() } } },
    (request, reply) => {
      const userId = currentUserId(request);
      pushSubscriptions.remove(userId, request.body.endpoint);
      reply.code(204);
      return null;
    },
  );

  app.post("/api/push/test", { schema: { response: { 200: pushTestResultSchema } } }, async (request) => {
    const userId = currentUserId(request);
    return pushOn().sendToUser(userId, {
      title: PUSH_TEST_TITLE,
      body: "Reminders for your events will show like this.",
      url: config.webBase,
      tag: "almanac-test",
    });
  });
};
