import { CALENDAR_NAME_MAX } from "@almanac/shared";
import { clip } from "../import/index.js";

const CALENDAR_NAME = /^X-WR-CALNAME(?:;[^:\r\n]*)?:(.*(?:\r?\n[ \t].*)*)/im;

export function calendarNameOf(text: string): string | null {
  const found = CALENDAR_NAME.exec(text);
  if (!found) return null;
  const value = (found[1] ?? "")
    .replace(/\r?\n[ \t]/g, "")
    .replace(/\\([\\;,nN])/g, (_, escaped: string) => (escaped === "n" || escaped === "N" ? " " : escaped));
  return clip(value, CALENDAR_NAME_MAX).text || null;
}
