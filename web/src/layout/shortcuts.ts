import { useEffect, useRef } from "react";
import type { View } from "../dates";
import type { CommandName } from "./commands";

export type Shortcut =
  | { kind: "today" }
  | { kind: "view"; view: View }
  | { kind: "step"; by: 1 | -1 }
  | { kind: "command"; name: CommandName };

const KEYS: Readonly<Record<string, Shortcut>> = {
  t: { kind: "today" },
  d: { kind: "view", view: "day" },
  w: { kind: "view", view: "week" },
  m: { kind: "view", view: "month" },
  y: { kind: "view", view: "year" },
  j: { kind: "step", by: 1 },
  n: { kind: "step", by: 1 },
  ArrowRight: { kind: "step", by: 1 },
  k: { kind: "step", by: -1 },
  p: { kind: "step", by: -1 },
  ArrowLeft: { kind: "step", by: -1 },
  c: { kind: "command", name: "create" },
  "/": { kind: "command", name: "focusSearch" },
};

export interface KeyPress {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  defaultPrevented?: boolean;
  isComposing?: boolean;
  target: EventTarget | null;
}

interface TargetLike {
  tagName?: string;
  isContentEditable?: boolean;
  type?: string;
  closest?: (selector: string) => unknown;
}

export function isTypingTarget(target: EventTarget | null): boolean {
  const element = target as TargetLike | null;
  if (element === null || typeof element !== "object") return false;
  const tag = element.tagName?.toUpperCase();
  if (tag === "TEXTAREA" || tag === "SELECT") return true;
  if (tag === "INPUT") return TEXT_INPUT_TYPES.has((element.type ?? "text").toLowerCase());
  if (element.isContentEditable) return true;
  return typeof element.closest === "function" && element.closest(OWN_KEYS) !== null;
}

const TEXT_INPUT_TYPES: ReadonlySet<string> = new Set([
  "text",
  "search",
  "email",
  "url",
  "tel",
  "password",
  "number",
  "date",
  "time",
  "datetime-local",
  "month",
  "week",
]);

const OWN_KEYS =
  '[role="menu"], [role="listbox"], [role="combobox"], [role="slider"], [role="textbox"], [contenteditable=""], [contenteditable="true"]';

const OVERLAY_SELECTOR =
  'dialog[open], :is([aria-modal="true"], [role="dialog"], [role="alertdialog"], [role="menu"]):not([data-ending-style])';

export function shortcutFor(press: KeyPress, overlayOpen: boolean): Shortcut | null {
  if (press.defaultPrevented || press.isComposing || overlayOpen) return null;
  if (press.ctrlKey || press.metaKey || press.altKey) return null;
  if (press.shiftKey && press.key !== "/") return null;
  if (isTypingTarget(press.target)) return null;
  const key = press.key.length === 1 ? press.key.toLowerCase() : press.key;
  return KEYS[key] ?? null;
}

export function useShortcuts(onShortcut: (shortcut: Shortcut) => void): void {
  const handler = useRef(onShortcut);
  useEffect(() => {
    handler.current = onShortcut;
  });
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const shortcut = shortcutFor(event, document.querySelector(OVERLAY_SELECTOR) !== null);
      if (shortcut === null) return;
      event.preventDefault();
      handler.current(shortcut);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}
