import type { Notification } from "@almanac/shared";
import { useEffect, useId, useState } from "react";
import { BellIcon } from "../components/icons";
import { ICON_BUTTON } from "../components/looks";
import { Popover } from "../components/ui/Popover";
import { Sheet } from "../components/ui/Sheet";
import { showToast } from "../components/ui/Toast";
import { useIsDesktop } from "../components/viewport";
import { useSettings } from "../data/settings";
import { matchRoute, navigate } from "../router";
import { NotificationList, badgeText, bellLabel } from "./NotificationList";
import { useNotificationPoll, useNotifications } from "./store";

const CLOCK_MS = 30_000;

function reportFailure(error: unknown): void {
  showToast(error instanceof Error ? error.message : "That didn't work. Try again.", { type: "error" });
}

function goTo(url: string): void {
  const route = matchRoute(new URL(url, window.location.origin).pathname);
  if (route) navigate(route);
  else window.location.assign(url);
}

export function NotificationBell() {
  useNotificationPoll();
  const notifications = useNotifications();
  const { timeZone } = useSettings();
  const desktop = useIsDesktop();
  const titleId = useId();
  const [button, setButton] = useState<HTMLButtonElement | null>(null);
  const [open, setOpen] = useState(false);
  const [now, setNow] = useState(Date.now);
  const { items, unread, status } = notifications;

  useEffect(() => {
    if (!open) return;
    const timer = setInterval(() => setNow(Date.now()), CLOCK_MS);
    return () => clearInterval(timer);
  }, [open]);

  const close = () => {
    setOpen(false);
    requestAnimationFrame(() => {
      const active = document.activeElement;
      if (active === null || active === document.body) button?.focus();
    });
  };

  const openItem = (item: Notification) => {
    notifications.markRead(item.id).catch(reportFailure);
    close();
    goTo(item.url);
  };

  const list = (
    <NotificationList
      titleId={titleId}
      items={items}
      unread={unread}
      state={status === "error" ? "failed" : status === "loading" ? "loading" : "ready"}
      timeZone={timeZone}
      now={now}
      phone={!desktop}
      onOpen={openItem}
      onRemove={(id) => void notifications.remove(id).catch(reportFailure)}
      onMarkAllRead={() => void notifications.markAllRead().catch(reportFailure)}
      onClearAll={() => void notifications.clear().catch(reportFailure)}
      onRetry={() => void notifications.refresh()}
    />
  );

  return (
    <>
      <button
        ref={setButton}
        type="button"
        className={ICON_BUTTON}
        aria-label={bellLabel(unread)}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => {
          setNow(Date.now());
          setOpen((was) => !was);
        }}
      >
        <BellIcon />
        {unread > 0 && (
          <span
            className="absolute top-0.5 right-0 flex h-[18px] min-w-[18px] items-center justify-center rounded-pill bg-accent px-1 font-num text-mini leading-none font-bold text-on-accent tabular-nums"
            aria-hidden="true"
            data-badge=""
          >
            {badgeText(unread)}
          </span>
        )}
      </button>
      {open &&
        button !== null &&
        (desktop ? (
          <Popover
            anchor={button}
            onClose={close}
            labelledBy={titleId}
            className="flex max-h-[70vh] w-[360px] max-w-[calc(100vw-16px)] flex-col overflow-hidden"
          >
            {list}
          </Popover>
        ) : (
          <Sheet onClose={close} labelledBy={titleId}>
            {list}
          </Sheet>
        ))}
    </>
  );
}
