import type { Occurrence } from "@almanac/shared";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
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
  const [failed, setFailed] = useState(false);
  const [asked, setAsked] = useState(range);
  const [version, setVersion] = useState(0);

  if (asked !== range) {
    setAsked(range);
    setFailed(false);
  }

  useEffect(() => onOccurrencesChanged(() => setVersion((current) => current + 1)), []);

  useEffect(() => {
    const controller = new AbortController();
    const { from, to } = instantRange(
      { start: Temporal.PlainDate.from(start), end: Temporal.PlainDate.from(end) },
      timeZone,
    );
    fetchOccurrences(from, to, { signal: controller.signal }).then(
      (found) => {
        if (controller.signal.aborted) return;
        setAnswer({ range: `${start}/${end}/${timeZone}`, occurrences: found });
        setFailed(false);
      },
      (error: unknown) => {
        if (controller.signal.aborted || isApiError(error, "signed_out")) return;
        setFailed(true);
      },
    );
    return () => controller.abort();
  }, [start, end, timeZone, version]);

  const retry = useCallback(() => {
    setFailed(false);
    setVersion((current) => current + 1);
  }, []);
  const loaded = answer?.range === range;
  return {
    occurrences: loaded ? answer.occurrences : NONE,
    status: failed ? "error" : loaded ? "ready" : "loading",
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
