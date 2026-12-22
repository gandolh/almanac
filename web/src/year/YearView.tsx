import type { Occurrence } from "@almanac/shared";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { isApiError } from "../api";
import { MonthGrid } from "../components/MonthGrid";
import { Popover } from "../components/ui/Popover";
import { showToast } from "../components/ui/Toast";
import { useCalendars } from "../data/calendars";
import { fetchOccurrences, onOccurrencesChanged } from "../data/occurrences";
import { useSettings, useToday } from "../data/settings";
import { Temporal, dateKey, instantRange, monthName, sameDate, visibleRange, type DateSpan } from "../dates";
import { DayList } from "./DayList";
import { markedDays } from "./days";
import { cn } from "../lib/cn";

const MONTHS_CLASS = [
  "grid grid-cols-[minmax(0,1fr)] justify-items-center gap-x-6 gap-y-5",
  "@min-[472px]/year:grid-cols-[repeat(2,minmax(0,1fr))] @min-[720px]/year:grid-cols-[repeat(3,minmax(0,1fr))] @min-[968px]/year:grid-cols-[repeat(4,minmax(0,1fr))]",
  "@max-[472px]/year:[--size-year-cell:min(44px,calc(100cqw/7))] @max-[472px]/year:[--size-year-day:calc(var(--size-year-cell)-4px)]",
].join(" ");

export interface YearViewProps {
  year: number;
  fade?: string;
  onOpenDay(date: Temporal.PlainDate): void;
  onOpenMonth(date: Temporal.PlainDate): void;
}

function yearSpan(year: number): DateSpan {
  return visibleRange("year", Temporal.PlainDate.from({ year, month: 1, day: 1 }));
}

export function YearView({ year, fade, onOpenDay, onOpenMonth }: YearViewProps) {
  const today = useToday();
  const { timeZone } = useSettings();
  const { calendars } = useCalendars();
  const occurrences = useYearOccurrences(year, timeZone);
  const rootRef = useRef<HTMLElement>(null);
  const titleId = useId();
  const [picked, setPicked] = useState<{ date: Temporal.PlainDate; anchor: Element } | null>(null);

  const place = `${year}/${timeZone}`;
  const [shownAt, setShownAt] = useState(place);
  if (shownAt !== place) {
    setShownAt(place);
    setPicked(null);
  }

  const marked = useMemo(
    () => markedDays(occurrences, calendars, timeZone, yearSpan(year)),
    [occurrences, calendars, timeZone, year],
  );

  const pickDay = (date: Temporal.PlainDate) => {
    if (picked && sameDate(picked.date, date)) {
      setPicked(null);
      return;
    }
    const anchor = rootRef.current?.querySelector(`button[data-date="${dateKey(date)}"]`);
    if (anchor) setPicked({ date, anchor });
  };

  return (
    <section
      ref={rootRef}
      className="@container/year min-h-0 flex-1 overflow-auto rounded-card border border-hairline bg-surface px-6 pt-4 pb-5 shadow-card"
      aria-label="Year view"
    >
      <div className={cn(MONTHS_CLASS, fade)}>
        {Array.from({ length: 12 }, (_, index) => (
          <YearMonth
            key={index}
            month={Temporal.PlainYearMonth.from({ year, month: index + 1 })}
            today={today}
            marked={marked}
            onPickDay={pickDay}
            onOpenMonth={onOpenMonth}
          />
        ))}
      </div>
      {picked && (
        <Popover
          anchor={picked.anchor}
          onClose={() => setPicked(null)}
          labelledBy={titleId}
          className="w-(--width-day-popover)"
        >
          <DayList
            date={picked.date}
            occurrences={occurrences}
            calendars={calendars}
            timeZone={timeZone}
            titleId={titleId}
            onOpenDay={onOpenDay}
          />
        </Popover>
      )}
    </section>
  );
}

interface YearMonthProps {
  month: Temporal.PlainYearMonth;
  today: Temporal.PlainDate;
  marked: ReadonlySet<string>;
  onPickDay(date: Temporal.PlainDate): void;
  onOpenMonth(date: Temporal.PlainDate): void;
}

function YearMonth({ month, today, marked, onPickDay, onOpenMonth }: YearMonthProps) {
  const titleId = useId();
  return (
    <div className="flex w-[calc(var(--size-year-cell)*7)] flex-col gap-1">
      <button
        type="button"
        id={titleId}
        className="h-7 self-stretch rounded-control bg-transparent px-1.5 text-left text-body font-semibold text-ink transition-[background-color] duration-(--duration-fast) ease-out hover:bg-hover"
        onClick={() => onOpenMonth(month.toPlainDate({ day: 1 }))}
      >
        {monthName(month.month)}
      </button>
      <MonthGrid month={month} today={today} marked={marked} onPickDay={onPickDay} size="year" labelledBy={titleId} />
    </div>
  );
}

function useYearOccurrences(year: number, timeZone: string): readonly Occurrence[] {
  const [occurrences, setOccurrences] = useState<readonly Occurrence[]>([]);
  const [version, setVersion] = useState(0);
  const quiet = useRef(false);
  const shown = useRef<string | null>(null);

  useEffect(
    () =>
      onOccurrencesChanged((unasked) => {
        quiet.current = unasked;
        setVersion((current) => current + 1);
      }),
    [],
  );

  useEffect(() => {
    const controller = new AbortController();
    const unasked = quiet.current;
    quiet.current = false;
    const range = `${year}/${timeZone}`;
    const { from, to } = instantRange(yearSpan(year), timeZone);
    fetchOccurrences(from, to, { signal: controller.signal }).then(
      (found) => {
        if (controller.signal.aborted) return;
        shown.current = range;
        setOccurrences(found);
      },
      (error: unknown) => {
        if (controller.signal.aborted || isApiError(error, "signed_out")) return;
        if (unasked && shown.current === range) return;
        showToast(isApiError(error) ? error.message : "Your events couldn't be loaded.", {
          type: "error",
          action: { label: "Try again", onAction: () => setVersion((current) => current + 1) },
        });
      },
    );
    return () => controller.abort();
  }, [year, timeZone, version]);

  return occurrences;
}
