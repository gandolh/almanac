import { useMemo, useSyncExternalStore } from "react";
import type { Temporal } from "temporal-polyfill";
import { appBase } from "./base";
import { dateFrom, isView, type View } from "./dates";

export type { View } from "./dates";

export const ROUTES = {
  home: "/",
  login: "/login",
  day: "/day/:y/:m/:d",
  week: "/week/:y/:m/:d",
  month: "/month/:y/:m/:d",
  year: "/year/:y/:m/:d",
  search: "/search",
  settings: "/settings",
} as const;

export type RouteName = keyof typeof ROUTES;

type ParamNames<P extends string> = P extends `${string}:${infer Name}/${infer Rest}`
  ? Name | ParamNames<`/${Rest}`>
  : P extends `${string}:${infer Name}`
    ? Name
    : never;

export type RouteParams<N extends RouteName> = { [K in ParamNames<(typeof ROUTES)[N]>]: string };

export type Route = { [N in RouteName]: { name: N; params: RouteParams<N> } }[RouteName];
export type RouteOf<N extends RouteName> = Extract<Route, { name: N }>;

export const HOME: RouteOf<"home"> = { name: "home", params: {} };
export const LOGIN: RouteOf<"login"> = { name: "login", params: {} };
export const SEARCH: RouteOf<"search"> = { name: "search", params: {} };
export const SETTINGS: RouteOf<"settings"> = { name: "settings", params: {} };

export function route<N extends RouteName>(name: N, params: RouteParams<N>): RouteOf<N> {
  return { name, params } as RouteOf<N>;
}

export type ViewRoute = RouteOf<View>;

export function viewRoute(view: View, date: Temporal.PlainDate): ViewRoute {
  return { name: view, params: { y: String(date.year), m: String(date.month), d: String(date.day) } };
}

export function isViewRoute(to: Route): to is ViewRoute {
  return isView(to.name);
}

const NUMBER = /^\d{1,4}$/;

export function dateOfRoute(to: ViewRoute): Temporal.PlainDate | null {
  const { y, m, d } = to.params;
  if (![y, m, d].every((part) => NUMBER.test(part))) return null;
  return dateFrom(Number(y), Number(m), Number(d));
}

type RouteTable = Readonly<Record<string, string>>;

function segments(path: string): string[] {
  return path.split("/").filter((segment) => segment !== "");
}

export function matchRoute(pathname: string, base: string = appBase(), table: RouteTable = ROUTES): Route | null {
  const root = base.replace(/\/+$/, "");
  if (pathname !== root && !pathname.startsWith(`${root}/`)) return null;
  const parts = segments(pathname.slice(root.length));

  for (const [name, pattern] of Object.entries(table)) {
    const expected = segments(pattern);
    if (expected.length !== parts.length) continue;
    const params: Record<string, string> = {};
    const matches = expected.every((segment, index) => {
      const part = parts[index] ?? "";
      if (!segment.startsWith(":")) return segment === part;
      const value = decode(part);
      if (value === null || value.trim() === "") return false;
      params[segment.slice(1)] = value;
      return true;
    });
    if (matches) return { name, params } as Route;
  }
  return null;
}

function decode(segment: string): string | null {
  try {
    return decodeURIComponent(segment);
  } catch {
    return null;
  }
}

export function pathFor(to: Route, base: string = appBase()): string {
  const pattern: string = ROUTES[to.name];
  const params = to.params as Record<string, string>;
  const filled = segments(pattern).map((segment) =>
    segment.startsWith(":") ? encodeURIComponent(params[segment.slice(1)] ?? "") : segment,
  );
  return `${base}${filled.join("/")}`;
}

export function queryString(query: Readonly<Record<string, string>> | undefined): string {
  if (query === undefined) return "";
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) if (value !== "") search.set(key, value);
  const text = search.toString();
  return text === "" ? "" : `?${text}`;
}

export function hrefFor(to: Route, query?: Readonly<Record<string, string>>, base: string = appBase()): string {
  return `${pathFor(to, base)}${queryString(query)}`;
}

export function sameRoute(a: Route, b: Route): boolean {
  return a.name === b.name && pathFor(a, "/") === pathFor(b, "/");
}

const NAVIGATE_EVENT = "almanac:navigate";

interface HistoryState {
  almanacDepth?: number;
  almanacFrom?: string;
}

function currentState(): HistoryState {
  return (window.history.state as HistoryState | null) ?? {};
}

function depth(): number {
  const { almanacDepth } = currentState();
  return typeof almanacDepth === "number" ? almanacDepth : 0;
}

export interface NavigateOptions {
  replace?: boolean;
  query?: Readonly<Record<string, string>>;
}

export function navigate(to: Route, options: NavigateOptions = {}): void {
  const href = hrefFor(to, options.query);
  if (options.replace) {
    window.history.replaceState({ ...currentState() } satisfies HistoryState, "", href);
  } else {
    if (`${window.location.pathname}${window.location.search}` === href) return;
    const entry: HistoryState = { almanacDepth: depth() + 1, almanacFrom: window.location.pathname };
    window.history.pushState(entry, "", href);
    window.scrollTo(0, 0);
  }
  window.dispatchEvent(new Event(NAVIGATE_EVENT));
}

export function navigateToSearch(query: string, options: { replace?: boolean } = {}): void {
  navigate(SEARCH, { ...options, query: { q: query } });
}

export function replaceWithCanonical(to: Route): void {
  const { search, hash } = window.location;
  window.history.replaceState({ ...currentState() } satisfies HistoryState, "", `${pathFor(to)}${search}${hash}`);
  window.dispatchEvent(new Event(NAVIGATE_EVENT));
}

export function goBack(to: Route = HOME): void {
  const { almanacFrom } = currentState();
  if (depth() > 0 && almanacFrom === pathFor(to)) window.history.back();
  else navigate(to);
}

let lastView: ViewRoute | null = null;

export function rememberViewRoute(to: ViewRoute): void {
  lastView = to;
}

export function lastViewRoute(): ViewRoute | RouteOf<"home"> {
  return lastView ?? HOME;
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener("popstate", onChange);
  window.addEventListener(NAVIGATE_EVENT, onChange);
  return () => {
    window.removeEventListener("popstate", onChange);
    window.removeEventListener(NAVIGATE_EVENT, onChange);
  };
}

function currentPathname(): string {
  return window.location.pathname;
}

function currentSearch(): string {
  return window.location.search;
}

export function usePathname(): string {
  return useSyncExternalStore(subscribe, currentPathname);
}

function useLocationSearch(): string {
  return useSyncExternalStore(subscribe, currentSearch, () => "");
}

export function useQueryParam(name: string): string {
  const search = useLocationSearch();
  return useMemo(() => new URLSearchParams(search).get(name) ?? "", [search, name]);
}

export function useMatchedRoute(): Route | null {
  const pathname = usePathname();
  return useMemo(() => matchRoute(pathname), [pathname]);
}

export function useRoute(): Route {
  return useMatchedRoute() ?? HOME;
}
