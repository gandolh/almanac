import { appBase } from "../base";
import { matchRoute, navigate } from "../router";
import { pushRegistration as registrationFor } from "../../vendor/push/push.js";

export {
  base64UrlToBytes,
  isIos,
  pushSupport,
  readEnvironment,
  sameKey,
  subscribeWith,
  subscriptionBody,
} from "../../vendor/push/push.js";
export type { PushEnvironment } from "../../vendor/push/push.js";

export function workerUrl(base: string = appBase()): string {
  return `${base}sw.js`;
}

export function openRequestPath(data: unknown, origin: string, base: string = appBase()): string | null {
  const { type, url } = (data ?? {}) as { type?: unknown; url?: unknown };
  if (type !== "almanac:open" || typeof url !== "string" || !URL.canParse(url)) return null;
  const target = new URL(url);
  if (target.origin !== origin || !target.pathname.startsWith(base)) return null;
  return `${target.pathname}${target.search}`;
}

export function registerWorker(): void {
  if (!("serviceWorker" in navigator)) return;
  navigator.serviceWorker.register(workerUrl(), { scope: appBase() }).catch(() => undefined);
  navigator.serviceWorker.addEventListener("message", (event: MessageEvent) => {
    const path = openRequestPath(event.data, window.location.origin);
    if (path === null) return;
    const route = matchRoute(new URL(path, window.location.origin).pathname);
    if (route) navigate(route);
    else window.location.assign(path);
  });
}

export function pushRegistration(): Promise<ServiceWorkerRegistration | null> {
  return registrationFor(appBase());
}
