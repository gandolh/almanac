import { LINK_FETCH_TIMEOUT_MS, LINK_MAX_BYTES, type LinkErrorCode } from "@almanac/shared";
import { checkAddress } from "./address.js";
import { LinkError } from "./errors.js";

export type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

export type CalendarFetcher = (url: string, signal?: AbortSignal) => Promise<string>;

export interface FetcherOptions {
  fetch?: FetchLike;
  timeoutMs?: number;
  maxBytes?: number;
}

const CALENDAR_START = /^\uFEFF?[ \t]*BEGIN:VCALENDAR[ \t]*\r?$/im;

function statusError(status: number): LinkErrorCode {
  if (status === 404 || status === 410) return "not_found";
  if (status === 401 || status === 403) return "refused";
  return "unavailable";
}

async function readCapped(response: Response, maxBytes: number): Promise<string> {
  if (response.body === null) return "";
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let text = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel().catch(() => undefined);
        throw new LinkError("too_large");
      }
      text += decoder.decode(value, { stream: true });
    }
  } catch (error) {
    if (error instanceof LinkError) throw error;
    throw new LinkError("unavailable");
  }
  return text + decoder.decode();
}

export function createCalendarFetcher(options: FetcherOptions = {}): CalendarFetcher {
  const fetchImpl: FetchLike = options.fetch ?? ((url, init) => fetch(url, init));
  const timeoutMs = options.timeoutMs ?? LINK_FETCH_TIMEOUT_MS;
  const maxBytes = options.maxBytes ?? LINK_MAX_BYTES;

  return async (raw, stop) => {
    const { url } = checkAddress(raw);
    const timeout = AbortSignal.timeout(timeoutMs);
    const signal = stop === undefined ? timeout : AbortSignal.any([timeout, stop]);
    let response: Response;
    try {
      response = await fetchImpl(url, { redirect: "manual", signal, headers: { accept: "text/calendar" } });
    } catch {
      throw new LinkError("unavailable");
    }
    if (response.status !== 200) {
      await response.body?.cancel().catch(() => undefined);
      throw new LinkError(statusError(response.status));
    }
    const text = await readCapped(response, maxBytes);
    if (!CALENDAR_START.test(text)) throw new LinkError("not_calendar");
    return text;
  };
}
