import webpush from "web-push";
import type { VapidKeys } from "../../config.js";
import {
  webPushSender as librarySender,
  type SendNotification,
  type SendPush,
} from "../../../vendor/push/push-server.js";

export { PUSH_TIMEOUT_MS, type SendPush } from "../../../vendor/push/push-server.js";

export const PUSH_TTL_SECONDS = 60 * 60;

export function webPushSender(
  vapid: VapidKeys,
  sendNotification: SendNotification = webpush.sendNotification,
): SendPush {
  return librarySender(vapid, { sendNotification, ttlSeconds: PUSH_TTL_SECONDS, urgency: "high" });
}
