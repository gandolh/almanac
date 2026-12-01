import { pushKeySchema, pushTestResultSchema, type PushSubscriptionInput, type PushTestResult } from "@almanac/shared";
import { apiRequest, type RequestOptions } from "../api";

export async function getPushKey(): Promise<string> {
  return (await apiRequest("/api/push/key", { schema: pushKeySchema })).publicKey;
}

export function savePushSubscription(body: PushSubscriptionInput): Promise<void> {
  return apiRequest("/api/push/subscriptions", { method: "PUT", body });
}

export function deletePushSubscription(endpoint: string, options: Pick<RequestOptions, "signal"> = {}): Promise<void> {
  return apiRequest("/api/push/subscriptions", { method: "DELETE", body: { endpoint }, signal: options.signal });
}

export function sendTestPush(): Promise<PushTestResult> {
  return apiRequest("/api/push/test", { method: "POST", schema: pushTestResultSchema });
}
