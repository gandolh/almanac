import type { Occurrence } from "@almanac/shared";
import type { FormSeed } from "./editor-state";

export interface CreateInit {
  start?: string;
  end?: string;
  allDay?: boolean;
}

export interface QuickCreateInit {
  start: string;
  end: string;
  allDay: boolean;
  anchor: Element | DOMRect;
}

export type Session =
  | { kind: "quick"; key: number; init: QuickCreateInit }
  | { kind: "create"; key: number; seed: FormSeed }
  | { kind: "edit"; key: number; occurrence: Occurrence };

export function quickSession(current: Session | null, init: QuickCreateInit, key: number): Session {
  if (current?.kind === "quick" && sameSpan(current.init, init)) return { ...current, init };
  return { kind: "quick", key, init };
}

function sameSpan(a: QuickCreateInit, b: QuickCreateInit): boolean {
  return a.start === b.start && a.end === b.end && a.allDay === b.allDay;
}

export type CloseReason = "saved" | "more options" | "dismissed";

export function releasesSelection(reason: CloseReason): boolean {
  return reason !== "dismissed";
}
