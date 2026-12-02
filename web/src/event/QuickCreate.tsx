import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { isApiError } from "../api";
import { Button } from "../components/Button";
import { CalendarIcon, ClockIcon, CloseIcon } from "../components/icons";
import { Popover } from "../components/ui/Popover";
import { useDismiss } from "../components/ui/exit";
import { ownCalendars, useCalendars } from "../data/calendars";
import { createEvent } from "../data/occurrences";
import { useSettings } from "../data/settings";
import type { QuickCreateInit } from "./editor-session";
import {
  EVENT_TITLE_MAX,
  pickCalendar,
  readLastCalendar,
  rememberCalendar,
  titleOf,
  type FormSeed,
} from "./editor-state";
import { CalendarSelect } from "./EventForm";
import { whenText } from "./occurrence-text";
import { ICON_BUTTON } from "../components/looks";
import { ERROR, TITLE } from "./looks";

export interface QuickCreateProps {
  init: QuickCreateInit;
  onClose: () => void;
  onSaved: () => void;
  onMoreOptions: (seed: FormSeed) => void;
}

const ICON = 20;

const ROW_CLASS = "m-0 flex items-center gap-3 text-meta leading-body text-ink";
const LEAD_CLASS = "flex w-5 flex-none justify-center text-ink-2";

export function QuickCreate(props: QuickCreateProps) {
  return (
    <Popover
      anchor={props.init.anchor}
      onClose={props.onClose}
      placement="side"
      label="New event"
      className="w-(--width-popover)"
    >
      <QuickCreateForm {...props} />
    </Popover>
  );
}

export function QuickCreateForm({ init, onClose, onSaved, onMoreOptions }: QuickCreateProps) {
  const { timeZone } = useSettings();
  const calendars = ownCalendars(useCalendars().calendars);
  const [title, setTitle] = useState("");
  const [chosen, setChosen] = useState<number | null>(null);
  const [lastCalendar] = useState(readLastCalendar);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const failureId = useId();
  const titleRef = useRef<HTMLInputElement>(null);
  const calendarId = chosen ?? pickCalendar(calendars, lastCalendar);
  const dismiss = useDismiss(onClose);

  const initShown = useRef(init);
  useEffect(() => {
    if (initShown.current === init) return;
    initShown.current = init;
    titleRef.current?.focus({ preventScroll: true });
  }, [init]);

  async function save() {
    if (busy || calendarId === null) return;
    setBusy(true);
    setFailure(null);
    try {
      await createEvent({
        calendarId,
        title: titleOf({ title }),
        allDay: init.allDay,
        start: init.start,
        end: init.end,
      });
      rememberCalendar(calendarId);
      onSaved();
    } catch (error) {
      setFailure(isApiError(error) ? error.message : "The event couldn't be saved. Try again.");
      setBusy(false);
    }
  }

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    void save();
  };

  return (
    <form className="flex flex-col gap-3 px-5 pt-1 pb-4" onSubmit={onSubmit} noValidate>
      <div className="-mx-3 flex justify-end">
        <button type="button" className={ICON_BUTTON} aria-label="Close" title="Close" onClick={dismiss}>
          <CloseIcon size={ICON} />
        </button>
      </div>
      <input
        ref={titleRef}
        type="text"
        className={TITLE}
        aria-label="Title"
        placeholder="Add title"
        value={title}
        maxLength={EVENT_TITLE_MAX}
        autoComplete="off"
        data-autofocus=""
        onChange={(event) => setTitle(event.target.value)}
      />
      <p className={ROW_CLASS}>
        <span className={LEAD_CLASS}>
          <ClockIcon size={ICON} />
        </span>
        <span>{whenText({ allDay: init.allDay, start: init.start, end: init.end }, timeZone)}</span>
      </p>
      <div className={ROW_CLASS}>
        <span className={LEAD_CLASS}>
          <CalendarIcon size={ICON} />
        </span>
        <CalendarSelect calendars={calendars} value={calendarId} onChange={setChosen} />
      </div>
      {failure !== null && (
        <p id={failureId} className={ERROR} role="alert">
          {failure}
        </p>
      )}
      <div className="flex items-center justify-end gap-2">
        <Button
          variant="quiet"
          onClick={() => onMoreOptions({ start: init.start, end: init.end, allDay: init.allDay, title, calendarId })}
        >
          More options
        </Button>
        <Button type="submit" variant="primary" disabled={busy || calendarId === null}>
          Save
        </Button>
      </div>
    </form>
  );
}
