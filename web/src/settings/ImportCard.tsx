import { IMPORT_MAX_BYTES, type Calendar, type ImportRequest, type ImportResult } from "@almanac/shared";
import { useEffect, useId, useRef, useState } from "react";
import { isApiError } from "../api";
import { Button } from "../components/Button";
import { ERROR_NOTE } from "../components/looks";
import { showToast } from "../components/ui/Toast";
import { ownCalendars, useCalendars } from "../data/calendars";
import { notifyOccurrencesChanged } from "../data/occurrences";
import { useSettings } from "../data/settings";
import { LABEL, SELECT_WIDE } from "../event/looks";
import { importIcs } from "./import-api";
import {
  IMPORT_ACCEPT,
  IMPORT_MESSAGES,
  NEW_CALENDAR,
  NOTES_SHOWN,
  REASON_LABELS,
  calendarNameFor,
  eventCount,
  eventsText,
  importedText,
  kindsText,
  noteWhen,
  reasonCounts,
} from "./import-file";

export interface ChosenFile {
  name: string;
  text: string;
}

export type ImportBusy = "reviewing" | "importing" | null;

export interface ImportPanelProps {
  calendars: readonly Calendar[];
  timeZone: string;
  file: ChosenFile | null;
  target: string;
  review: ImportResult | null;
  busy?: ImportBusy;
  error?: string | null;
  done?: string | null;
  onFile?: (file: File | undefined) => void;
  onTarget?: (target: string) => void;
  onReview?: () => void;
  onImport?: () => void;
  onCancel?: () => void;
}

function Review({
  review,
  file,
  timeZone,
  busy,
  onImport,
  onCancel,
}: Pick<ImportPanelProps, "review" | "file" | "timeZone" | "busy" | "onImport" | "onCancel"> & {
  review: ImportResult;
}) {
  const count = eventCount(review);
  const into = review.calendar.id === null ? `a new calendar, ${review.calendar.name}` : review.calendar.name;
  const shown = review.notes.slice(0, NOTES_SHOWN);
  const rest = review.notes.length - shown.length;
  return (
    <div className="flex flex-col gap-4">
      <p className="text-meta leading-body text-ink-2">
        {file?.name} into {into}.
      </p>
      <dl className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-2 text-meta leading-tight">
        <dt className="text-ink">
          Events to import
          {count > 0 && <span className="block text-small text-muted">{kindsText(review.events)}</span>}
        </dt>
        <dd className="text-end font-semibold text-ink tabular-nums">{count}</dd>
        <dt className="text-ink">Already imported</dt>
        <dd className="text-end font-semibold text-ink tabular-nums">{review.alreadyImported}</dd>
        {reasonCounts(review.notes).map(([reason, n]) => (
          <div key={reason} className="contents">
            <dt className="text-ink">{REASON_LABELS[reason]}</dt>
            <dd className="text-end font-semibold text-ink tabular-nums">{n}</dd>
          </div>
        ))}
      </dl>
      {shown.length > 0 && (
        <ul className="flex flex-col divide-y divide-hairline rounded-control border border-hairline">
          {shown.map((note, index) => (
            <li key={index} className="grid gap-0.5 px-3 py-2.5">
              <span className="flex min-w-0 flex-wrap items-baseline gap-x-2 text-meta">
                <span className="font-semibold break-words text-ink">{note.title}</span>
                <span className="text-small text-muted">{noteWhen(note.start, timeZone)}</span>
              </span>
              <span className="text-small leading-body text-ink-2">
                <span className="font-semibold text-ink">{REASON_LABELS[note.reason]}.</span> {note.detail}
              </span>
            </li>
          ))}
        </ul>
      )}
      {rest > 0 && <p className="text-small text-muted">{`And ${rest} more not shown.`}</p>}
      {count === 0 && (
        <p className="text-meta leading-body text-ink-2">
          {IMPORT_MESSAGES.nothing} {review.alreadyImported > 0 && IMPORT_MESSAGES.again}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {count > 0 && (
          <Button variant="primary" onClick={onImport} disabled={busy !== null}>
            {busy === "importing" ? "Importing…" : `Import ${eventsText(count)}`}
          </Button>
        )}
        <Button onClick={onCancel} disabled={busy === "importing"}>
          {count > 0 ? "Cancel" : "Back"}
        </Button>
      </div>
    </div>
  );
}

export function ImportPanel({
  calendars,
  timeZone,
  file,
  target,
  review,
  busy = null,
  error = null,
  done = null,
  onFile,
  onTarget,
  onReview,
  onImport,
  onCancel,
}: ImportPanelProps) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const reviewing = review !== null;
  const wasReviewing = useRef(reviewing);
  const fileId = `${id}-file`;
  const newName = file === null ? null : calendarNameFor(file.name, file.text);

  useEffect(() => {
    if (wasReviewing.current === reviewing) return;
    wasReviewing.current = reviewing;
    panel.current?.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus();
  }, [reviewing]);

  return (
    <div ref={panel} className="flex flex-col gap-4" aria-busy={busy !== null}>
      {review === null ? (
        <>
          <p className="text-meta leading-body text-ink-2">{IMPORT_MESSAGES.what}</p>
          <div className="flex min-h-(--size-touch) items-center justify-between gap-4">
            <span className="grid min-w-0 gap-0.5">
              <span className="text-body font-medium break-words text-ink" id={fileId}>
                {file?.name ?? "No file chosen"}
              </span>
              <span className="text-meta leading-body text-ink-2">{IMPORT_MESSAGES.file}</span>
            </span>
            <Button onClick={() => input.current?.click()} disabled={busy !== null} aria-describedby={fileId}>
              {file === null ? "Choose file" : "Choose another"}
            </Button>
            <input
              ref={input}
              type="file"
              accept={IMPORT_ACCEPT}
              aria-label="Calendar file"
              hidden
              onChange={(event) => {
                onFile?.(event.currentTarget.files?.[0]);
                event.currentTarget.value = "";
              }}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label className={LABEL} htmlFor={`${id}-calendar`}>
              Import into
            </label>
            <select
              id={`${id}-calendar`}
              className={SELECT_WIDE}
              value={target}
              disabled={busy !== null}
              onChange={(event) => onTarget?.(event.target.value)}
            >
              <option value={NEW_CALENDAR}>New calendar named after the file</option>
              {calendars.map((calendar) => (
                <option key={calendar.id} value={String(calendar.id)}>
                  {calendar.name}
                </option>
              ))}
            </select>
            {target === NEW_CALENDAR && newName !== null && (
              <p className="text-small leading-tight text-muted">{`It will be called ${newName}.`}</p>
            )}
          </div>
          <div className="flex">
            <Button variant="primary" onClick={onReview} disabled={file === null || busy !== null}>
              {busy === "reviewing" ? "Reviewing…" : "Review"}
            </Button>
          </div>
        </>
      ) : (
        <Review review={review} file={file} timeZone={timeZone} busy={busy} onImport={onImport} onCancel={onCancel} />
      )}
      {done && (
        <p className="text-meta leading-body text-ink-2" role="status">
          {done}
        </p>
      )}
      {error && (
        <p className={ERROR_NOTE} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

function failureMessage(error: unknown, action: "review" | "import"): string {
  if (isApiError(error, "network")) return error.message;
  if (isApiError(error) && error.status >= 400 && error.status < 500 && error.code !== "rate_limited") {
    return error.message;
  }
  return action === "review" ? "Couldn't review the file. Try again." : "Couldn't import the file. Try again.";
}

export function Import() {
  const { timeZone } = useSettings();
  const { calendars: all, refresh } = useCalendars();
  const calendars = ownCalendars(all);
  const [file, setFile] = useState<ChosenFile | null>(null);
  const [target, setTarget] = useState(NEW_CALENDAR);
  const [review, setReview] = useState<ImportResult | null>(null);
  const [busy, setBusy] = useState<ImportBusy>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const request = (chosen: ChosenFile, dryRun: boolean): ImportRequest =>
    target === NEW_CALENDAR
      ? { newCalendarName: calendarNameFor(chosen.name, chosen.text), ics: chosen.text, dryRun }
      : { calendarId: Number(target), ics: chosen.text, dryRun };

  const choose = async (picked: File | undefined) => {
    setError(null);
    setDone(null);
    if (picked === undefined) return;
    if (picked.size > IMPORT_MAX_BYTES) {
      setFile(null);
      setError(IMPORT_MESSAGES.tooLarge);
      return;
    }
    try {
      setFile({ name: picked.name, text: await picked.text() });
    } catch {
      setFile(null);
      setError(IMPORT_MESSAGES.unreadable);
    }
  };

  const run = async (dryRun: boolean) => {
    if (file === null) return;
    setBusy(dryRun ? "reviewing" : "importing");
    setError(null);
    setDone(null);
    try {
      const result = await importIcs(request(file, dryRun));
      if (dryRun) {
        setReview(result);
        return;
      }
      if (result.calendar.id !== null && !all.some((calendar) => calendar.id === result.calendar.id)) {
        await refresh().catch(() => undefined);
      }
      notifyOccurrencesChanged();
      const message = importedText(result);
      showToast(message);
      setDone(message);
      setFile(null);
      setReview(null);
      setTarget(NEW_CALENDAR);
    } catch (failure) {
      if (!isApiError(failure, "signed_out")) setError(failureMessage(failure, dryRun ? "review" : "import"));
    } finally {
      setBusy(null);
    }
  };

  return (
    <ImportPanel
      calendars={calendars}
      timeZone={timeZone}
      file={file}
      target={target}
      review={review}
      busy={busy}
      error={error}
      done={done}
      onFile={(picked) => void choose(picked)}
      onTarget={(value) => {
        setTarget(value);
        setReview(null);
      }}
      onReview={() => void run(true)}
      onImport={() => void run(false)}
      onCancel={() => {
        setReview(null);
        setError(null);
      }}
    />
  );
}
