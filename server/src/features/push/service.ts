import type { PushPayload } from "@almanac/shared";
import type { FastifyBaseLogger } from "fastify";
import type { VapidKeys } from "../../config.js";
import type { PushSubscriptionStore, StoredPushSubscription } from "./store.js";
import { deliverPush, pushServiceOf } from "../../../vendor/push/push-server.js";
import { webPushSender, type SendPush } from "./sender.js";

export interface PushService {
  readonly publicKey: string;
  sendToUser(userId: string, payload: PushPayload): Promise<{ sent: number }>;
}

export interface PushServiceDeps {
  vapid: VapidKeys;
  subscriptions: PushSubscriptionStore;
  log: Pick<FastifyBaseLogger, "info" | "warn">;
  send?: SendPush;
}

export function createPushService({
  vapid,
  subscriptions,
  log,
  send = webPushSender(vapid),
}: PushServiceDeps): PushService {
  async function deliver(userId: string, sub: StoredPushSubscription, payload: string): Promise<boolean> {
    const details = { userId, pushService: pushServiceOf(sub.endpoint) };
    const target = { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } };
    const outcome = await deliverPush(send, target, payload);
    if (outcome.kind === "gone") {
      subscriptions.forget(sub.endpoint);
      log.info({ ...details, statusCode: outcome.statusCode }, "push subscription expired; deleted");
      return false;
    }
    if (outcome.kind === "failed") {
      log.warn({ ...details, statusCode: outcome.statusCode, reason: outcome.reason }, "push not delivered");
      return false;
    }
    subscriptions.markDelivered(sub.endpoint);
    return true;
  }

  return {
    publicKey: vapid.publicKey,
    async sendToUser(userId, payload) {
      const body = JSON.stringify(payload);
      const results = await Promise.all(subscriptions.list(userId).map((sub) => deliver(userId, sub, body)));
      return { sent: results.filter(Boolean).length };
    },
  };
}
