import { REPEAT_COUNT_MAX, WEEKDAYS, type Weekday } from "@almanac/shared";
import { useId } from "react";
import { ToggleGroup, ToggleItem } from "../components/ui/ToggleGroup";
import { WEEKDAY_INITIALS, WEEKDAY_NAMES } from "../dates";
import {
  chooseEnd,
  choosePreset,
  repeatOptions,
  toggleDay,
  type RepeatDraft,
  type RepeatEndKind,
  type RepeatPreset,
} from "./editor-state";
import { cn } from "../lib/cn";
import { ERROR, HINT, INPUT, SELECT, SELECT_WIDE } from "./looks";

export interface RepeatPickerProps {
  repeat: RepeatDraft;
  labelDate: string;
  startDate: string;
  timeZone: string;
  summary?: string | null;
  error?: string;
  onChange: (next: RepeatDraft) => void;
}

const END_LABELS: Record<RepeatEndKind, string> = { never: "Never", until: "On", count: "After" };

export function RepeatPicker({ repeat, labelDate, startDate, timeZone, summary, error, onChange }: RepeatPickerProps) {
  const noteId = useId();
  const repeating = repeat.preset !== "none";
  const detail = summary && (repeat.preset === "custom" || repeat.end !== "never") ? summary : null;
  const note = error ?? detail;
  return (
    <div className="flex flex-col gap-2">
      <select
        className={SELECT_WIDE}
        aria-label="Repeat"
        aria-describedby={note ? noteId : undefined}
        value={repeat.preset}
        onChange={(event) => onChange(choosePreset(repeat, event.target.value as RepeatPreset, startDate))}
      >
        {repeatOptions(labelDate, timeZone).map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>

      {repeat.preset === "custom" && (
        <ToggleGroup<Weekday>
          multiple
          label="Repeat on"
          className="flex flex-wrap gap-1"
          value={repeat.days}
          onValueChange={(days) => {
            const changed = WEEKDAYS.find((day) => days.includes(day) !== repeat.days.includes(day));
            if (changed) onChange(toggleDay(repeat, changed));
          }}
        >
          {WEEKDAYS.map((day, index) => (
            <ToggleItem
              key={day}
              value={day}
              className="flex size-day-toggle items-center justify-center rounded-pill bg-field p-0 text-label font-semibold text-ink-2 hover:bg-control-hover data-pressed:bg-accent data-pressed:text-on-accent data-pressed:hover:bg-accent max-md:size-9"
              aria-label={WEEKDAY_NAMES[index]}
              title={WEEKDAY_NAMES[index]}
            >
              {WEEKDAY_INITIALS[index]}
            </ToggleItem>
          ))}
        </ToggleGroup>
      )}

      {repeating && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-meta text-ink-2">Ends</span>
          <select
            className={cn(SELECT, "w-24")}
            aria-label="Repeat ends"
            value={repeat.end}
            onChange={(event) => onChange(chooseEnd(repeat, event.target.value as RepeatEndKind, startDate))}
          >
            {(Object.keys(END_LABELS) as RepeatEndKind[]).map((kind) => (
              <option key={kind} value={kind}>
                {END_LABELS[kind]}
              </option>
            ))}
          </select>
          {repeat.end === "until" && (
            <input
              type="date"
              className={cn(INPUT, "w-date-field")}
              aria-label="Repeat ends on"
              aria-invalid={error !== undefined || undefined}
              value={repeat.until}
              onChange={(event) => onChange({ ...repeat, until: event.target.value })}
            />
          )}
          {repeat.end === "count" && (
            <>
              <input
                type="number"
                className={cn(INPUT, "w-count-field")}
                aria-label="Number of occurrences"
                aria-invalid={error !== undefined || undefined}
                min={1}
                max={REPEAT_COUNT_MAX}
                step={1}
                inputMode="numeric"
                value={repeat.count}
                onChange={(event) => onChange({ ...repeat, count: event.target.value })}
              />
              <span className="text-meta text-ink-2" aria-hidden="true">
                occurrences
              </span>
            </>
          )}
        </div>
      )}

      {note !== null && (
        <p id={noteId} className={error ? ERROR : HINT} role={error ? "alert" : undefined}>
          {note}
        </p>
      )}
    </div>
  );
}
