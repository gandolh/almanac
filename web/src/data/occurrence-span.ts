import type { Occurrence } from "@almanac/shared";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { isApiError } from "../api";
import { Temporal, formatTime, instantRange, type DateSpan } from "../dates";
import { fetchOccurrences, onOccurrencesChanged } from "./occurrences";

export type SpanStatus = "loading" | "ready" | "error";

export interface OccurrenceSpan {
  occurrences: readonly Occurrence[];
  status: SpanStatus;
  /** True when the rows are the server's answer for the range asked for, even after a refresh of it failed. */
  loaded: boolean;
  retry: () => void;
}

interface Answer {
  range: string;
  occurrences: readonly Occurrence[];
}

const NONE: readonly Occurrence[] = [];

export function useOccurrenceSpan(span: DateSpan, timeZone: string): OccurrenceSpan {
  const start = span.start.toString();
  const end = span.end.toString();
  const range = `${start}/${end}/${timeZone}`;
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [failed, setFailed] = useState<"asked" | "quiet" | null>(null);
  const quiet = useRef(false);
  const [asked, setAsked] = useState(range);
  const [version, setVersion] = useState(0);

  if (asked !== range) {
    setAsked(range);
    setFailed(null);
  }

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
    const { from, to } = instantRange(
      { start: Temporal.PlainDate.from(start), end: Temporal.PlainDate.from(end) },
      timeZone,
    );
    fetchOccurrences(from, to, { signal: controller.signal }).then(
      (found) => {
        if (controller.signal.aborted) return;
        setAnswer({ range: `${start}/${end}/${timeZone}`, occurrences: found });
        setFailed(null);
      },
      (error: unknown) => {
        if (controller.signal.aborted || isApiError(error, "signed_out")) return;
        setFailed((current) => (unasked && current !== "asked" ? "quiet" : "asked"));
      },
    );
    return () => controller.abort();
  }, [start, end, timeZone, version]);

  const retry = useCallback(() => {
    setFailed(null);
    setVersion((current) => current + 1);
  }, []);
  const loaded = answer?.range === range;
  // A quiet failure shows only where there are no rows to keep.
  const broken = failed === "asked" || (failed === "quiet" && !loaded);
  return {
    occurrences: loaded ? answer.occurrences : NONE,
    status: broken ? "error" : loaded ? "ready" : "loading",
    loaded,
    retry,
  };
}

const CLOCK_MS = 15_000;

function subscribeMinute(onChange: () => void): () => void {
  const timer = setInterval(onChange, CLOCK_MS);
  return () => clearInterval(timer);
}

export function useWallClock(timeZone: string): string {
  const read = useCallback(() => formatTime(Temporal.Now.instant().toZonedDateTimeISO(timeZone)), [timeZone]);
  return useSyncExternalStore(subscribeMinute, read, read);
}
