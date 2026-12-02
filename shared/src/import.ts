import { z } from "zod";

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
