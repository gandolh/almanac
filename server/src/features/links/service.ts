import {
  LINKED_ALREADY,
  LINKS_MAX,
  LINK_DEFAULT_NAME,
  LINK_SYNC_INTERVAL_MS,
  SYNCED_JUST_NOW,
  TOO_MANY_LINKS,
  type Link,
  type LinkCreate,
  type LinkErrorCode,
} from "@almanac/shared";
import type { FastifyBaseLogger } from "fastify";
import type { Db } from "../../db/open.js";
import { ApiError } from "../../lib/api-error.js";
import type { CalendarStore } from "../calendars/index.js";
import type { EventStore } from "../events/index.js";
import type { SettingsStore } from "../settings/index.js";
import { checkAddress, kindOf } from "./address.js";
import { LinkError } from "./errors.js";
import { expandCalendar, type ExpandedCalendar } from "./expand.js";
import type { CalendarFetcher } from "./fetch.js";
import { contentHash } from "./hash.js";
import type { LinkRecord, LinkStore, LinkView } from "./store.js";
import { windowEnd, windowOf, type LinkWindow } from "./window.js";
import { writeRows } from "./write.js";

export interface LinkContext {
  db: Db;
  calendars: CalendarStore;
  events: EventStore;
  settings: SettingsStore;
  links: LinkStore;
  fetchCalendar: CalendarFetcher;
  log: Pick<FastifyBaseLogger, "info" | "warn">;
  now?: () => number;
}

export type SyncOutcome = "written" | "unchanged" | "gone" | "stopped" | LinkErrorCode;

const noSuchLink = () => new ApiError("not_found", "There is no such linked calendar.");

const isoOf = (ms: number | null) => (ms === null ? null : new Date(ms).toISOString());

function toLink(view: LinkView): Link {
  return {
    calendarId: view.calendarId,
    name: view.name,
    color: view.color,
    kind: kindOf(view.url),
    eventCount: view.eventCount,
    lastSyncedAt: isoOf(view.lastSyncedAt),
    lastError: view.lastError,
    lastErrorAt: isoOf(view.lastErrorAt),
    window: { from: view.windowFrom, to: windowEnd(view.windowFrom) },
  };
}

function viewOf(ctx: LinkContext, userId: string, calendarId: number): Link {
  const view = ctx.links.view(userId, calendarId);
  if (!view) throw noSuchLink();
  return toLink(view);
}

export function listLinks(ctx: LinkContext, userId: string): Link[] {
  return ctx.links.list(userId).map(toLink);
}

function isUniqueClash(error: unknown): boolean {
  const { code, message } = (error ?? {}) as { code?: unknown; message?: unknown };
  return code === "SQLITE_CONSTRAINT_UNIQUE" && typeof message === "string" && message.includes("calendar_links");
}

function refuseTaken(ctx: LinkContext, userId: string, url: string, own?: number): void {
  const taken = ctx.links.findByUrl(userId, url);
  if (taken && taken.calendarId !== own) throw new ApiError("conflict", LINKED_ALREADY);
}

function refuseOverLimit(ctx: LinkContext, userId: string): void {
  if (ctx.links.count(userId) >= LINKS_MAX) throw new ApiError("conflict", TOO_MANY_LINKS);
}

interface Fetched {
  hash: string;
  window: LinkWindow;
  expanded: ExpandedCalendar;
}

async function fetchAndExpand(ctx: LinkContext, url: string, timeZone: string, now: number): Promise<Fetched> {
  const text = await ctx.fetchCalendar(url);
  const window = windowOf(now, timeZone);
  const expanded = expandCalendar(text, window, timeZone);
  if (expanded.tooMany) throw new LinkError("too_many");
  return { hash: contentHash(text), window, expanded };
}

function noteSkipped(ctx: LinkContext, calendarId: number, expanded: ExpandedCalendar): void {
  if (expanded.skipped > 0) {
    ctx.log.info({ calendarId, skipped: expanded.skipped }, "linked calendar sync skipped events it can't read");
  }
}

export async function linkCalendar(ctx: LinkContext, userId: string, body: LinkCreate): Promise<Link> {
  const now = (ctx.now ?? Date.now)();
  const { url } = checkAddress(body.url);
  refuseTaken(ctx, userId, url);
  refuseOverLimit(ctx, userId);
  const { hash, window, expanded } = await fetchAndExpand(ctx, url, ctx.settings.get(userId).timeZone, now);

  try {
    const calendarId = ctx.db
      .transaction((): number => {
        refuseTaken(ctx, userId, url);
        refuseOverLimit(ctx, userId);
        const calendar = ctx.calendars.create(userId, { name: expanded.name ?? LINK_DEFAULT_NAME, color: body.color });
        ctx.links.insert({
          calendarId: calendar.id,
          userId,
          url,
          contentHash: hash,
          windowFrom: window.from,
          nextSyncAt: now + LINK_SYNC_INTERVAL_MS,
          lastSyncedAt: now,
          createdAt: new Date(now).toISOString(),
        });
        writeRows(ctx.events, userId, calendar.id, expanded.rows);
        return calendar.id;
      })
      .immediate();
    noteSkipped(ctx, calendarId, expanded);
    return viewOf(ctx, userId, calendarId);
  } catch (error) {
    if (isUniqueClash(error)) throw new ApiError("conflict", LINKED_ALREADY);
    throw error;
  }
}

export async function replaceAddress(ctx: LinkContext, userId: string, calendarId: number, raw: string): Promise<Link> {
  const now = (ctx.now ?? Date.now)();
  if (!ctx.links.get(userId, calendarId)) throw noSuchLink();
  const { url } = checkAddress(raw);
  refuseTaken(ctx, userId, url, calendarId);
  const { hash, window, expanded } = await fetchAndExpand(ctx, url, ctx.settings.get(userId).timeZone, now);

  try {
    ctx.db
      .transaction((): void => {
        if (!ctx.links.get(userId, calendarId)) throw noSuchLink();
        refuseTaken(ctx, userId, url, calendarId);
        ctx.links.setAddress(calendarId, url, now + LINK_SYNC_INTERVAL_MS);
        writeRows(ctx.events, userId, calendarId, expanded.rows);
        ctx.links.synced(calendarId, url, { contentHash: hash, windowFrom: window.from, at: now });
      })
      .immediate();
  } catch (error) {
    if (isUniqueClash(error)) throw new ApiError("conflict", LINKED_ALREADY);
    throw error;
  }
  noteSkipped(ctx, calendarId, expanded);
  return viewOf(ctx, userId, calendarId);
}

export async function syncLink(
  ctx: LinkContext,
  link: LinkRecord,
  now: number,
  signal?: AbortSignal,
): Promise<SyncOutcome> {
  const fail = (code: LinkErrorCode): SyncOutcome => {
    if (!ctx.links.failed(link.calendarId, link.url, code, now)) return "gone";
    ctx.log.warn({ calendarId: link.calendarId, code }, "linked calendar sync failed");
    return code;
  };

  let text: string;
  try {
    text = await ctx.fetchCalendar(link.url, signal);
  } catch (error) {
    if (signal?.aborted) return "stopped";
    return fail(error instanceof LinkError ? error.code : "unavailable");
  }

  const timeZone = ctx.settings.get(link.userId).timeZone;
  const window = windowOf(now, timeZone);
  const hash = contentHash(text);
  const current = ctx.links.find(link.calendarId);
  if (current === undefined || current.url !== link.url) return "gone";
  if (current.contentHash === hash && current.windowFrom === window.from) {
    ctx.links.synced(link.calendarId, link.url, { contentHash: hash, windowFrom: window.from, at: now });
    return "unchanged";
  }

  const expanded = expandCalendar(text, window, timeZone);
  if (expanded.tooMany) return fail("too_many");
  const written = ctx.db
    .transaction((): boolean => {
      const still = ctx.links.find(link.calendarId);
      if (still === undefined || still.url !== link.url) return false;
      writeRows(ctx.events, link.userId, link.calendarId, expanded.rows);
      return ctx.links.synced(link.calendarId, link.url, { contentHash: hash, windowFrom: window.from, at: now });
    })
    .immediate();
  if (!written) return "gone";
  noteSkipped(ctx, link.calendarId, expanded);
  return "written";
}

export async function syncNow(ctx: LinkContext, userId: string, calendarId: number): Promise<Link> {
  const now = (ctx.now ?? Date.now)();
  const claim = ctx.links.claimNow(userId, calendarId, now);
  if (claim === undefined) throw noSuchLink();
  if ("tooSoon" in claim) throw new ApiError("rate_limited", SYNCED_JUST_NOW);
  await syncLink(ctx, claim.claimed, now);
  return viewOf(ctx, userId, calendarId);
}
