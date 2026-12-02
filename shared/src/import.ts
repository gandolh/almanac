import { z } from "zod";
import { calendarNameSchema } from "./calendar.js";

export const IMPORT_MAX_BYTES = 5 * 1024 * 1024;
export const IMPORT_MAX_EVENTS = 2000;

export const IMPORT_CHANGES = ["repeat_dropped", "time_zone_assumed", "clipped"] as const;
export const IMPORT_SKIPS = ["no_start", "malformed", "no_series"] as const;

export const importReasonSchema = z.enum([...IMPORT_CHANGES, ...IMPORT_SKIPS]);
export type ImportReason = z.infer<typeof importReasonSchema>;

export function isSkip(reason: ImportReason): boolean {
  return (IMPORT_SKIPS as readonly string[]).includes(reason);
}

export const importNoteSchema = z.object({
  title: z.string(),
  start: z.string().nullable(),
  reason: importReasonSchema,
  detail: z.string(),
});
export type ImportNote = z.infer<typeof importNoteSchema>;

const calendarIdSchema = z
  .number({ error: "must be a calendar id" })
  .int()
  .positive({ message: "must be a calendar id" });

export const importRequestSchema = z
  .strictObject({
    calendarId: calendarIdSchema.optional(),
    newCalendarName: calendarNameSchema.optional(),
    ics: z.string({ error: "must be the file's text" }),
    dryRun: z.boolean({ error: "must be true to review, or false to import" }),
  })
  .superRefine((value, ctx) => {
    if ((value.calendarId === undefined) === (value.newCalendarName === undefined)) {
      ctx.addIssue({ code: "custom", path: ["calendarId"], message: "give either a calendarId or a newCalendarName" });
    }
  });
export type ImportRequest = z.infer<typeof importRequestSchema>;

export const importResultSchema = z.object({
  dryRun: z.boolean(),
  calendar: z.object({ id: z.number().int().positive().nullable(), name: z.string() }),
  events: z.object({
    oneOffs: z.number().int().min(0),
    series: z.number().int().min(0),
    exceptions: z.number().int().min(0),
  }),
  alreadyImported: z.number().int().min(0),
  skipped: z.number().int().min(0),
  notes: z.array(importNoteSchema),
});
export type ImportResult = z.infer<typeof importResultSchema>;
