import { z } from "zod";

export const PUSH_ENDPOINT_MAX_LENGTH = 2048;

export const PUSH_SUBSCRIPTIONS_PER_USER = 5;

const IPV4_HOST = /^\d{1,3}(\.\d{1,3}){3}$/;

export function isPushEndpoint(value: string): boolean {
  if (value.length > PUSH_ENDPOINT_MAX_LENGTH || !URL.canParse(value)) return false;
  const url = new URL(value);
  if (url.protocol !== "https:" || url.username !== "" || url.password !== "") return false;
  const host = url.hostname.toLowerCase().replace(/\.+$/, "");
  if (host.startsWith("[") || IPV4_HOST.test(host) || !host.includes(".")) return false;
  return (
    host !== "localhost" && !host.endsWith(".localhost") && !host.endsWith(".local") && !host.endsWith(".internal")
  );
}

const endpointSchema = z
  .string({ error: "a push subscription needs an endpoint" })
  .refine(isPushEndpoint, { message: "must be a push service's https URL" });

const base64url = /^[A-Za-z0-9_-]+={0,2}$/;
const keysSchema = z.object(
  {
    p256dh: z
      .string()
      .regex(base64url, { message: "must be base64url" })
      .refine((value) => value.replace(/=+$/, "").length === 87, { message: "must be a 65-byte P-256 key" }),
    auth: z
      .string()
      .regex(base64url, { message: "must be base64url" })
      .refine((value) => value.replace(/=+$/, "").length >= 22 && value.length <= 64, {
        message: "must be 16 bytes or more",
      }),
  },
  { error: "a push subscription needs keys.p256dh and keys.auth" },
);

export const pushKeySchema = z.object({ publicKey: z.string().min(1) });
export type PushKey = z.infer<typeof pushKeySchema>;

export const pushSubscriptionInputSchema = z.object({
  endpoint: endpointSchema,
  expirationTime: z.number().nullable().optional(),
  keys: keysSchema,
});
export type PushSubscriptionInput = z.infer<typeof pushSubscriptionInputSchema>;

export const pushSubscriptionDeleteSchema = z.object({ endpoint: endpointSchema });
export type PushSubscriptionDelete = z.infer<typeof pushSubscriptionDeleteSchema>;

export const pushTestResultSchema = z.object({ sent: z.number().int().min(0) });
export type PushTestResult = z.infer<typeof pushTestResultSchema>;

export const PUSH_TEST_TITLE = "Almanac notifications are on";

export const pushPayloadSchema = z.object({
  title: z.string().min(1),
  body: z.string(),
  url: z.string().startsWith("/"),
  tag: z.string().min(1),
});
export type PushPayload = z.infer<typeof pushPayloadSchema>;
