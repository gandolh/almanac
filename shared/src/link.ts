import { z } from "zod";
import { calendarColorSchema } from "./calendar.js";
import { dateSchema } from "./time.js";

export const LINKS_MAX = 10;
export const LINK_MAX_EVENTS = 10_000;
export const LINK_MAX_BYTES = 20 * 1024 * 1024;
export const LINK_FETCH_TIMEOUT_MS = 30_000;
export const LINK_SYNC_INTERVAL_MS = 15 * 60_000;
export const LINK_SYNC_NOW_GAP_MS = 60_000;
export const LINK_MONTHS_BACK = 12;
export const LINK_MONTHS_AHEAD = 24;
export const LINK_DEFAULT_NAME = "Google Calendar";

export const LINK_KINDS = ["private", "public"] as const;
export const linkKindSchema = z.enum(LINK_KINDS);
export type LinkKind = z.infer<typeof linkKindSchema>;

export const LINK_ERRORS = ["not_found", "refused", "unavailable", "not_calendar", "too_large", "too_many"] as const;
export const linkErrorSchema = z.enum(LINK_ERRORS);
export type LinkErrorCode = z.infer<typeof linkErrorSchema>;

export const LINK_ERROR_MESSAGES: Record<LinkErrorCode, string> = {
  not_found: "Google Calendar no longer answers this address. If you pressed Reset, paste the new one.",
  refused: "Google Calendar refused this address.",
  unavailable: "Google Calendar didn't answer. Almanac tries again in 15 minutes.",
  not_calendar: "This address didn't return a calendar.",
  too_large: "The calendar is larger than 20 MB, more than Almanac reads.",
  too_many: "The calendar has more than 10,000 events in the three years Almanac shows.",
};

export const NOT_A_GOOGLE_ADDRESS =
  "This isn't a Google Calendar address. Copy the Secret address in iCal format from the calendar's settings in Google Calendar.";
export const LINKED_ALREADY = "This calendar is linked already.";
export const TOO_MANY_LINKS = `Almanac links up to ${LINKS_MAX} calendars.`;
export const LINKED_READ_ONLY = "This calendar shows a Google calendar. Change its events in Google Calendar.";
export const SYNCED_JUST_NOW = "Almanac checked this calendar less than a minute ago. Try again in a minute.";

export const linkSchema = z.object({
  calendarId: z.number().int().positive(),
  name: z.string(),
  color: calendarColorSchema,
  kind: linkKindSchema,
  eventCount: z.number().int().min(0),
  lastSyncedAt: z.iso.datetime().nullable(),
  lastError: linkErrorSchema.nullable(),
  lastErrorAt: z.iso.datetime().nullable(),
  window: z.object({ from: dateSchema, to: dateSchema }),
});
export type Link = z.infer<typeof linkSchema>;

export const linkListSchema = z.object({ links: z.array(linkSchema) });
export type LinkList = z.infer<typeof linkListSchema>;

const addressSchema = z.string({ error: "must be the calendar's secret address" }).trim();

export const linkCreateSchema = z.strictObject({
  url: addressSchema,
  color: calendarColorSchema.optional(),
});
export type LinkCreate = z.infer<typeof linkCreateSchema>;

export const linkAddressSchema = z.strictObject({ url: addressSchema });
export type LinkAddress = z.infer<typeof linkAddressSchema>;
