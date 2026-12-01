import type { Occurrence } from "@almanac/shared";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { isApiError } from "../api";
import { Temporal, formatTime, instantRange, type DateSpan } from "../dates";
import { fetchOccurrences, onOccurrencesChanged } from "./occurrences";

export type SpanStatus = "loading" | "ready" | "error";

export interface OccurrenceSpan {
  occurrences: readonly Occurrence[];
  status: SpanStatus;
  retry: () => void;
}

export function useOccurrenceSpan(span: DateSpan, timeZone: string): OccurrenceSpan {
  const [occurrences, setOccurrences] = useState<readonly Occurrence[]>([]);
  const [status, setStatus] = useState<SpanStatus>("loading");
  const [version, setVersion] = useState(0);
  const start = span.start.toString();
  const end = span.end.toString();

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
        setOccurrences(found);
        setStatus("ready");
      },
      (error: unknown) => {
        if (controller.signal.aborted || isApiError(error, "signed_out")) return;
        setStatus("error");
      },
    );
    return () => controller.abort();
  }, [start, end, timeZone, version]);

  const retry = useCallback(() => {
    setStatus("loading");
    setVersion((current) => current + 1);
  }, []);
  return { occurrences, status, retry };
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
