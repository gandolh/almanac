import type { FastifyBaseLogger } from "fastify";
import { syncLink, type LinkContext, type SyncOutcome } from "./service.js";

const TICK_MS = 60_000;
const LINKS_PER_TICK = 3;

export interface LinkSync {
  tick(signal?: AbortSignal): Promise<SyncOutcome[]>;
}

export function createLinkSync(ctx: LinkContext): LinkSync {
  const now = ctx.now ?? Date.now;
  return {
    async tick(signal) {
      const at = now();
      const outcomes: SyncOutcome[] = [];
      for (const link of ctx.links.claimDue(at, LINKS_PER_TICK)) {
        if (signal?.aborted) break;
        outcomes.push(await syncLink(ctx, link, at, signal));
      }
      return outcomes;
    },
  };
}

export interface LinkSyncTimer {
  stop(): Promise<void>;
}

export function startLinkSyncTimer(
  sync: LinkSync,
  log: Pick<FastifyBaseLogger, "error">,
  intervalMs = TICK_MS,
): LinkSyncTimer {
  const stopping = new AbortController();
  let running: Promise<void> | null = null;
  const interval = setInterval(() => {
    if (running !== null) return;
    running = sync
      .tick(stopping.signal)
      .then(
        () => undefined,
        (error: unknown) => log.error({ err: error }, "linked calendars tick failed"),
      )
      .finally(() => {
        running = null;
      });
  }, intervalMs);
  interval.unref();
  return {
    async stop() {
      clearInterval(interval);
      stopping.abort();
      await running;
    },
  };
}
