import rateLimit from "@fastify/rate-limit";
import { serializerCompiler, validatorCompiler } from "@fastify/type-provider-zod";
import Fastify, { type FastifyInstance, type FastifyRequest, type FastifyServerOptions } from "fastify";
import type { Config } from "./config.js";
import { databasePath, openDb, type Db } from "./db/open.js";
import { loggedPath } from "./lib/log.js";
import { auth } from "./plugins/auth/index.js";
import { errors } from "./plugins/errors.js";
import { jsonBodyParser } from "./plugins/json-body.js";
import { calendarRoutes, createCalendarStore, type CalendarStore } from "./features/calendars/index.js";
import { createEventStore, eventRoutes, type EventStore } from "./features/events/index.js";
import { createFeedTokenStore, feedRoutes } from "./features/feed/index.js";
import { healthRoutes } from "./features/health/index.js";
import { importRoutes } from "./features/import/index.js";
import {
  createCalendarFetcher,
  createLinkStore,
  linkRoutes,
  startLinkSync,
  type CalendarFetcher,
} from "./features/links/index.js";
import { createNotificationStore, notificationRoutes, type NotificationStore } from "./features/notifications/index.js";
import { occurrenceRoutes } from "./features/occurrences/index.js";
import {
  createPushService,
  createPushSubscriptionStore,
  pushRoutes,
  type PushService,
  type PushSubscriptionStore,
} from "./features/push/index.js";
import { startReminders } from "./features/reminders/index.js";
import { searchRoutes } from "./features/search/index.js";
import { createSettingsStore, settingsRoutes, type SettingsStore } from "./features/settings/index.js";

export interface FeatureContext {
  config: Config;
  db: Db;
  calendars: CalendarStore;
  events: EventStore;
  settings: SettingsStore;
  notifications: NotificationStore;
  pushSubscriptions: PushSubscriptionStore;
  push: PushService | undefined;
}

export type Feature = (app: FastifyInstance, ctx: FeatureContext) => PromiseLike<unknown>;

const FEATURES: Feature[] = [
  (app) => app.register(healthRoutes),
  (app, ctx) => app.register(calendarRoutes, ctx),
  (app, ctx) => app.register(eventRoutes, ctx),
  (app, ctx) => app.register(occurrenceRoutes, ctx),
  (app, ctx) => app.register(searchRoutes, ctx),
  (app, ctx) => app.register(settingsRoutes, ctx),
  (app, ctx) => app.register(pushRoutes, ctx),
  (app, ctx) => app.register(notificationRoutes, ctx),
  (app, ctx) => app.register(feedRoutes, { ...ctx, feedTokens: createFeedTokenStore(ctx.db) }),
  (app, ctx) => app.register(importRoutes, ctx),
];

export type ServerOptions = Pick<
  FastifyServerOptions,
  "logger" | "trustProxy" | "connectionTimeout" | "requestTimeout" | "keepAliveTimeout"
>;

export interface BuildAppOptions {
  server?: ServerOptions;
  fetchCalendar?: CalendarFetcher;
}

function loggedRequest(request: FastifyRequest) {
  return {
    method: request.method,
    url: loggedPath(request.url),
    version: request.headers["accept-version"]?.toString(),
    host: request.host,
    remoteAddress: request.ip,
    remotePort: request.socket.remotePort,
  };
}

function loggerSettings(logger: ServerOptions["logger"]): ServerOptions["logger"] {
  if (logger === undefined || logger === false) return false;
  const given = logger === true ? {} : logger;
  return { ...given, serializers: { ...given.serializers, req: loggedRequest } };
}

export async function buildApp(config: Config, options: BuildAppOptions = {}): Promise<FastifyInstance> {
  const app = Fastify({ ...options.server, logger: loggerSettings(options.server?.logger) });

  const db = openDb(databasePath(config.dataDir));
  app.addHook("onClose", async () => {
    db.close();
  });

  await app.register(rateLimit, { global: false });

  await app.register(errors);
  await app.register(jsonBodyParser);
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  await app.register(auth, { config, db });

  const pushSubscriptions = createPushSubscriptionStore(db);
  if (config.push === undefined) app.log.info("VAPID_* are not set: push notifications are off.");
  const ctx: FeatureContext = {
    config,
    db,
    calendars: createCalendarStore(db),
    events: createEventStore(db),
    settings: createSettingsStore(db),
    notifications: createNotificationStore(db),
    pushSubscriptions,
    push: config.push && createPushService({ vapid: config.push, subscriptions: pushSubscriptions, log: app.log }),
  };
  for (const feature of FEATURES) await feature(app, ctx);
  const linked = {
    ...ctx,
    links: createLinkStore(db),
    fetchCalendar: options.fetchCalendar ?? createCalendarFetcher(),
  };
  await app.register(linkRoutes, linked);
  startReminders(app, ctx);
  startLinkSync(app, linked);

  return app;
}
