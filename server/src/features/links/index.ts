import type { FastifyInstance } from "fastify";
import type { Config } from "../../config.js";
import type { LinkContext } from "./service.js";
import { createLinkSync, startLinkSyncTimer } from "./tick.js";

export { createCalendarFetcher, type CalendarFetcher } from "./fetch.js";
export { linkRoutes } from "./routes.js";
export { createLinkStore } from "./store.js";

export type LinkSyncOptions = Omit<LinkContext, "log" | "now"> & { config: Pick<Config, "linkSync"> };

export function startLinkSync(app: FastifyInstance, ctx: LinkSyncOptions): void {
  if (!ctx.config.linkSync) {
    app.log.info("LINK_SYNC is off: this process doesn't refresh linked calendars.");
    return;
  }
  const timer = startLinkSyncTimer(createLinkSync({ ...ctx, log: app.log }), app.log);
  app.addHook("onClose", () => timer.stop());
}
