import type { Calendar, EditScope, Occurrence } from "@almanac/shared";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
  type ReactNode,
} from "react";
import { isApiError } from "../api";
import { occurrencePatch } from "../calendar/events";
import { Button } from "../components/Button";
import { ConfirmDialog } from "../components/ui/ConfirmDialog";
import { Dialog, DialogCancel } from "../components/ui/Dialog";
import { BellIcon, CalendarIcon, ClockIcon, DeleteIcon, NotesIcon, PlaceIcon, RepeatIcon } from "../components/icons";
import { showToast } from "../components/ui/Toast";
import { calendarColor, ownCalendars, useCalendars } from "../data/calendars";
import { createEvent, updateEvent } from "../data/occurrences";
import { useSettings } from "../data/settings";
import { deleteOccurrence } from "./delete-occurrence";
import {
  EVENT_LOCATION_MAX,
  EVENT_NOTES_MAX,
  EVENT_TITLE_MAX,
  changedFields,
  draftChanged,
  draftOfOccurrence,
  draftOfSeed,
  endTimeOptions,
  errorPlace,
  eventInputOf,
  hasProblems,
  pickCalendar,
  problemsOf,
  readLastCalendar,
  rememberCalendar,
  reminderOfValue,
  reminderOptions,
  reminderValue,
  repeatLabelDate,
  repeatSummary,
  scopeQuestion,
  startTimeOptions,
  wireTimesOf,
  withAllDay,
  withEnd,
  withStart,
  type DraftProblems,
  type EventDraft,
  type FormSeed,
} from "./editor-state";
import { RepeatPicker } from "./RepeatPicker";
import { askScope } from "./scope";
import { TimeField } from "./TimeField";
import { cn } from "../lib/cn";
import { CHECK, CHECK_BOX, ERROR, INPUT, LABEL, NOTES, SELECT_CALENDAR, SELECT_WIDE, TITLE } from "./looks";

export interface EventFormProps {
  seed?: FormSeed;
  occurrence?: Occurrence;
  onClose: () => void;
}

export function EventForm(props: EventFormProps) {
  const { timeZone, status } = useSettings();
  const [zone, setZone] = useState(status === "loading" ? null : timeZone);
  if (zone === null && status !== "loading") setZone(timeZone);
  return zone === null ? null : <EventFormDialog {...props} timeZone={zone} />;
}

export function EventFormDialog({ seed, occurrence, onClose, timeZone }: EventFormProps & { timeZone: string }) {
  const calendars = ownCalendars(useCalendars().calendars);
  const [opened] = useState<EventDraft>(() =>
    occurrence ? draftOfOccurrence(occurrence, timeZone) : draftOfSeed(seed ?? {}, timeZone),
  );
  const [draft, setDraft] = useState<EventDraft>(opened);
  const [asking, setAsking] = useState(false);
  const [lastCalendar] = useState(readLastCalendar);
  const [attempted, setAttempted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [deleteFailure, setDeleteFailure] = useState<string | null>(null);
  const formId = useId();
  const whenErrorId = useId();
  const saveId = useId();
  const titleId = useId();
  const deleteId = useId();
  const formRef = useRef<HTMLFormElement>(null);

  const busyButton = useRef<string | null>(null);
  useEffect(() => {
    if (busy || busyButton.current === null) return;
    document.getElementById(busyButton.current)?.focus();
    busyButton.current = null;
  }, [busy]);
  const showError = useCallback((node: HTMLElement | null) => node?.scrollIntoView({ block: "nearest" }), []);

  const calendarId = draft.calendarId ?? pickCalendar(calendars, lastCalendar);
  const problems = problemsOf(draft);
  const timesKnown = wireTimesOf(draft, timeZone) !== null;
  const shown: DraftProblems = attempted ? problems : { end: timesKnown ? problems.end : undefined };
  const place = failure === null ? null : errorPlace(failure);
  const whenError = shown.start ?? shown.end ?? (place === "when" ? (failure ?? undefined) : undefined);
  const repeatError = shown.repeat ?? (place === "repeat" ? (failure ?? undefined) : undefined);

  function mayDismiss(): boolean {
    if (busy) return true;
    // A new event's title came from the small popover, so there it counts as typed.
    const before = occurrence ? opened : { ...opened, title: "" };
    const openedCalendar = opened.calendarId ?? pickCalendar(calendars, lastCalendar);
    if (!draftChanged(before, draft, openedCalendar, calendarId)) return true;
    // Asked a moment later: the question must listen for Back after the form's watcher, which Chrome
    // replaces at once when it won't let a Back be refused.
    if (!asking) setTimeout(() => setAsking(true));
    return false;
  }

  async function save() {
    setFailure(null);
    setDeleteFailure(null);
    setAttempted(true);
    if (hasProblems(problems)) {
      requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    if (calendarId === null) {
      setFailure("Your calendars are still loading. Try again in a moment.");
      return;
    }
    setBusy(true);
    busyButton.current = saveId;
    try {
      let remember = occurrence === undefined;
      if (occurrence === undefined) {
        const input = eventInputOf(draft, calendarId, timeZone);
        if (input === null) {
          setBusy(false);
          return;
        }
        await createEvent(input);
      } else {
        const changes = changedFields({ ...draft, calendarId }, occurrence, timeZone);
        if (changes === null) {
          setBusy(false);
          return;
        }
        remember = changes.calendarId !== undefined;
        if (Object.keys(changes).length > 0) {
          let scope: EditScope | null = null;
          if (occurrence.seriesId !== null) {
            scope = await askScope(scopeQuestion(changes));
            if (scope === null) {
              setBusy(false);
              return;
            }
          }
          await updateEvent(occurrence.eventId, occurrencePatch(occurrence, changes, scope));
        }
      }
      if (remember) rememberCalendar(calendarId);
      onClose();
    } catch (error) {
      setFailure(isApiError(error) ? error.message : "The event couldn't be saved. Try again.");
      setBusy(false);
    }
  }

  async function remove() {
    if (occurrence === undefined || busy) return;
    setFailure(null);
    setDeleteFailure(null);
    setBusy(true);
    busyButton.current = deleteId;
    const result = await deleteOccurrence(occurrence);
    if (result.outcome === "deleted") {
      showToast("Event deleted");
      onClose();
      return;
    }
    if (result.outcome === "failed") setDeleteFailure(result.message);
    setBusy(false);
  }

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!busy) void save();
  };

  return (
    <Dialog
      open
      onClose={onClose}
      mayDismiss={mayDismiss}
      title={occurrence ? "Edit event" : "New event"}
      size="large"
      className="max-md:bg-ground md:mt-4 md:mb-auto max-md:[&>div>footer]:bg-surface max-md:[&>div>header]:border-b max-md:[&>div>header]:border-hairline max-md:[&>div>header]:bg-surface"
      dismissOnBackdrop={false}
      footer={
        <>
          {occurrence && (
            <Button
              id={deleteId}
              variant="danger"
              className="me-auto"
              icon={<DeleteIcon size={18} />}
              onClick={() => void remove()}
              disabled={busy}
            >
              Delete
            </Button>
          )}
          <DialogCancel />
          <Button id={saveId} type="submit" form={formId} variant="primary" disabled={busy}>
            Save
          </Button>
        </>
      }
    >
      <form
        id={formId}
        ref={formRef}
        className="flex flex-col gap-3 max-md:-mx-2 max-md:rounded-card max-md:border max-md:border-hairline max-md:bg-surface max-md:p-4 max-md:pb-5 max-md:shadow-card"
        onSubmit={onSubmit}
        noValidate
      >
        <div className="flex flex-col gap-1">
          <label className={LABEL} htmlFor={titleId}>
            Title
          </label>
          <input
            id={titleId}
            type="text"
            className={TITLE}
            placeholder="Add title"
            value={draft.title}
            maxLength={EVENT_TITLE_MAX}
            autoComplete="off"
            data-autofocus=""
            onChange={(event) => setDraft((current) => ({ ...current, title: event.target.value }))}
          />
        </div>

        <Row icon={<ClockIcon size={ICON} />} label="When" hideLabel>
          <div className="grid grid-cols-2 gap-x-3 gap-y-2 max-md:grid-cols-1">
            <div className="flex min-w-0 flex-col gap-1">
              <span className={LABEL}>Starts</span>
              <div className="grid grid-cols-[minmax(0,1fr)_var(--width-time-field)] gap-2 max-md:grid-cols-[minmax(0,1fr)_112px]">
                <input
                  type="date"
                  className={cn(INPUT, "font-num")}
                  aria-label="Start date"
                  aria-invalid={shown.start !== undefined || undefined}
                  aria-describedby={whenError ? whenErrorId : undefined}
                  value={draft.startDate}
                  onChange={(event) => setDraft((current) => withStart(current, { startDate: event.target.value }))}
                />
                {!draft.allDay && (
                  <TimeField
                    label="Start time"
                    value={draft.startTime}
                    options={startTimeOptions}
                    invalid={shown.start !== undefined}
                    onChange={(startTime) => setDraft((current) => withStart(current, { startTime }))}
                  />
                )}
              </div>
            </div>
            <div className="flex min-w-0 flex-col gap-1">
              <span className={LABEL}>Ends</span>
              <div className="grid grid-cols-[minmax(0,1fr)_var(--width-time-field)] gap-2 max-md:grid-cols-[minmax(0,1fr)_112px]">
                <input
                  type="date"
                  className={cn(INPUT, "font-num")}
                  aria-label="End date"
                  aria-invalid={shown.end !== undefined || undefined}
                  aria-describedby={whenError ? whenErrorId : undefined}
                  value={draft.endDate}
                  onChange={(event) => setDraft((current) => withEnd(current, { endDate: event.target.value }))}
                />
                {!draft.allDay && (
                  <TimeField
                    label="End time"
                    value={draft.endTime}
                    options={() => endTimeOptions(draft)}
                    invalid={shown.end !== undefined}
                    describedBy={whenError ? whenErrorId : undefined}
                    onChange={(endTime) => setDraft((current) => withEnd(current, { endTime }))}
                  />
                )}
              </div>
            </div>
            <label className={cn(CHECK, "col-span-2 max-md:col-span-1")}>
              <input
                type="checkbox"
                className={CHECK_BOX}
                checked={draft.allDay}
                onChange={(event) => setDraft((current) => withAllDay(current, event.target.checked))}
              />
              <span>All day</span>
            </label>
          </div>
          {whenError && (
            <p id={whenErrorId} className={ERROR} role="alert">
              {whenError}
            </p>
          )}
        </Row>

        <div className="grid grid-cols-2 gap-x-3 gap-y-3 max-md:grid-cols-1">
          <Row icon={<BellIcon size={ICON} />} label="Reminder">
            <select
              className={SELECT_WIDE}
              aria-label="Reminder"
              value={reminderValue(draft.reminderMinutes)}
              onChange={(event) =>
                setDraft((current) => ({ ...current, reminderMinutes: reminderOfValue(event.target.value) }))
              }
            >
              {reminderOptions(draft.allDay).map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </Row>

          <Row icon={<RepeatIcon size={ICON} />} label="Repeat">
            <RepeatPicker
              repeat={draft.repeat}
              labelDate={repeatLabelDate(draft)}
              startDate={draft.startDate}
              timeZone={timeZone}
              summary={repeatSummary(draft, timeZone)}
              error={repeatError}
              onChange={(repeat) => setDraft((current) => ({ ...current, repeat, repeatTouched: true }))}
            />
          </Row>

          <Row icon={<CalendarIcon size={ICON} />} label="Calendar">
            <CalendarSelect
              calendars={calendars}
              value={calendarId}
              onChange={(id) => setDraft((current) => ({ ...current, calendarId: id }))}
            />
          </Row>

          <Row icon={<PlaceIcon size={ICON} />} label="Location">
            <input
              type="text"
              className={INPUT}
              aria-label="Location"
              placeholder="Add location"
              value={draft.location}
              maxLength={EVENT_LOCATION_MAX}
              autoComplete="off"
              onChange={(event) => setDraft((current) => ({ ...current, location: event.target.value }))}
            />
          </Row>
        </div>

        <Row icon={<NotesIcon size={ICON} />} label="Notes">
          <textarea
            className={NOTES}
            aria-label="Notes"
            placeholder="Add notes"
            rows={3}
            value={draft.notes}
            maxLength={EVENT_NOTES_MAX}
            onChange={(event) => setDraft((current) => ({ ...current, notes: event.target.value }))}
          />
        </Row>

        {failure !== null && place === "general" && (
          <p ref={showError} className={cn(ERROR, "ps-editor-lead max-md:ps-8")} role="alert">
            {failure}
          </p>
        )}
        {deleteFailure !== null && (
          <p ref={showError} className={cn(ERROR, "ps-editor-lead max-md:ps-8")} role="alert">
            {deleteFailure}
          </p>
        )}
      </form>
      {asking && (
        <ConfirmDialog
          open
          onClose={() => setAsking(false)}
          title={occurrence ? "Discard your changes?" : "Discard this event?"}
          message={occurrence ? "They haven't been saved." : "It hasn't been saved."}
          cancelLabel="Keep editing"
          confirmLabel="Discard"
          pendingLabel="Discarding…"
          onConfirm={() => {
            onClose();
            return Promise.resolve();
          }}
        />
      )}
    </Dialog>
  );
}

const ICON = 20;

function Row({
  icon,
  label,
  hideLabel = false,
  children,
}: {
  icon: ReactNode;
  label: string;
  hideLabel?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="grid grid-cols-[20px_minmax(0,1fr)] items-start gap-3.5 max-md:gap-3">
      <span className="flex pt-[calc(18px+4px+(var(--height-editor-field)-20px)/2)] text-muted max-md:pt-[calc(18px+4px+(var(--size-touch)-20px)/2)]">
        {icon}
      </span>
      <div className="flex min-w-0 flex-col gap-1">
        <span className={hideLabel ? "sr-only" : LABEL}>{label}</span>
        {children}
      </div>
    </div>
  );
}

export interface CalendarSelectProps {
  calendars: readonly Calendar[];
  value: number | null;
  onChange: (id: number) => void;
  label?: string;
}

export function CalendarSelect({ calendars, value, onChange, label = "Calendar" }: CalendarSelectProps) {
  const current = calendars.find((calendar) => calendar.id === value);
  const swatch = current ? ({ "--calendar-color": calendarColor(current) } as CSSProperties) : undefined;
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <span
        className="size-swatch flex-none rounded-small bg-[var(--calendar-color,var(--color-accent))]"
        style={swatch}
        aria-hidden="true"
      />
      <select
        className={SELECT_CALENDAR}
        aria-label={label}
        value={value ?? ""}
        disabled={calendars.length === 0}
        onChange={(event) => onChange(Number(event.target.value))}
      >
        {calendars.length === 0 && <option value="">Loading…</option>}
        {calendars.map((calendar) => (
          <option key={calendar.id} value={calendar.id}>
            {calendar.name}
          </option>
        ))}
      </select>
    </div>
  );
}
