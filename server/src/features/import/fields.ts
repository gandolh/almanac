import { createHash } from "node:crypto";
import { addDays, formatInstant, remindersFor } from "@almanac/shared";
import { paramOf, property, subcomponents, textOf, valuesOf, type EventBlock, type JComponent } from "./blocks.js";
import { addSpan, readSpan, readStamp, spanSeconds, type Stamp } from "./values.js";

export function attempt<T>(read: () => T): T | undefined {
  try {
    return read();
  } catch {
    return undefined;
  }
}

export function messageOf(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error);
  return text.length > 120 ? `${text.slice(0, 119)}…` : text;
}

export function clip(value: string, max: number): { text: string; cut: boolean } {
  const trimmed = value.trim();
  if (trimmed.length <= max) return { text: trimmed, cut: false };
  let cut = trimmed.slice(0, max);
  if (/[\uD800-\uDBFF]$/.test(cut)) cut = cut.slice(0, -1);
  return { text: cut.trimEnd(), cut: true };
}

export function keyOf(stamp: Stamp): string {
  return stamp.allDay ? stamp.date : formatInstant(stamp.ms);
}

export type End = { end: string; unknown: string | null } | { problem: string; noLength?: true };

export function endOf(component: JComponent, start: Stamp, displayZone: string): End {
  const endProp = property(component, "dtend");
  const spanProp = property(component, "duration");
  if (endProp) {
    const end = readStamp(endProp, displayZone);
    if (end === undefined) return { problem: "Its end can't be read." };
    if (end.allDay !== start.allDay)
      return { problem: "Its start and its end are of different kinds, a date and a time." };
    if (end.allDay && start.allDay) {
      if (end.date < start.date) return { problem: "It ends before it starts." };
      return { end: end.date === start.date ? addDays(start.date, 1) : end.date, unknown: null };
    }
    if (!end.allDay && !start.allDay) {
      if (end.ms < start.ms) return { problem: "It ends before it starts." };
      if (end.ms === start.ms)
        return { problem: "It ends when it starts, and an event needs a length.", noLength: true };
      return { end: formatInstant(end.ms), unknown: end.unknown };
    }
  }
  if (spanProp) {
    const span = readSpan(valuesOf(spanProp)[0]);
    if (span === undefined || span.negative) return { problem: "Its length can't be read." };
    if (start.allDay) return { end: addDays(start.date, Math.max(1, span.weeks * 7 + span.days)), unknown: null };
    const ms = addSpan(start.ms, start.zone, span);
    if (ms <= start.ms) return { problem: "It ends when it starts, and an event needs a length.", noLength: true };
    return { end: formatInstant(ms), unknown: null };
  }
  if (start.allDay) return { end: addDays(start.date, 1), unknown: null };
  return { problem: "It has no end.", noLength: true };
}

export function reminderOf(component: JComponent, allDay: boolean): number | null {
  for (const alarm of subcomponents(component, "valarm")) {
    const trigger = property(alarm, "trigger");
    if (trigger === undefined || trigger[2] !== "duration") continue;
    if ((paramOf(trigger, "related") ?? "START").toUpperCase() !== "START") return null;
    const span = readSpan(valuesOf(trigger)[0]);
    if (span === undefined) return null;
    const before = 0 - spanSeconds(span);
    if (before % 60 !== 0) return null;
    return remindersFor(allDay).includes(before / 60) ? before / 60 : null;
  }
  return null;
}

export function uidOf(component: JComponent, block: EventBlock): string {
  const uid = textOf(component, "uid").trim();
  if (uid !== "") return uid;
  return `sha256:${createHash("sha256").update(block.lines.join("\n")).digest("hex")}`;
}
