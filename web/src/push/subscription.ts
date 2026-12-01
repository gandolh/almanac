import type { PushSubscriptionInput } from "@almanac/shared";
import { appBase } from "../base";
import { matchRoute, navigate } from "../router";

export type PushSupport =
  | "ok"
  /** An iPhone or iPad in a Safari tab: push needs Almanac on the Home Screen. */
  | "ios-home-screen"
  /** On the Home Screen, but an iOS older than 16.4, which has no web push. */
  | "ios-update"
  | "unsupported";

export interface PushEnvironment {
  userAgent: string;
  platform: string;
  maxTouchPoints: number;
  /** Running as an installed app (`display-mode: standalone`, or iOS's `navigator.standalone`). */
  standalone: boolean;
  serviceWorker: boolean;
  pushManager: boolean;
  notification: boolean;
}

export function isIos(env: Pick<PushEnvironment, "userAgent" | "platform" | "maxTouchPoints">): boolean {
  return /iPad|iPhone|iPod/.test(env.userAgent) || (env.platform === "MacIntel" && env.maxTouchPoints > 1);
}

export function pushSupport(env: PushEnvironment): PushSupport {
  const capable = env.serviceWorker && env.pushManager && env.notification;
  if (isIos(env)) {
    if (!env.standalone) return "ios-home-screen";
    return capable ? "ok" : "ios-update";
  }
  return capable ? "ok" : "unsupported";
}

export function readEnvironment(): PushEnvironment {
  const nav = navigator as Navigator & { standalone?: boolean };
  return {
    userAgent: nav.userAgent,
    platform: nav.platform,
    maxTouchPoints: nav.maxTouchPoints,
    standalone: window.matchMedia("(display-mode: standalone)").matches || nav.standalone === true,
    serviceWorker: "serviceWorker" in nav,
    pushManager: "PushManager" in window,
    notification: "Notification" in window,
  };
}

export function base64UrlToBytes(value: string): Uint8Array<ArrayBuffer> {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "="));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function sameKey(current: ArrayBuffer | null, key: Uint8Array): boolean {
  if (current === null || current.byteLength !== key.byteLength) return false;
  const bytes = new Uint8Array(current);
  return bytes.every((byte, i) => byte === key[i]);
}

export function subscriptionBody(json: PushSubscriptionJSON): PushSubscriptionInput | null {
  const p256dh = json.keys?.p256dh;
  const auth = json.keys?.auth;
  if (!json.endpoint || !p256dh || !auth) return null;
  return { endpoint: json.endpoint, expirationTime: json.expirationTime ?? null, keys: { p256dh, auth } };
}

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

const WORKER_WAIT_MS = 4000;

export async function pushRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (!("serviceWorker" in navigator)) return null;
  const existing = await navigator.serviceWorker.getRegistration(appBase());
  if (existing?.active) return existing;
  const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), WORKER_WAIT_MS));
  return Promise.race([navigator.serviceWorker.ready, timeout]);
}

export async function subscribeWith(
  registration: ServiceWorkerRegistration,
  publicKey: string,
): Promise<PushSubscription> {
  const key = base64UrlToBytes(publicKey);
  const existing = await registration.pushManager.getSubscription();
  if (existing !== null) {
    if (sameKey(existing.options.applicationServerKey, key)) return existing;
    await existing.unsubscribe();
  }
  return registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
}
