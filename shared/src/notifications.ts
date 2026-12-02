import { z } from "zod";

export const NOTIFICATION_KINDS = ["reminder"] as const;
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

export const NOTIFICATIONS_LISTED = 50;
export const NOTIFICATIONS_KEPT_PER_USER = 200;
export const NOTIFICATION_KEEP_DAYS = 30;

export const notificationSchema = z.object({
  id: z.number().int().positive(),
  kind: z.enum(NOTIFICATION_KINDS),
  title: z.string(),
  body: z.string(),
  url: z.string(),
  createdAt: z.string(),
  read: z.boolean(),
});
export type Notification = z.infer<typeof notificationSchema>;

export const notificationListSchema = z.object({
  items: z.array(notificationSchema),
  unread: z.number().int().min(0),
});
export type NotificationList = z.infer<typeof notificationListSchema>;

export const notificationReadSchema = z.union(
  [
    z.strictObject({
      ids: z
        .array(z.number().int().positive(), { error: "ids must be a list of notification ids" })
        .min(1, { message: "name at least one notification" })
        .max(NOTIFICATIONS_KEPT_PER_USER, { message: `name at most ${NOTIFICATIONS_KEPT_PER_USER} notifications` }),
    }),
    z.strictObject({ all: z.literal(true) }),
  ],
  { error: "send { ids: [...] } or { all: true }" },
);
export type NotificationRead = z.infer<typeof notificationReadSchema>;
