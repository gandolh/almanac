import type { FastifyInstance } from "fastify";
import type { Config } from "../../config.js";
import type { Db } from "../../db/open.js";
import type { EventStore } from "../events/index.js";
import type { NotificationStore } from "../notifications/index.js";
import type { PushService, PushSubscriptionStore } from "../push/index.js";
import type { SettingsStore } from "../settings/index.js";
import { createSentLog } from "./sent-log.js";
import { createReminders, startReminderTimer } from "./timer.js";
import { createReminderUsers } from "./users.js";

export interface ReminderOptions {
  config: Config;
  db: Db;
  events: EventStore;
  settings: SettingsStore;
  notifications: NotificationStore;
  pushSubscriptions: PushSubscriptionStore;
  push: PushService | undefined;
}

export function startReminders(app: FastifyInstance, ctx: ReminderOptions): void {
  if (!ctx.config.reminderTimer) {
    app.log.info("REMINDER_TIMER is off: this process neither sends nor records reminders.");
    return;
  }
  const reminders = createReminders({
    events: ctx.events,
    settings: ctx.settings,
    users: createReminderUsers(ctx.db),
    subscriptions: ctx.pushSubscriptions,
    sentLog: createSentLog(ctx.db),
    notifications: ctx.notifications,
    push: ctx.push,
    webBase: ctx.config.webBase,
    log: app.log,
  });
  const timer = startReminderTimer(reminders, app.log);
  app.addHook("onClose", () => timer.stop());
}
