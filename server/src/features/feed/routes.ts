import { createHash } from "node:crypto";
import { feedLinkSchema, feedStateSchema } from "@almanac/shared";
import type { FastifyPluginAsyncZod } from "@fastify/type-provider-zod";
import { z } from "zod";
import type { Config } from "../../config.js";
import { ApiError } from "../../lib/api-error.js";
import { currentUserId } from "../../plugins/auth/guard.js";
import { NOT_FOUND_MESSAGE } from "../../plugins/errors.js";
import type { CalendarStore } from "../calendars/index.js";
import type { EventRecord, EventStore } from "../events/index.js";
import type { SettingsStore } from "../settings/index.js";
import { feedCalendar } from "./calendar.js";
import type { FeedTokenStore } from "./store.js";
import { generateFeedToken, isFeedTokenShaped } from "./token.js";

const FEED_ROUTE = "/api/feed/:token/almanac.ics";

export const FEED_RATE_LIMIT = { max: 30, timeWindow: "1 minute" } as const;

export interface FeedRoutesOptions {
  config: Pick<Config, "publicOrigin" | "apiPrefix">;
  calendars: Pick<CalendarStore, "list">;
  events: EventStore;
  settings: SettingsStore;
  feedTokens: FeedTokenStore;
  now?: () => Date;
}

function matches(header: string | undefined, etag: string): boolean {
  if (header === undefined) return false;
  return header.split(",").some((tag) => {
    const value = tag.trim().replace(/^W\//, "");
    return value === "*" || value === etag;
  });
}

export const feedRoutes: FastifyPluginAsyncZod<FeedRoutesOptions> = async (
  app,
  { config, calendars, events, settings, feedTokens, now = () => new Date() },
) => {
  const feedEvents = (userId: string): EventRecord[] => {
    const linked = new Set(
      calendars
        .list(userId)
        .filter((calendar) => calendar.linked)
        .map((calendar) => calendar.id),
    );
    return events.listAll(userId).filter((event) => !linked.has(event.calendarId));
  };

  const linkTo = (token: string) =>
    `${config.publicOrigin}${config.apiPrefix}${FEED_ROUTE.replace(":token", encodeURIComponent(token))}`;

  app.get("/api/feed", { schema: { response: { 200: feedStateSchema } } }, (request) =>
    feedTokens.state(currentUserId(request)),
  );

  app.post("/api/feed", { schema: { response: { 201: feedLinkSchema } } }, (request, reply) => {
    const userId = currentUserId(request);
    const token = generateFeedToken();
    const createdAt = feedTokens.replace(userId, token);
    reply.code(201).header("cache-control", "no-store");
    return { url: linkTo(token), createdAt };
  });

  app.delete("/api/feed", { schema: { response: { 204: z.null() } } }, (request, reply) => {
    feedTokens.remove(currentUserId(request));
    reply.code(204);
    return null;
  });

  app.get(
    FEED_ROUTE,
    {
      schema: { params: z.object({ token: z.string() }) },
      config: { rateLimit: FEED_RATE_LIMIT },
    },
    (request, reply) => {
      const { token } = request.params;
      const userId = isFeedTokenShaped(token) ? feedTokens.userFor(token) : undefined;
      if (userId === undefined) throw new ApiError("not_found", NOT_FOUND_MESSAGE);

      const body = feedCalendar({
        events: feedEvents(userId),
        timeZone: settings.get(userId).timeZone,
        now: now(),
      });
      const etag = `"${createHash("sha256").update(body).digest("base64url")}"`;
      reply
        .header("cache-control", "private, no-cache")
        .header("etag", etag)
        .header("x-content-type-options", "nosniff")
        .header("x-robots-tag", "noindex, nofollow");
      if (matches(request.headers["if-none-match"], etag)) return reply.code(304).send();
      return reply.code(200).type("text/calendar; charset=utf-8").send(body);
    },
  );
};
