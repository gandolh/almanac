import type { FastifyBaseLogger } from "fastify";
import type { PushService } from "../push/index.js";
import type { EventStore } from "../events/index.js";
import type { PushSubscriptionStore } from "../push/index.js";
import type { SettingsStore } from "../settings/index.js";
import { findDue, type Window } from "./due.js";
import { reminderPayload } from "./message.js";
import type { SentLog } from "./sent-log.js";

export const TICK_MS = 60_000;
export const STALE_MS = 15 * 60_000;
export const SENT_KEEP_MS = 3 * 86_400_000;

export interface ReminderDeps {
  events: EventStore;
  settings: SettingsStore;
  subscriptions: PushSubscriptionStore;
  sentLog: SentLog;
  push: PushService;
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
      const sends: Promise<unknown>[] = [];
      for (const userId of deps.subscriptions.userIds()) {
        const { timeZone } = deps.settings.get(userId);
        for (const { occurrence, dueAt } of findDue(deps.events, userId, timeZone, window, deps.log)) {
          if (!deps.sentLog.claim(occurrence.eventId, occurrence.start, to)) continue;
          sends.push(deps.push.sendToUser(userId, reminderPayload(occurrence, dueAt, timeZone, deps.webBase)));
        }
      }
      await Promise.all(sends);
      lastTo = to;
      deps.sentLog.prune(to - SENT_KEEP_MS);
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
