import { useEffect, useId, useState, type ReactNode } from "react";
import { useWardLink, useWardNotice } from "../account/actions";
import { CalendarFeed } from "../account/CalendarFeed";
import { UsernameForm } from "../account/ChangeUsername";
import { PasswordSection } from "../account/ChangePassword";
import { Notifications } from "../account/Notifications";
import { ThemeChoice } from "../account/ThemeChoice";
import { TimeZoneDialog } from "../account/TimeZoneDialog";
import { zoneCity } from "../account/time-zones";
import { WardLinkDialog, type WardLinkMode } from "../account/WardLinkDialog";
import { Button } from "../components/Button";
import { AlertIcon } from "../components/Field";
import { useSettings } from "../data/settings";
import { Import } from "./ImportCard";
import { GoogleCalendar } from "./LinkCard";

export const PASSWORD_HEADING_ID = "settings-password";

function Card({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section
      className="flex flex-col gap-4 rounded-card border border-hairline bg-surface p-5 shadow-card max-md:p-4"
      aria-labelledby={id}
    >
      <h2 id={id} className="text-range leading-tight font-semibold text-ink">
        {title}
      </h2>
      {children}
    </section>
  );
}

function Row({ title, detail, action }: { title: string; detail?: ReactNode; action: ReactNode }) {
  return (
    <div className="flex min-h-(--size-touch) items-center justify-between gap-4">
      <span className="grid min-w-0 gap-0.5">
        <span className="text-body font-medium text-ink">{title}</span>
        {detail && <span className="text-meta leading-body text-ink-2">{detail}</span>}
      </span>
      {action}
    </div>
  );
}

function SubHead({ id, children }: { id?: string; children: string }) {
  return (
    <h3 id={id} className="text-body font-semibold text-ink">
      {children}
    </h3>
  );
}

const NOTICE_MS = 6000;

function WardRow({ onSetPassword }: { onSetPassword: () => void }) {
  const ward = useWardLink();
  const [mode, setMode] = useState<WardLinkMode | null>(null);
  const { message, failed, clear } = useWardNotice();

  useEffect(() => {
    if (message === "") return;
    const timer = setTimeout(clear, NOTICE_MS);
    return () => clearTimeout(timer);
  }, [message, clear]);

  if (!ward.available) return null;
  return (
    <div className="flex flex-col gap-2">
      <SubHead>Sign in with Ward</SubHead>
      <Row
        title={ward.linked ? "Linked" : "Not linked"}
        detail={
          ward.linked
            ? "You can sign in with Ward as well as with your password."
            : "Link a Ward account to sign in with it."
        }
        action={
          <Button onClick={() => setMode(ward.linked ? "unlink" : "link")}>{ward.linked ? "Unlink" : "Link"}</Button>
        }
      />
      {message !== "" && (
        <p
          className={
            failed ? "flex items-start gap-2 text-meta leading-tight font-semibold text-danger" : "text-meta text-ink-2"
          }
          role="status"
        >
          {failed && <AlertIcon size={16} />}
          {message}
        </p>
      )}
      {mode !== null && (
        <WardLinkDialog
          mode={mode}
          onClose={() => setMode(null)}
          onSetPassword={() => {
            setMode(null);
            onSetPassword();
          }}
        />
      )}
    </div>
  );
}

function AccountCard() {
  const showPassword = () => {
    const heading = document.getElementById(PASSWORD_HEADING_ID);
    heading?.scrollIntoView({ block: "start" });
    heading?.focus();
  };
  return (
    <Card title="Account">
      <UsernameForm />
      <div className="flex flex-col gap-3">
        <h3 id={PASSWORD_HEADING_ID} tabIndex={-1} className="text-body font-semibold text-ink focus:outline-none">
          Password
        </h3>
        <PasswordSection />
      </div>
      <WardRow onSetPassword={showPassword} />
    </Card>
  );
}

function TimeZoneCard() {
  const { timeZone } = useSettings();
  const [open, setOpen] = useState(false);
  return (
    <Card title="Time zone">
      <Row
        title={zoneCity(timeZone)}
        detail={`${timeZone}. Times show in this time zone wherever you are.`}
        action={<Button onClick={() => setOpen(true)}>Change</Button>}
      />
      <TimeZoneDialog open={open} onClose={() => setOpen(false)} />
    </Card>
  );
}

export function SettingsPage() {
  return (
    <div className="mx-auto flex w-full max-w-[640px] flex-col gap-4 pb-8">
      <AccountCard />
      <TimeZoneCard />
      <Card title="Appearance">
        <ThemeChoice />
      </Card>
      <Card title="Phone notifications">
        <Notifications />
      </Card>
      <Card title="Calendar feed">
        <CalendarFeed />
      </Card>
      <Card title="Import">
        <Import />
      </Card>
      <Card title="Google Calendar">
        <GoogleCalendar />
      </Card>
    </div>
  );
}
