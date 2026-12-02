import type { Link } from "@almanac/shared";
import { useEffect, useId, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { isApiError } from "../api";
import { RemoveLinkedDialog, useRemoveLinked } from "../calendars/RemoveLinkedDialog";
import { Button } from "../components/Button";
import { AlertIcon } from "../components/Field";
import { showToast } from "../components/ui/Toast";
import { calendarColor, useCalendars } from "../data/calendars";
import { useLinks } from "../data/links";
import { useSettings } from "../data/settings";
import { ERROR, INPUT, LABEL } from "../event/looks";
import { statusText } from "./link-status";

const STEPS = [
  "In Google Calendar on a computer, open Settings.",
  "Under Settings for my calendars, pick the calendar.",
  "Open Integrate calendar and copy the Secret address in iCal format.",
] as const;

function failureText(error: unknown, fallback: string): string {
  return isApiError(error) ? error.message : fallback;
}

function eventsText(count: number): string {
  return `${count} ${count === 1 ? "event" : "events"}`;
}

export interface SecretFieldProps {
  value: string;
  onChange: (value: string) => void;
  error: string | null;
  disabled?: boolean;
  autoFocus?: boolean;
}

export function SecretField({ value, onChange, error, disabled = false, autoFocus = false }: SecretFieldProps) {
  const id = useId();
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (autoFocus) ref.current?.focus();
  }, [autoFocus]);
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label className={LABEL} htmlFor={id}>
        Secret address
      </label>
      <input
        ref={ref}
        id={id}
        type="url"
        className={INPUT}
        value={value}
        disabled={disabled}
        autoComplete="off"
        spellCheck={false}
        aria-invalid={error !== null || undefined}
        aria-describedby={error === null ? undefined : `${id}-error`}
        onChange={(event) => onChange(event.target.value)}
      />
      {error !== null && (
        <p id={`${id}-error`} className={`flex items-start gap-1.5 ${ERROR}`} role="alert">
          <AlertIcon size={16} />
          {error}
        </p>
      )}
    </div>
  );
}

export interface LinkRowProps {
  link: Link;
  now: number;
  timeZone: string;
  onSync: (calendarId: number) => Promise<Link>;
  onReplace: (calendarId: number, url: string) => Promise<Link>;
  onRemove: (link: Link) => void;
}

export function LinkRow({ link, now, timeZone, onSync, onReplace, onRemove }: LinkRowProps) {
  const [syncing, setSyncing] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [replacing, setReplacing] = useState(false);
  const [address, setAddress] = useState("");
  const [saving, setSaving] = useState(false);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const failed = link.lastError !== null;

  const sync = async () => {
    setSyncing(true);
    setNote(null);
    try {
      await onSync(link.calendarId);
    } catch (error) {
      if (!isApiError(error, "signed_out")) setNote(failureText(error, "Couldn't check the calendar. Try again."));
    } finally {
      setSyncing(false);
    }
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setFieldError(null);
    try {
      await onReplace(link.calendarId, address);
      setReplacing(false);
      setAddress("");
    } catch (error) {
      if (!isApiError(error, "signed_out")) setFieldError(failureText(error, "Couldn't save the address. Try again."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <li className="flex flex-col gap-2.5 py-3">
      <div className="flex items-start gap-3">
        <span
          className="mt-1.5 size-3.5 flex-none rounded-small bg-(color:--calendar-color)"
          style={{ "--calendar-color": calendarColor(link) } as CSSProperties}
          aria-hidden="true"
        />
        <div className="grid min-w-0 gap-0.5">
          <span className="text-body font-medium break-words text-ink">{link.name}</span>
          <span className={failed ? `${ERROR} font-semibold` : "text-meta leading-body text-ink-2"}>
            {statusText(link, now, timeZone)}
          </span>
        </div>
      </div>
      <div className="flex flex-wrap gap-2 ps-[26px]" role="group" aria-label={`${link.name} actions`}>
        <Button variant="quiet" onClick={() => void sync()} disabled={syncing}>
          {syncing ? "Syncing…" : "Sync now"}
        </Button>
        {link.lastError === "not_found" && !replacing && (
          <Button variant="quiet" onClick={() => setReplacing(true)}>
            Replace address
          </Button>
        )}
        <Button variant="danger" onClick={() => onRemove(link)}>
          Remove
        </Button>
      </div>
      {note !== null && (
        <p className={`ps-[26px] ${ERROR}`} role="alert">
          {note}
        </p>
      )}
      {replacing && (
        <form className="flex flex-col gap-3 ps-[26px]" onSubmit={(event) => void save(event)} noValidate>
          <SecretField value={address} onChange={setAddress} error={fieldError} disabled={saving} autoFocus />
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" type="submit" disabled={saving}>
              {saving ? "Saving…" : "Save address"}
            </Button>
            <Button
              onClick={() => {
                setReplacing(false);
                setAddress("");
                setFieldError(null);
              }}
              disabled={saving}
            >
              Cancel
            </Button>
          </div>
        </form>
      )}
    </li>
  );
}

export interface LinkPanelProps {
  links: readonly Link[];
  now: number;
  timeZone: string;
  address: string;
  busy: boolean;
  error: string | null;
  onAddress: (value: string) => void;
  onLink: () => void;
  onSync: LinkRowProps["onSync"];
  onReplace: LinkRowProps["onReplace"];
  onRemove: LinkRowProps["onRemove"];
}

export function LinkPanel({
  links,
  now,
  timeZone,
  address,
  busy,
  error,
  onAddress,
  onLink,
  onSync,
  onReplace,
  onRemove,
}: LinkPanelProps) {
  return (
    <div className="flex flex-col gap-4" aria-busy={busy || undefined}>
      <p className="text-meta leading-body text-ink-2">
        Show a Google calendar in Almanac, read-only. Almanac checks it for changes every 15 minutes.
      </p>
      <ol className="flex list-decimal flex-col gap-1 ps-5 text-meta leading-body text-ink-2">
        {STEPS.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (!busy) onLink();
        }}
        noValidate
      >
        <SecretField value={address} onChange={onAddress} error={error} disabled={busy} />
        <div className="flex">
          <Button variant="primary" type="submit" disabled={busy}>
            {busy ? "Linking…" : "Link calendar"}
          </Button>
        </div>
      </form>
      {links.length > 0 && (
        <ul className="flex flex-col divide-y divide-hairline border-t border-hairline">
          {links.map((link) => (
            <LinkRow
              key={link.calendarId}
              link={link}
              now={now}
              timeZone={timeZone}
              onSync={onSync}
              onReplace={onReplace}
              onRemove={onRemove}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

const TICK_MS = 30_000;

function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(timer);
  }, []);
  return now;
}

export function GoogleCalendar() {
  const { timeZone } = useSettings();
  const { refresh: refreshCalendars } = useCalendars();
  const { links, create, replace, sync, refresh } = useLinks();
  const removeLinked = useRemoveLinked();
  const now = useNow();
  const [address, setAddress] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<Link | null>(null);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const link = async () => {
    setBusy(true);
    setError(null);
    try {
      const linked = await create({ url: address });
      await refreshCalendars().catch(() => undefined);
      showToast(`Linked ${linked.name}, ${eventsText(linked.eventCount)}`);
      setAddress("");
    } catch (failure) {
      if (!isApiError(failure, "signed_out")) setError(failureText(failure, "Couldn't link the calendar. Try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <LinkPanel
        links={links}
        now={now}
        timeZone={timeZone}
        address={address}
        busy={busy}
        error={error}
        onAddress={(value) => {
          setAddress(value);
          setError(null);
        }}
        onLink={() => void link()}
        onSync={sync}
        onReplace={async (calendarId, url) => {
          const replaced = await replace(calendarId, url);
          await refreshCalendars().catch(() => undefined);
          return replaced;
        }}
        onRemove={setRemoving}
      />
      {removing !== null && (
        <RemoveLinkedDialog
          calendar={removing}
          onConfirm={() => removeLinked({ id: removing.calendarId, name: removing.name })}
          onClose={() => setRemoving(null)}
        />
      )}
    </>
  );
}
