import { z } from "zod";

export const CALENDAR_COLORS = {
  blue: "#4285F4",
  teal: "#009688",
  green: "#33B679",
  olive: "#7CB342",
  yellow: "#F6BF26",
  orange: "#F4511E",
  red: "#D50000",
  pink: "#E67C73",
  purple: "#8E24AA",
  graphite: "#616161",
} as const;

export type CalendarColor = keyof typeof CALENDAR_COLORS;

export const CALENDAR_COLOR_KEYS = Object.keys(CALENDAR_COLORS) as [CalendarColor, ...CalendarColor[]];

export const calendarColorSchema = z.enum(CALENDAR_COLOR_KEYS, {
  message: `must be one of ${CALENDAR_COLOR_KEYS.join(", ")}`,
});

export const DEFAULT_CALENDAR_NAME = "Personal";
export const DEFAULT_CALENDAR_COLOR: CalendarColor = "blue";

export function nextCalendarColor(used: readonly string[]): CalendarColor {
  return CALENDAR_COLOR_KEYS.find((key) => !used.includes(key)) ?? DEFAULT_CALENDAR_COLOR;
}

export const CALENDAR_NAME_MAX = 60;

export const calendarSchema = z.object({
  id: z.number().int().positive(),
  name: z.string(),
  color: calendarColorSchema,
  visible: z.boolean(),
  position: z.number().int(),
  linked: z.boolean(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type Calendar = z.infer<typeof calendarSchema>;

export const calendarListSchema = z.object({ calendars: z.array(calendarSchema) });
export type CalendarList = z.infer<typeof calendarListSchema>;

export const calendarNameSchema = z
  .string({ error: "a calendar needs a name" })
  .trim()
  .min(1, { message: "a calendar needs a name" })
  .max(CALENDAR_NAME_MAX, { message: `must be at most ${CALENDAR_NAME_MAX} characters` });

export const calendarCreateSchema = z.strictObject({
  name: calendarNameSchema,
  color: calendarColorSchema.optional(),
  visible: z.boolean().optional(),
});
export type CalendarCreate = z.infer<typeof calendarCreateSchema>;

export const calendarPatchSchema = z.strictObject({
  name: calendarNameSchema.optional(),
  color: calendarColorSchema.optional(),
  visible: z.boolean().optional(),
});
export type CalendarPatch = z.infer<typeof calendarPatchSchema>;
