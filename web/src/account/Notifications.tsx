import { useEffect, useId, useState } from "react";
import { isApiError } from "../api";
import { Button } from "../components/Button";
import { Switch } from "../components/ui/Switch";
import { sendTestPush } from "../push/push-api";
import { isIos, readEnvironment } from "../push/subscription";
import { disablePush, enablePush, readPushState, type PushState } from "../../vendor/push/push.js";
import { push } from "./actions";

export type NotificationsView =
  | { kind: "loading" }
  | { kind: "ios-home-screen" }
  | { kind: "ios-update" }
  | { kind: "unsupported" }
  | { kind: "server-off" }
  | { kind: "check-failed" }
  | { kind: "ready"; on: boolean; blocked: boolean; ios: boolean };

export const MESSAGES = {
  loading: "Checking this browser…",
  "ios-home-screen":
    "On an iPhone, notifications work only in Almanac on the Home Screen. In Safari, tap Share, then Add to Home Screen, open Almanac from its new icon and turn this on there.",
  "ios-update": "Notifications need iOS 16.4 or later. Update the iPhone, then turn this on.",
  unsupported: "This browser can't show notifications from Almanac.",
  "server-off": "Notifications aren't set up on this server.",
  "check-failed": "Couldn't check notifications. Try again.",
  on: "On in this browser. Almanac can notify you here even when it's closed.",
  off: "Off in this browser.",
} as const;

export function blockedHelp(ios: boolean): string {
  return ios
    ? "Notifications are blocked for Almanac. Allow them in the iPhone's Settings, Notifications, Almanac, then come back here."
    : "Notifications are blocked for Almanac in this browser. Allow them in the site's settings (on a computer, the icon at the left of the address bar; on Android, Chrome's menu, Settings, Site settings, Notifications), then come back here.";
}

export interface NotificationsPanelProps {
  view: NotificationsView;
  busy?: boolean;
  error?: string | null;
  note?: string | null;
  onToggle?: (on: boolean) => void;
  onTest?: () => void;
  onRetry?: () => void;
}

export function NotificationsPanel({
  view,
  busy = false,
  error = null,
  note = null,
  onToggle,
  onTest,
  onRetry,
}: NotificationsPanelProps) {
  const id = useId();
  const labelId = `${id}-label`;
  const stateId = `${id}-state`;
  return (
    <div className="flex flex-col gap-4" aria-busy={view.kind === "loading" || busy}>
      {view.kind === "ready" ? (
        <>
          <div className="flex min-h-(--size-touch) items-center justify-between gap-4">
            <span className="grid min-w-0 gap-0.5">
              <span className="text-body font-medium text-ink" id={labelId}>
                Notifications in this browser
              </span>
              <span className="text-meta leading-body text-ink-2" id={stateId}>
                {view.blocked ? "Blocked in this browser." : view.on ? MESSAGES.on : MESSAGES.off}
              </span>
            </span>
            <Switch
              checked={view.on}
              aria-labelledby={labelId}
              aria-describedby={stateId}
              disabled={busy || view.blocked}
              onCheckedChange={(checked) => onToggle?.(checked)}
              data-autofocus=""
            />
          </div>
          {view.blocked && (
            <p className="rounded-control bg-accent-tint-soft p-3 text-meta leading-body text-ink">
              {blockedHelp(view.ios)}
            </p>
          )}
          {view.on && (
            <div className="flex">
              <Button onClick={onTest} disabled={busy}>
                Send a test
              </Button>
            </div>
          )}
        </>
      ) : view.kind === "ios-home-screen" || view.kind === "ios-update" ? (
        <p className="rounded-control bg-accent-tint-soft p-3 text-meta leading-body text-ink">{MESSAGES[view.kind]}</p>
      ) : (
        <p className="text-meta leading-body text-ink-2">{MESSAGES[view.kind]}</p>
      )}
      {view.kind === "check-failed" && (
        <div className="flex">
          <Button onClick={onRetry}>Try again</Button>
        </div>
      )}
      {note && (
        <p className="text-meta leading-body text-ink-2" role="status">
          {note}
        </p>
      )}
      {error && (
        <p className="text-small font-semibold text-ink" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

async function loadView(): Promise<NotificationsView> {
  let state: PushState;
  try {
    state = await readPushState(push);
  } catch (error) {
    if (isApiError(error, "not_found")) return { kind: "server-off" };
    throw error;
  }
  if (state === "ios-home-screen" || state === "ios-update" || state === "unsupported") return { kind: state };
  const on = state === "on" || state === "on-unsaved";
  return { kind: "ready", on, blocked: state === "blocked", ios: isIos(readEnvironment()) };
}

function failureMessage(error: unknown, action: "on" | "off" | "test"): string {
  if (isApiError(error, "network")) return error.message;
  if (error instanceof DOMException && action !== "off")
    return "This browser couldn't set up notifications. Try again later.";
  if (action === "test") return "Couldn't send the test. Try again.";
  return action === "on" ? "Couldn't turn notifications on. Try again." : "Couldn't turn notifications off. Try again.";
}

export function Notifications() {
  const [view, setView] = useState<NotificationsView>({ kind: "loading" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    const check = () => {
      loadView().then(
        (next) => {
          if (live) setView(next);
        },
        (failure: unknown) => {
          if (live && !isApiError(failure, "signed_out")) {
            setView((current) => (current.kind === "ready" ? current : { kind: "check-failed" }));
          }
        },
      );
    };
    check();
    const onVisible = () => {
      if (document.visibilityState === "visible") check();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      live = false;
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [attempt]);

  const start = () => {
    setBusy(true);
    setError(null);
    setNote(null);
  };

  if (view.kind !== "ready") {
    return (
      <NotificationsPanel
        view={view}
        onRetry={() => {
          setView({ kind: "loading" });
          setAttempt((n) => n + 1);
        }}
      />
    );
  }

  const turnOn = async () => {
    start();
    try {
      const result = await enablePush(push);
      if (result === "no-worker") {
        setView({ kind: "unsupported" });
        return;
      }
      setView({ ...view, on: result === "on", blocked: result === "blocked" });
      if (result === "dismissed")
        setNote("Almanac needs your permission to notify you. Turn this on again to be asked.");
    } catch (failure) {
      if (!isApiError(failure, "signed_out")) setError(failureMessage(failure, "on"));
    } finally {
      setBusy(false);
    }
  };

  const turnOff = async () => {
    start();
    try {
      await disablePush(push);
      setView({ ...view, on: false });
    } catch (failure) {
      if (!isApiError(failure, "signed_out")) setError(failureMessage(failure, "off"));
    } finally {
      setBusy(false);
    }
  };

  const test = async () => {
    start();
    try {
      const { sent } = await sendTestPush();
      if (sent > 0) setNote("Sent. It should show in a moment.");
      else setError("The test didn't reach this browser. Turn notifications off and on again, then try again.");
    } catch (failure) {
      if (!isApiError(failure, "signed_out")) setError(failureMessage(failure, "test"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <NotificationsPanel
      view={view}
      busy={busy}
      error={error}
      note={note}
      onToggle={(on) => void (on ? turnOn() : turnOff())}
      onTest={() => void test()}
    />
  );
}
