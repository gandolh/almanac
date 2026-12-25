import type { FastifyInstance, FastifyRequest } from "fastify";
import { sameOrigin, type AuthContext } from "../../../vendor/ward/ward-auth.js";
import { ApiError } from "../../lib/api-error.js";
import { loggedPath } from "../../lib/log.js";
import { sendError } from "../errors.js";

export function currentUserId(request: FastifyRequest): string {
  const auth: AuthContext | null = request.auth;
  if (auth === null) throw new ApiError("unauthorized", "Sign in to carry on.");
  return auth.user.id;
}

const SAFE_METHODS: ReadonlySet<string> = new Set(["GET", "HEAD", "OPTIONS"]);

export function crossOriginWrite(request: FastifyRequest, publicOrigin: string): boolean {
  return !SAFE_METHODS.has(request.method) && !sameOrigin(request, publicOrigin);
}

export interface OriginGuardOptions {
  publicOrigin: string;
  authRoutePrefix: string;
}

export function registerOriginGuard(app: FastifyInstance, { publicOrigin, authRoutePrefix }: OriginGuardOptions): void {
  app.addHook("onRequest", async (request, reply) => {
    if ((request.routeOptions.url ?? "").startsWith(`${authRoutePrefix}/`)) return;
    if (!crossOriginWrite(request, publicOrigin)) return;
    request.log.warn({ method: request.method, url: loggedPath(request.url) }, "cross-origin write refused");
    return sendError(reply, "forbidden", "Almanac only accepts changes from its own pages.");
  });
}
