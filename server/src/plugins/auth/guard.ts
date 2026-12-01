import type { FastifyInstance, FastifyRequest } from "fastify";
import type { AuthContext } from "../../../vendor/ward/ward-auth.js";
import { ApiError } from "../../lib/api-error.js";
import { sendError } from "../errors.js";

export function currentUserId(request: FastifyRequest): string {
  const auth: AuthContext | null = request.auth;
  if (auth === null) throw new ApiError("unauthorized", "Sign in to carry on.");
  return auth.user.id;
}

const SAFE_METHODS: ReadonlySet<string> = new Set(["GET", "HEAD", "OPTIONS"]);

export function crossOriginWrite(request: FastifyRequest, publicOrigin: string): boolean {
  if (SAFE_METHODS.has(request.method)) return false;
  const fetchSite = request.headers["sec-fetch-site"];
  if (fetchSite !== undefined && fetchSite !== "" && fetchSite !== "same-origin") return true;
  const origin = request.headers.origin;
  return origin !== undefined && origin !== "" && origin !== publicOrigin;
}

export interface OriginGuardOptions {
  publicOrigin: string;
  authRoutePrefix: string;
}

export function registerOriginGuard(app: FastifyInstance, { publicOrigin, authRoutePrefix }: OriginGuardOptions): void {
  app.addHook("onRequest", async (request, reply) => {
    if ((request.routeOptions.url ?? "").startsWith(`${authRoutePrefix}/`)) return;
    if (!crossOriginWrite(request, publicOrigin)) return;
    request.log.warn({ method: request.method, url: request.url }, "cross-origin write refused");
    return sendError(reply, "forbidden", "Almanac only accepts changes from its own pages.");
  });
}
