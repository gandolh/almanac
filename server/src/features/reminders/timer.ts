import { NOTIFICATION_KEEP_DAYS } from "@almanac/shared";
import type { FastifyBaseLogger } from "fastify";
import type { PushService } from "../push/index.js";
import type { EventStore } from "../events/index.js";
import type { NotificationStore } from "../notifications/index.js";
import type { PushSubscriptionStore } from "../push/index.js";
import type { SettingsStore } from "../settings/index.js";
import { findDue, type Window } from "./due.js";
import { reminderPayload } from "./message.js";
import type { SentLog } from "./sent-log.js";
import type { ReminderUsers } from "./users.js";

export const TICK_MS = 60_000;
export const STALE_MS = 15 * 60_000;
export const SENT_KEEP_MS = 3 * 86_400_000;
export const NOTIFICATION_KEEP_MS = NOTIFICATION_KEEP_DAYS * 86_400_000;

export interface ReminderDeps {
  events: EventStore;
  settings: SettingsStore;
  users: ReminderUsers;
  subscriptions: PushSubscriptionStore;
  sentLog: SentLog;
  notifications: NotificationStore;
  push: PushService | undefined;
  webBase: string;
  log: Pick<FastifyBaseLogger, "info" | "warn" | "error">;
  now?: () => number;
}

export interface Reminders {
  tick(): Promise<{ sent: number }>;
}

export function createReminders(deps: ReminderDeps): Reminders {
  const now = deps.now ?? Date.now;
  let lastTo = now() - STALE_MS;

  return {
    async tick() {
      const to = now();
      const window: Window = { from: Math.max(lastTo, to - STALE_MS), to };
      if (window.to <= window.from) return { sent: 0 };
      const { push } = deps;
      const subscribed = new Set(push === undefined ? [] : deps.subscriptions.userIds());
      const sends: Promise<unknown>[] = [];
      for (const userId of deps.users.list()) {
        const { timeZone } = deps.settings.get(userId);
        for (const { occurrence, dueAt } of findDue(deps.events, userId, timeZone, window, deps.log)) {
          const payload = reminderPayload(occurrence, dueAt, timeZone, deps.webBase);
          const claimed = deps.sentLog.claim(occurrence.eventId, occurrence.start, to, () => {
            deps.notifications.add(userId, {
              kind: "reminder",
              title: payload.title,
              body: payload.body,
              url: payload.url,
              eventId: occurrence.eventId,
              createdAt: to,
            });
          });
          if (claimed && push !== undefined && subscribed.has(userId)) sends.push(push.sendToUser(userId, payload));
        }
      }
      await Promise.all(sends);
      lastTo = to;
      deps.sentLog.prune(to - SENT_KEEP_MS);
      deps.notifications.prune(to - NOTIFICATION_KEEP_MS);
      return { sent: sends.length };
    },
  };
}

export interface ReminderTimer {
  stop(): Promise<void>;
}

export function startReminderTimer(
  reminders: Reminders,
  log: Pick<FastifyBaseLogger, "error">,
  intervalMs = TICK_MS,
): ReminderTimer {
  let running: Promise<void> | null = null;
  const interval = setInterval(() => {
    if (running !== null) return;
    running = reminders
      .tick()
      .then(
        () => undefined,
        (error: unknown) => log.error({ err: error }, "reminders tick failed"),
      )
      .finally(() => {
        running = null;
      });
  }, intervalMs);
  interval.unref();
  return {
    async stop() {
      clearInterval(interval);
      await running;
    },
  };
}
