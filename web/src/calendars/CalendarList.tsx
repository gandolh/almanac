import {
  CALENDAR_NAME_MAX,
  nextCalendarColor,
  type Calendar,
  type CalendarColor,
  type CalendarCreate,
} from "@almanac/shared";
import { useId, useState, type FormEvent } from "react";
import { isApiError } from "../api";
import { AuthField } from "../components/Field";
import { Button } from "../components/Button";
import { Dialog, DialogCancel } from "../components/ui/Dialog";
import { PlusIcon } from "../components/icons";
import { showToast } from "../components/ui/Toast";
import { useCalendars } from "../data/calendars";
import { notifyOccurrencesChanged } from "../data/occurrences";
import { CalendarRow, checkCalendarName, LAST_CALENDAR_REASON } from "./CalendarRow";
import { useRemoveLinked } from "./RemoveLinkedDialog";
import { ColorPicker } from "./ColorPicker";
import { ICON_BUTTON_SMALL } from "../components/looks";

function reason(error: unknown, fallback: string): string {
  return isApiError(error, "network") ? error.message : fallback;
}

export function CalendarList() {
  const { calendars, status, create, update, remove, refresh } = useCalendars();
  const [creating, setCreating] = useState(false);
  const headingId = useId();
  const otherHeadingId = useId();
  const removeLinked = useRemoveLinked();
  const mine = calendars.filter((calendar) => !calendar.linked);
  const other = calendars.filter((calendar) => calendar.linked);

  const change = (calendar: Calendar, patch: Parameters<typeof update>[1], failure: string) => {
    update(calendar.id, patch).catch((error: unknown) => showToast(reason(error, failure), { type: "error" }));
  };

  const deleteCalendar = async (calendar: Calendar) => {
    try {
      await remove(calendar.id);
      notifyOccurrencesChanged();
      showToast(`"${calendar.name}" deleted`);
    } catch (error) {
      const isLast = isApiError(error) && (error.code === "conflict" || error.status === 409);
      showToast(isLast ? LAST_CALENDAR_REASON : reason(error, "Couldn't delete the calendar. Try again."), {
        type: "error",
      });
    }
  };

  return (
    <>
      <section
        className="flex flex-col gap-0.5 rounded-card border border-hairline bg-surface p-3 shadow-card"
        aria-labelledby={headingId}
        aria-busy={status === "loading" || undefined}
      >
        <header className="mb-1 flex min-h-9 items-center justify-between pl-1">
          <h2 id={headingId} className="text-heading leading-tight font-semibold text-ink">
            My calendars
          </h2>
          <button
            type="button"
            className={ICON_BUTTON_SMALL}
            aria-label="New calendar"
            onClick={() => setCreating(true)}
          >
            <PlusIcon size={22} />
          </button>
        </header>
        {status === "error" && (
          <div className="flex items-center justify-between gap-2 px-1 text-small text-muted" role="status">
            <span>Your calendars couldn't be loaded.</span>
            <Button variant="quiet" size="compact" onClick={() => void refresh()}>
              Try again
            </Button>
          </div>
        )}
        <ul className="flex flex-col p-0">
          {mine.map((calendar) => (
            <CalendarRow
              key={calendar.id}
              calendar={calendar}
              isOnly={mine.length === 1}
              onVisibleChange={(visible) =>
                change(calendar, { visible }, `Couldn't ${visible ? "show" : "hide"} "${calendar.name}". Try again.`)
              }
              onRename={(name) => change(calendar, { name }, "Couldn't rename the calendar. Try again.")}
              onRecolor={(color) => change(calendar, { color }, "Couldn't change the colour. Try again.")}
              onDelete={() => deleteCalendar(calendar)}
            />
          ))}
        </ul>
        {creating && (
          <NewCalendarDialog
            usedColors={calendars.map((calendar) => calendar.color)}
            onCreate={async (body) => {
              await create(body);
            }}
            onClose={() => setCreating(false)}
          />
        )}
      </section>
      {other.length > 0 && (
        <section
          className="flex flex-col gap-0.5 rounded-card border border-hairline bg-surface p-3 shadow-card"
          aria-labelledby={otherHeadingId}
        >
          <header className="mb-1 flex min-h-9 items-center pl-1">
            <h2 id={otherHeadingId} className="text-heading leading-tight font-semibold text-ink">
              Other calendars
            </h2>
          </header>
          <ul className="flex flex-col p-0">
            {other.map((calendar) => (
              <CalendarRow
                key={calendar.id}
                calendar={calendar}
                isOnly={false}
                onVisibleChange={(visible) =>
                  change(calendar, { visible }, `Couldn't ${visible ? "show" : "hide"} "${calendar.name}". Try again.`)
                }
                onRename={(name) => change(calendar, { name }, "Couldn't rename the calendar. Try again.")}
                onRecolor={(color) => change(calendar, { color }, "Couldn't change the colour. Try again.")}
                onDelete={() => removeLinked(calendar)}
              />
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

interface NewCalendarDialogProps {
  usedColors: readonly CalendarColor[];
  onCreate: (body: CalendarCreate) => Promise<void>;
  onClose: () => void;
}

function NewCalendarDialog({ usedColors, onCreate, onClose }: NewCalendarDialogProps) {
  const formId = useId();
  const [name, setName] = useState("");
  const [color, setColor] = useState<CalendarColor>(() => nextCalendarColor(usedColors));
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;
    const checked = checkCalendarName(name);
    if (!checked.ok) return setError(checked.error);
    setSaving(true);
    try {
      await onCreate({ name: checked.name, color, visible: true });
      onClose();
    } catch (failure) {
      setError(reason(failure, "Couldn't create the calendar. Try again."));
      setSaving(false);
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title="New calendar"
      size="small"
      dismissOnBackdrop={false}
      footer={
        <>
          <DialogCancel />
          <Button variant="primary" type="submit" form={formId} disabled={saving}>
            Create
          </Button>
        </>
      }
    >
      <form id={formId} className="flex flex-col gap-5 pt-1" onSubmit={(event) => void submit(event)} noValidate>
        <AuthField
          label="Name"
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            setError(undefined);
          }}
          maxLength={CALENDAR_NAME_MAX}
          error={error}
          autoComplete="off"
          data-autofocus=""
        />
        <div className="flex flex-col gap-2">
          <span className="text-label leading-tight font-semibold text-muted" aria-hidden="true">
            Colour
          </span>
          <ColorPicker value={color} onChange={setColor} label="Colour" />
        </div>
      </form>
    </Dialog>
  );
}
