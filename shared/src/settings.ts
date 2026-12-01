import { z } from "zod";
import { isIanaZone } from "./time.js";

export const settingsSchema = z.object({
  timeZone: z.string(),
});
export type Settings = z.infer<typeof settingsSchema>;

export const timeZoneSchema = z
  .string({ error: "must be a time zone such as Europe/Bucharest" })
  .trim()
  .refine(isIanaZone, { message: "must be an IANA time zone such as Europe/Bucharest" });

export const settingsPatchSchema = z.strictObject({
  timeZone: timeZoneSchema.optional(),
});
export type SettingsPatch = z.infer<typeof settingsPatchSchema>;
