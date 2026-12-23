import { useEffect, useRef, useState } from "react";
import { useSession } from "../../vendor/ward/ward-auth-react.js";
import { signOut, SignOutError } from "../account/actions";
import { AlertIcon } from "../components/Field";
import { Menu, type MenuSection } from "../components/ui/Menu";
import { cn } from "../lib/cn";
import { navigate, SETTINGS } from "../router";

const NOTICE_MS = 6000;
const PUSH_OFF = "Notifications are off in this browser now.";

const NOTICE_CLASS =
  "absolute top-[calc(100%+8px)] right-0 z-float w-max max-w-[min(300px,calc(100vw-32px))] text-meta leading-tight text-ink data-shown:rounded-control data-shown:bg-surface data-shown:px-3 data-shown:py-2.5 data-shown:shadow-float data-shown:motion-safe:animate-float-in";

export function initialOf(username: string): string {
  return (Array.from(username.trim())[0] ?? "?").toLocaleUpperCase("en");
}

export function AccountMenu() {
  const session = useSession();
  const username = session.status === "signed_in" ? session.user.username : "";
  const [notice, setNotice] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const lastPress = useRef(0);

  const forgetNotice = () => {
    lastPress.current += 1;
    clearTimeout(timer.current);
  };
  useEffect(() => forgetNotice, []);

  const show = (text: string) => {
    clearTimeout(timer.current);
    setNotice(text);
    timer.current = setTimeout(() => setNotice(""), NOTICE_MS);
  };

  const pressSignOut = async () => {
    forgetNotice();
    setNotice("");
    const press = lastPress.current;
    try {
      await signOut();
    } catch (error) {
      if (press !== lastPress.current) return;
      const message = error instanceof Error ? error.message : "That didn't work. Try again.";
      show(message);
      if (!(error instanceof SignOutError) || error.pushBack === undefined) return;
      const isBack = await error.pushBack;
      if (!isBack && press === lastPress.current) show(`${message} ${PUSH_OFF}`);
    }
  };

  const sections: MenuSection[] = [
    {
      label: username === "" ? "Account" : username,
      items: [{ label: "Settings", onSelect: () => navigate(SETTINGS) }],
    },
    { items: [{ label: "Sign out", onSelect: () => void pressSignOut() }] },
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
          notice !== "" && "data-shown:flex data-shown:items-start data-shown:gap-2 data-shown:font-semibold",
        )}
        role="status"
        data-shown={notice !== "" || undefined}
      >
        {notice !== "" && <AlertIcon size={16} />}
        {notice}
      </p>
    </div>
  );
}
