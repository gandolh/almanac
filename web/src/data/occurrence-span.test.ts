// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Temporal, type DateSpan } from "../dates";
import { useOccurrenceSpan } from "./occurrence-span";
import { notifyOccurrencesChanged } from "./occurrences";

function week(start: string): DateSpan {
  const first = Temporal.PlainDate.from(start);
  return { start: first, end: first.add({ days: 7 }) };
}

const OCTOBER_12 = week("2026-10-12");
const OCTOBER_19 = week("2026-10-19");

function occurrence(title: string) {
  return {
    id: title,
    eventId: 1,
    seriesId: null,
    originalStart: null,
    calendarId: 1,
    title,
    location: "",
    notes: "",
    allDay: false,
    start: "2026-10-16T07:00:00Z",
    end: "2026-10-16T07:15:00Z",
    repeat: null,
    reminderMinutes: null,
  };
}

interface Held {
  answer(...titles: string[]): Promise<void>;
  fail(): Promise<void>;
}

let requests: Held[];

beforeEach(() => {
  requests = [];
  vi.stubGlobal("fetch", () => {
    let resolve: (response: Response) => void = () => {};
    let reject: (error: Error) => void = () => {};
    const promise = new Promise<Response>((done, failed) => {
      resolve = done;
      reject = failed;
    });
    const settle = (finish: () => void) =>
      act(async () => {
        finish();
        await new Promise((done) => setTimeout(done, 0));
      });
    requests.push({
      answer: (...titles) =>
        settle(() =>
          resolve(
            new Response(JSON.stringify({ occurrences: titles.map(occurrence) }), {
              headers: { "content-type": "application/json" },
            }),
          ),
        ),
      fail: () => settle(() => reject(new TypeError("offline"))),
    });
    return promise;
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function open(span: DateSpan = OCTOBER_12) {
  const hook = renderHook((asked: DateSpan) => useOccurrenceSpan(asked, "Europe/Bucharest"), { initialProps: span });
  const seen = () => ({
    status: hook.result.current.status,
    loaded: hook.result.current.loaded,
    titles: hook.result.current.occurrences.map((each) => each.title),
  });
  const next = () => {
    const request = requests.at(-1);
    if (!request) throw new Error("nothing was asked for");
    return request;
  };
  return { hook, seen, next };
}

describe("useOccurrenceSpan", () => {
  it("shows another range as loading, without the old range's rows", async () => {
    const { hook, seen, next } = open();
    expect(seen()).toEqual({ status: "loading", loaded: false, titles: [] });
    await next().answer("Standup");
    hook.rerender(OCTOBER_19);
    expect(seen()).toEqual({ status: "loading", loaded: false, titles: [] });
    await next().answer("Retro");
    expect(seen()).toEqual({ status: "ready", loaded: true, titles: ["Retro"] });
  });

  it("keeps the rows and stays ready while the same range is fetched again", async () => {
    const { seen, next } = open();
    await next().answer("Standup");
    act(() => notifyOccurrencesChanged());
    expect(requests).toHaveLength(2);
    expect(seen()).toEqual({ status: "ready", loaded: true, titles: ["Standup"] });
    await next().answer("Standup", "Retro");
    expect(seen()).toEqual({ status: "ready", loaded: true, titles: ["Standup", "Retro"] });
  });

  it("reports a range that never loaded as failed with no rows, and loads it on retry", async () => {
    const { hook, seen, next } = open();
    await next().answer("Standup");
    hook.rerender(OCTOBER_19);
    await next().fail();
    expect(seen()).toEqual({ status: "error", loaded: false, titles: [] });
    act(() => hook.result.current.retry());
    expect(seen()).toEqual({ status: "loading", loaded: false, titles: [] });
    await next().answer("Retro");
    expect(seen()).toEqual({ status: "ready", loaded: true, titles: ["Retro"] });
  });

  it("keeps the rows of a range whose refresh failed", async () => {
    const { seen, next } = open();
    await next().answer("Standup");
    act(() => notifyOccurrencesChanged());
    await next().fail();
    expect(seen()).toEqual({ status: "error", loaded: true, titles: ["Standup"] });
  });

  it("says nothing when a refresh nobody asked for fails", async () => {
    const { seen, next } = open();
    await next().answer("Standup");
    act(() => notifyOccurrencesChanged(true));
    expect(requests).toHaveLength(2);
    await next().fail();
    expect(seen()).toEqual({ status: "ready", loaded: true, titles: ["Standup"] });
  });

  it("still reports a range with no rows when such a refresh fails", async () => {
    const { seen, next } = open();
    act(() => notifyOccurrencesChanged(true));
    await next().fail();
    expect(seen()).toEqual({ status: "error", loaded: false, titles: [] });
  });

  it("keeps the message of a failed change through a failed quiet refresh", async () => {
    const { seen, next } = open();
    await next().answer("Standup");
    act(() => notifyOccurrencesChanged());
    await next().fail();
    act(() => notifyOccurrencesChanged(true));
    await next().fail();
    expect(seen()).toEqual({ status: "error", loaded: true, titles: ["Standup"] });
  });

  it("forgets a failure when another range is asked for", async () => {
    const { hook, seen, next } = open();
    await next().fail();
    hook.rerender(OCTOBER_19);
    expect(seen()).toEqual({ status: "loading", loaded: false, titles: [] });
  });
});
