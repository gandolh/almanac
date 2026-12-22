import {
  SEARCH_LIMIT,
  compareOccurrences,
  describeRepeat,
  occurrenceDate,
  type Calendar,
  type Occurrence,
} from "@almanac/shared";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { ApiError } from "../api";
import { displayTitle } from "../calendar/events";
import { Button } from "../components/Button";
import { Link } from "../components/Link";
import { showToast } from "../components/ui/Toast";
import { calendarColor, useCalendars } from "../data/calendars";
import { onOccurrencesChanged } from "../data/occurrences";
import { useSettings } from "../data/settings";
import { toApiError } from "../data/store";
import { RANGE_DASH, Temporal, formatDate, formatTime, weekdayShort, zonedOf } from "../dates";
import { viewRoute } from "../router";
import { normalizeQuery, searchEvents } from "./search-api";

export interface SearchResultsProps {
  query: string;
}

export function SearchResults({ query }: SearchResultsProps) {
  const { timeZone } = useSettings();
  const { calendars } = useCalendars();
  const q = normalizeQuery(query);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [round, setRound] = useState(0);
  const quiet = useRef(false);
  const shown = useRef<string | null>(null);

  useEffect(
    () =>
      onOccurrencesChanged((unasked) => {
        quiet.current = unasked;
        setRound((n) => n + 1);
      }),
    [],
  );

  useEffect(() => {
    if (q === "") return;
    const controller = new AbortController();
    const unasked = quiet.current;
    quiet.current = false;
    searchEvents(q, { signal: controller.signal }).then(
      (results) => {
        shown.current = q;
        setAnswer({ query: q, outcome: { kind: "results", results } });
      },
      (error: unknown) => {
        if (controller.signal.aborted) return;
        const failure = toApiError(error, "The search couldn't be completed.");
        // A refresh of results already on the screen keeps them.
        if (shown.current === q) {
          if (unasked || failure.code === "signed_out") return;
          showToast(failure.message, {
            type: "error",
            action: { label: "Try again", onAction: () => setRound((n) => n + 1) },
          });
          return;
        }
        shown.current = null;
        setAnswer({ query: q, outcome: { kind: "error", error: failure } });
      },
    );
    return () => controller.abort();
  }, [q, round]);

  if (q === "") return <ResultsMessage>Search your events by title, location or notes.</ResultsMessage>;

  const outcome = answer?.query === q ? answer.outcome : null;
  if (outcome === null) return <ResultsMessage role="status">Searching…</ResultsMessage>;
  if (outcome.kind === "error") {
    return (
      <ResultsMessage role="alert">
        <span>{outcome.error.message}</span>
        {outcome.error.code !== "validation" && (
          <Button
            onClick={() => {
              setAnswer(null);
              setRound((n) => n + 1);
            }}
          >
            Try again
          </Button>
        )}
      </ResultsMessage>
    );
  }
  return <ResultsView query={q} results={outcome.results} timeZone={timeZone} calendars={calendars} />;
}

interface Answer {
  query: string;
  outcome: { kind: "results"; results: readonly Occurrence[] } | { kind: "error"; error: ApiError };
}

function ResultsMessage({ role, children }: { role?: "status" | "alert"; children: ReactNode }) {
  return (
    <section
      className="mx-auto flex w-full max-w-search-content flex-1 items-start justify-center rounded-card border border-hairline bg-surface px-6 pt-[72px] pb-8 shadow-card max-md:px-gutter-phone max-md:pt-12 max-md:pb-6"
      aria-label="Search results"
    >
      <div
        className="flex flex-col items-center gap-4 text-center text-body leading-body wrap-anywhere text-muted"
        role={role}
      >
        {children}
      </div>
    </section>
  );
}

export interface ResultsViewProps {
  query: string;
  results: readonly Occurrence[];
  timeZone: string;
  calendars: readonly Calendar[];
}

export function ResultsView({ query, results, timeZone, calendars }: ResultsViewProps) {
  if (results.length === 0) {
    return <ResultsMessage role="status">{`No results for "${query}".`}</ResultsMessage>;
  }
  const byId = new Map(calendars.map((calendar) => [calendar.id, calendar]));
  return (
    <section
      className="mx-auto w-full max-w-search-content flex-none rounded-card border border-hairline bg-surface px-3 py-2 shadow-card max-md:px-gutter-phone max-md:py-1"
      aria-label="Search results"
    >
      <ol>
        {groupResults(results, timeZone).map((day) => (
          <li
            key={day.key}
            className="grid grid-cols-[var(--search-date-column)_minmax(0,1fr)] border-t border-divider py-2 first:border-t-0 max-md:grid-cols-[minmax(0,1fr)] max-md:pt-3 max-md:pb-1"
          >
            <h2 className="pt-3 pl-3 font-num text-meta font-semibold text-ink max-md:pt-0 max-md:pb-1 max-md:pl-0">
              <time dateTime={day.key}>{dateLabel(day.date)}</time>
            </h2>
            <ul>
              {day.items.map((occurrence) => (
                <li key={occurrence.id}>
                  <ResultRow
                    occurrence={occurrence}
                    day={day.date}
                    calendar={byId.get(occurrence.calendarId)}
                    timeZone={timeZone}
                  />
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
      {results.length >= SEARCH_LIMIT && (
        <p className="mt-4 px-3 text-small text-muted">
          Showing the first {SEARCH_LIMIT} results. Try more specific words.
        </p>
      )}
    </section>
  );
}

interface ResultRowProps {
  occurrence: Occurrence;
  day: Temporal.PlainDate;
  calendar: Calendar | undefined;
  timeZone: string;
}

function ResultRow({ occurrence, day, calendar, timeZone }: ResultRowProps) {
  const repeat = occurrence.repeat
    ? describeRepeat(occurrence.repeat, occurrence.originalStart ?? occurrence.start, timeZone)
    : null;
  const dot = calendar ? ({ "--calendar-color": calendarColor(calendar) } as CSSProperties) : undefined;
  return (
    <Link
      to={viewRoute("day", day)}
      className="grid grid-cols-[var(--size-search-dot)_var(--search-time-column)_minmax(0,1fr)] items-start gap-x-3 rounded-control px-3 py-2 text-meta leading-tight text-ink no-underline transition-[background-color] duration-(--duration-fast) ease-out hover:bg-hover hover:text-ink focus-visible:-outline-offset-2 active:bg-press max-md:min-h-(--size-touch) max-md:grid-cols-[var(--size-search-dot)_minmax(0,1fr)] max-md:gap-y-0.5 max-md:rounded-none max-md:px-0"
    >
      <span
        className="mt-1 size-search-dot rounded-pill bg-[var(--calendar-color,var(--color-muted))] [grid-area:1/1] max-md:mt-[3px] max-md:[grid-area:1/1/3/2]"
        style={dot}
        aria-hidden="true"
      />
      <span className="font-num font-medium whitespace-nowrap text-muted tabular-nums [grid-area:1/2]">
        {timeText(occurrence, timeZone)}
      </span>
      <span className="flex min-w-0 flex-col gap-0.5 [grid-area:1/3] max-md:[grid-area:2/2]">
        <span className="flex flex-wrap gap-x-3">
          <span className="font-semibold wrap-anywhere">{displayTitle(occurrence.title)}</span>
          {occurrence.location !== "" && <span className="wrap-anywhere text-muted">{occurrence.location}</span>}
        </span>
        {repeat !== null && <span className="text-small wrap-anywhere text-muted">{repeat}</span>}
      </span>
    </Link>
  );
}

export interface SearchDay {
  key: string;
  date: Temporal.PlainDate;
  items: Occurrence[];
}

export function groupResults(results: readonly Occurrence[], timeZone: string): SearchDay[] {
  const days: SearchDay[] = [];
  for (const occurrence of [...results].sort(compareOccurrences(timeZone))) {
    const key = occurrenceDate(occurrence, timeZone);
    const last = days.at(-1);
    if (last?.key === key) last.items.push(occurrence);
    else days.push({ key, date: Temporal.PlainDate.from(key), items: [occurrence] });
  }
  return days;
}

export function dateLabel(date: Temporal.PlainDate): string {
  return `${formatDate(date)}, ${weekdayShort(date.dayOfWeek)}`;
}

export function timeText(occurrence: Pick<Occurrence, "allDay" | "start" | "end">, timeZone: string): string {
  if (occurrence.allDay) return "All day";
  return `${formatTime(zonedOf(occurrence.start, timeZone))}${RANGE_DASH}${formatTime(zonedOf(occurrence.end, timeZone))}`;
}
