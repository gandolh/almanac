import type { Notification } from "@almanac/shared";
import { useLayoutEffect, useRef } from "react";
import { buttonClass } from "../components/Button";
import { CloseIcon } from "../components/icons";
import { ICON_BUTTON_SMALL } from "../components/looks";
import { cn } from "../lib/cn";
import { relativeTime } from "./relative-time";

export const EMPTY_TEXT = "No notifications yet. Reminders you set on events show up here.";
export const LOAD_FAILED_TEXT = "Your notifications couldn't be loaded.";

const TEXT_BUTTON = buttonClass({ variant: "danger", size: "compact" }, "px-2.5 text-accent-ink");

export interface NotificationListProps {
  titleId: string;
  items: readonly Notification[];
  unread: number;
  state: "loading" | "failed" | "ready";
  timeZone: string;
  now: number;
  phone?: boolean;
  onOpen: (item: Notification) => void;
  onRemove: (id: number) => void;
  onMarkAllRead: () => void;
  onClearAll: () => void;
  onRetry: () => void;
}

export function badgeText(unread: number): string {
  return unread > 99 ? "99+" : String(unread);
}

export function bellLabel(unread: number): string {
  return unread > 0 ? `Notifications, ${unread} unread` : "Notifications";
}

export function NotificationList({
  titleId,
  items,
  unread,
  state,
  timeZone,
  now,
  phone = false,
  onOpen,
  onRemove,
  onMarkAllRead,
  onClearAll,
  onRetry,
}: NotificationListProps) {
  const panel = useRef<HTMLDivElement>(null);
  const focusAt = useRef<number | null>(null);

  useLayoutEffect(() => {
    const index = focusAt.current;
    if (index === null) return;
    focusAt.current = null;
    const rows = panel.current?.querySelectorAll<HTMLElement>("[data-notification]") ?? [];
    (rows[Math.min(index, rows.length - 1)] ?? panel.current)?.focus();
  }, [items]);

  const remove = (id: number, index: number) => {
    focusAt.current = index;
    onRemove(id);
  };

  return (
    <div
      ref={panel}
      className={cn("flex min-h-0 flex-col focus:outline-none", !phone && "max-h-[70vh]")}
      tabIndex={-1}
      data-autofocus=""
    >
      <div
        className={cn(
          "flex flex-none flex-wrap items-center gap-x-1 gap-y-1 border-b border-divider pb-2",
          phone ? "pt-1" : "pt-3 pr-2 pl-4",
        )}
      >
        <h2 id={titleId} className="mr-auto text-heading leading-tight font-semibold text-ink">
          Notifications
        </h2>
        <button type="button" className={TEXT_BUTTON} disabled={unread === 0} onClick={onMarkAllRead}>
          Mark all as read
        </button>
        <button type="button" className={TEXT_BUTTON} disabled={items.length === 0} onClick={onClearAll}>
          Clear all
        </button>
      </div>
      {items.length === 0 ? (
        <div className={cn("flex flex-col items-start gap-3 py-6 text-body leading-body text-ink-2", !phone && "px-4")}>
          {state === "failed" ? (
            <>
              <p>{LOAD_FAILED_TEXT}</p>
              <button type="button" className={buttonClass({ size: "compact" })} onClick={onRetry}>
                Try again
              </button>
            </>
          ) : (
            <p>{state === "loading" ? "Loading…" : EMPTY_TEXT}</p>
          )}
        </div>
      ) : (
        <ul className={cn("min-h-0 flex-1 overflow-y-auto overscroll-contain", phone && "-mx-5")}>
          {items.map((item, index) => (
            <li
              key={item.id}
              className={cn(
                "flex items-start border-b border-divider last:border-b-0",
                !item.read && "bg-accent-tint-soft",
              )}
              data-read={item.read || undefined}
            >
              <button
                type="button"
                className={cn(
                  "flex min-w-0 flex-1 items-start gap-3 py-3 pr-1 text-left hover:bg-hover focus-visible:-outline-offset-2",
                  phone ? "pl-5" : "pl-4",
                )}
                data-notification=""
                onClick={() => onOpen(item)}
              >
                <span
                  className={cn("mt-1.5 size-2 flex-none rounded-pill", !item.read && "bg-accent")}
                  aria-hidden="true"
                />
                <span className="grid min-w-0 flex-1 gap-0.5">
                  <span className={cn("text-body leading-tight wrap-anywhere text-ink", !item.read && "font-semibold")}>
                    {!item.read && <span className="sr-only">Unread: </span>}
                    {item.title}
                  </span>
                  {item.body !== "" && (
                    <span className="text-meta leading-tight wrap-anywhere text-ink-2">{item.body}</span>
                  )}
                  <span className="text-small leading-tight text-muted">
                    {relativeTime(item.createdAt, now, timeZone)}
                  </span>
                </span>
              </button>
              <button
                type="button"
                className={cn(ICON_BUTTON_SMALL, "mt-1.5", phone ? "mr-3" : "mr-2")}
                aria-label={`Remove ${item.title}`}
                title="Remove"
                onClick={() => remove(item.id, index)}
              >
                <CloseIcon size={18} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
