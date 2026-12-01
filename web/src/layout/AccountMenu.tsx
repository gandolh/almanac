import { useEffect, useRef, useState } from "react";
import { useSession } from "../../vendor/ward/ward-auth-react.js";
import { changePassword, signOut, useWardLink, useWardNotice } from "../account/actions";
import { ChangeUsernameDialog } from "../account/ChangeUsername";
import { CalendarFeedDialog } from "../account/CalendarFeed";
import { NotificationsDialog } from "../account/Notifications";
import { THEME_LABELS, ThemeDialog } from "../account/ThemeDialog";
import { TimeZoneDialog } from "../account/TimeZoneDialog";
import { WardLinkDialog, type WardLinkMode } from "../account/WardLinkDialog";
import { AlertIcon } from "../components/Field";
import { Menu, type MenuSection } from "../components/ui/Menu";
import { useSettings } from "../data/settings";
import { cn } from "../lib/cn";
import { useTheme } from "./theme";

const NOTICE_MS = 6000;

const NOTICE_CLASS =
  "absolute top-[calc(100%+8px)] right-0 z-float w-max max-w-[min(300px,calc(100vw-32px))] text-meta leading-tight text-ink data-shown:rounded-control data-shown:bg-surface data-shown:px-3 data-shown:py-2.5 data-shown:shadow-float data-shown:motion-safe:animate-float-in";

export function zoneCity(timeZone: string): string {
  return (timeZone.split("/").at(-1) ?? timeZone).replaceAll("_", " ");
}

export function initialOf(username: string): string {
  return (Array.from(username.trim())[0] ?? "?").toLocaleUpperCase("en");
}

export function AccountMenu() {
  const session = useSession();
  const username = session.status === "signed_in" ? session.user.username : "";
  const ward = useWardLink();
  const { timeZone } = useSettings();
  const theme = useTheme();
  const [zoneOpen, setZoneOpen] = useState(false);
  const [themeOpen, setThemeOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [feedOpen, setFeedOpen] = useState(false);
  const [usernameOpen, setUsernameOpen] = useState(false);
  const [wardMode, setWardMode] = useState<WardLinkMode | null>(null);
  const [notice, setNotice] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const { message: wardMessage, failed: wardFailed, clear: clearWardMessage } = useWardNotice();

  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    if (wardMessage === "") return;
    const wardTimer = setTimeout(clearWardMessage, NOTICE_MS);
    return () => clearTimeout(wardTimer);
  }, [wardMessage, clearWardMessage]);
  const shown = notice || wardMessage;
  const failed = notice !== "" || wardFailed;

  const run = (action: () => Promise<void>) => () => {
    clearTimeout(timer.current);
    setNotice("");
    action().catch((error: unknown) => {
      setNotice(error instanceof Error ? error.message : "That didn't work. Try again.");
      timer.current = setTimeout(() => setNotice(""), NOTICE_MS);
    });
  };

  const sections: MenuSection[] = [
    {
      items: [
        { label: "Change username…", onSelect: () => setUsernameOpen(true) },
        { label: "Change password", onSelect: run(changePassword) },
        ...(ward.available
          ? [
              {
                label: "Sign in with Ward",
                detail: ward.linked ? "Linked" : "Not linked",
                onSelect: () => setWardMode(ward.linked ? "unlink" : "link"),
              },
            ]
          : []),
        { label: "Time zone…", detail: zoneCity(timeZone), onSelect: () => setZoneOpen(true) },
        { label: "Theme…", detail: THEME_LABELS[theme], onSelect: () => setThemeOpen(true) },
        { label: "Notifications", onSelect: () => setNotificationsOpen(true) },
        { label: "Calendar feed…", onSelect: () => setFeedOpen(true) },
      ],
    },
    { items: [{ label: "Sign out", onSelect: run(signOut) }] },
  ];

  return (
    <div className="relative flex flex-none">
      <Menu
        label="Account"
        triggerLabel={username ? `Account: ${username}` : "Account"}
        triggerClassName="flex size-touch items-center justify-center rounded-pill bg-transparent p-0 transition-[background-color] duration-(--duration-fast) ease-out hover:bg-hover aria-expanded:bg-hover"
        align="end"
        trigger={
          <span
            className="flex size-account-disc items-center justify-center rounded-pill bg-accent-tint text-meta leading-none font-semibold text-accent-ink select-none"
            aria-hidden="true"
          >
            {initialOf(username)}
          </span>
        }
        sections={sections}
      />
      <p
        className={cn(
          NOTICE_CLASS,
          failed && "data-shown:flex data-shown:items-start data-shown:gap-2 data-shown:font-semibold",
        )}
        role="status"
        data-shown={shown !== "" || undefined}
      >
        {failed && shown !== "" && <AlertIcon size={16} />}
        {shown}
      </p>
      <TimeZoneDialog open={zoneOpen} onClose={() => setZoneOpen(false)} />
      <ThemeDialog open={themeOpen} onClose={() => setThemeOpen(false)} />
      <NotificationsDialog open={notificationsOpen} onClose={() => setNotificationsOpen(false)} />
      <CalendarFeedDialog open={feedOpen} onClose={() => setFeedOpen(false)} />
      {usernameOpen && <ChangeUsernameDialog onClose={() => setUsernameOpen(false)} />}
      {wardMode !== null && (
        <WardLinkDialog
          mode={wardMode}
          onClose={() => setWardMode(null)}
          onSetPassword={() => {
            setWardMode(null);
            run(changePassword)();
          }}
        />
      )}
    </div>
  );
}
