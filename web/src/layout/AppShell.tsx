import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Temporal } from "temporal-polyfill";
import { PlusIcon } from "../components/icons";
import { Drawer } from "../components/ui/Drawer";
import { Toaster } from "../components/ui/Toast";
import { useWardResult } from "../../vendor/ward/ward-auth-react.js";
import { useSettings, useToday } from "../data/settings";
import { DEFAULT_VIEW, dateKey, rangeTitle, rangeTitleShort, stepDate, visibleRange, type View } from "../dates";
import { useEventEditor } from "../event/EventEditor";
import {
  SEARCH,
  SETTINGS,
  dateOfRoute,
  goBack,
  isViewRoute,
  lastViewRoute,
  navigate,
  pathFor,
  rememberViewRoute,
  replaceWithCanonical,
  usePathname,
  useQueryParam,
  useRoute,
  viewRoute,
  type Route,
} from "../router";
import { SearchResults } from "../search/SearchResults";
import { SettingsPage } from "../settings/SettingsPage";
import { YearView } from "../year/YearView";
import { runCommand } from "./commands";
import { useRangeFade } from "./range-fade";
import { useShortcuts, type Shortcut } from "./shortcuts";
import { useSwipe } from "./swipe";
import { Sidebar } from "./Sidebar";
import { TopBar, type BarLayout } from "./TopBar";
import { ViewBar } from "./ViewSwitcher";
import { WeekAgenda } from "./WeekAgenda";
import { useIsDesktop, useIsWide } from "../components/viewport";
import { cn } from "../lib/cn";

const CalendarArea = lazy(() => import("../calendar/CalendarArea").then((m) => ({ default: m.CalendarArea })));

export type Place =
  { kind: "view"; view: View; date: Temporal.PlainDate } | { kind: "search" } | { kind: "settings" } | { kind: "home" };

export function placeOf(route: Route): Place {
  if (route.name === "search") return { kind: "search" };
  if (route.name === "settings") return { kind: "settings" };
  if (isViewRoute(route)) {
    const date = dateOfRoute(route);
    if (date !== null) return { kind: "view", view: route.name, date };
  }
  return { kind: "home" };
}

export function documentTitle(place: Place): string {
  if (place.kind === "view") return `${rangeTitle(place.view, place.date)} · Almanac`;
  if (place.kind === "search") return "Search · Almanac";
  if (place.kind === "settings") return "Settings · Almanac";
  return "Almanac";
}

const COLUMN_KEY = "almanac.sidebar";

function readColumnPref(): boolean {
  try {
    return window.localStorage.getItem(COLUMN_KEY) !== "hidden";
  } catch {
    return true;
  }
}

function writeColumnPref(open: boolean): void {
  try {
    window.localStorage.setItem(COLUMN_KEY, open ? "shown" : "hidden");
  } catch {
    // Private mode or blocked storage: the column just won't remember.
  }
}

export function AppShell() {
  const route = useRoute();
  const pathname = usePathname();
  const query = useQueryParam("q");
  const desktop = useIsDesktop();
  const wide = useIsWide();
  const { status: settingsStatus } = useSettings();
  const today = useToday();
  const editor = useEventEditor();
  const place = useMemo(() => placeOf(route), [route]);
  const [columnOpen, setColumnOpen] = useState(readColumnPref);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const mainRef = useRef<HTMLElement>(null);

  const fallback = lastViewRoute();
  const fallbackDate = (fallback.name !== "home" && dateOfRoute(fallback)) || today;
  const view: View = place.kind === "view" ? place.view : fallback.name !== "home" ? fallback.name : DEFAULT_VIEW;
  const date = place.kind === "view" ? place.date : fallbackDate;

  useEffect(() => {
    if (place.kind === "home") {
      if (settingsStatus !== "loading") navigate(viewRoute(DEFAULT_VIEW, today), { replace: true });
      return;
    }
    const canonical =
      place.kind === "view" ? viewRoute(place.view, place.date) : place.kind === "settings" ? SETTINGS : SEARCH;
    if (pathname !== pathFor(canonical)) replaceWithCanonical(canonical);
  }, [place, pathname, settingsStatus, today]);

  const ward = useWardResult();
  const cameBackFromWard = ward.result !== undefined || ward.error !== undefined;
  const sentToSettings = useRef(false);
  useEffect(() => {
    if (!cameBackFromWard || sentToSettings.current) return;
    sentToSettings.current = true;
    if (place.kind !== "settings") navigate(SETTINGS, { replace: true });
  }, [cameBackFromWard, place.kind]);

  useEffect(() => {
    if (place.kind === "view") rememberViewRoute(viewRoute(place.view, place.date));
  }, [place]);

  useEffect(() => {
    document.title = documentTitle(place);
  }, [place]);

  const go = useCallback((to: View, on: Temporal.PlainDate) => navigate(viewRoute(to, on)), []);
  const closeDrawer = useCallback(() => setDrawerOpen(false), []);

  useShortcuts((shortcut: Shortcut) => {
    switch (shortcut.kind) {
      case "today":
        return go(view, today);
      case "view":
        return go(shortcut.view, date);
      case "step":
        if (place.kind === "view") go(view, stepDate(view, date, shortcut.by));
        return;
      case "command":
        runCommand(shortcut.name);
        return;
    }
  });

  useSwipe(mainRef, !desktop && place.kind === "view", (by) => go(view, stepDate(view, date, by)));
  const agenda = !desktop && place.kind === "view" && place.view === "week";
  const fade = useRangeFade(
    place.kind === "view" ? `${place.view} ${dateKey(visibleRange(place.view, place.date).start)}` : null,
  );

  const barLayout: BarLayout = wide ? "wide" : desktop ? "tablet" : "phone";
  const drawerShown = !wide && drawerOpen;
  const sidebar = (
    <Sidebar
      date={date}
      today={today}
      showDay={desktop}
      onPickDate={(picked) => {
        if (drawerShown) closeDrawer();
        go(view, picked);
      }}
    />
  );

  let main: ReactNode = null;
  if (place.kind === "search") main = <SearchResults query={query} />;
  else if (place.kind === "settings") main = <SettingsPage />;
  else if (place.kind === "view") {
    const shown = place.view;
    main =
      shown === "year" ? (
        <YearView
          year={place.date.year}
          fade={fade}
          onOpenDay={(day) => go("day", day)}
          onOpenMonth={(first) => go("month", first)}
        />
      ) : shown === "week" && !desktop ? (
        <WeekAgenda date={place.date} today={today} onNavigate={go} fade={fade} />
      ) : (
        <Suspense fallback={<div />}>
          <CalendarArea view={shown} date={place.date} onNavigate={go} fade={fade} />
        </Suspense>
      );
  }

  return (
    <div
      className={cn(
        "flex h-dvh flex-col overflow-hidden bg-ground",
        !desktop && "pt-[env(safe-area-inset-top)] leading-phone",
      )}
    >
      <a
        className="fixed top-3 left-3 z-[calc(var(--z-index-toast)+1)] translate-y-[calc(-100%-24px)] rounded-control bg-surface px-3.5 py-2.5 font-semibold no-underline focus-visible:translate-y-0 focus-visible:shadow-float"
        href="#main"
      >
        Skip to the calendar
      </a>
      <div className="flex-none">
        <TopBar
          view={place.kind === "view" ? place.view : null}
          date={date}
          today={today}
          title={
            place.kind === "view"
              ? (desktop ? rangeTitle : rangeTitleShort)(place.view, place.date)
              : place.kind === "search"
                ? "Search"
                : place.kind === "settings"
                  ? "Settings"
                  : ""
          }
          layout={barLayout}
          onBack={place.kind === "settings" ? () => goBack(lastViewRoute()) : undefined}
          sidebarOpen={wide ? columnOpen : drawerShown}
          menuButtonRef={menuButton}
          onMenu={() => {
            if (wide) {
              writeColumnPref(!columnOpen);
              setColumnOpen(!columnOpen);
            } else setDrawerOpen(true);
          }}
          onToday={() => go(view, today)}
          onStep={(by) => go(view, stepDate(view, date, by))}
        />
      </div>
      <div className="flex min-h-0 flex-1">
        {wide && place.kind !== "settings" && (
          <div
            className={cn(
              "flex-none overflow-hidden motion-safe:transition-[width,visibility] motion-safe:duration-220 motion-safe:ease-out",
              columnOpen ? "w-[calc(var(--width-sidebar)+28px)]" : "invisible w-3",
            )}
            inert={!columnOpen}
          >
            <aside
              id="sidebar"
              className={cn(
                "h-full w-[calc(var(--width-sidebar)+28px)] overflow-y-auto overscroll-contain pt-4 pb-7 pl-7",
                "motion-safe:transition-opacity motion-safe:duration-(--duration-fast) motion-safe:ease-out",
                columnOpen ? "motion-safe:delay-100" : "opacity-0",
              )}
              aria-label="Calendars"
            >
              {sidebar}
            </aside>
          </div>
        )}
        <main
          ref={mainRef}
          id="main"
          className={cn(
            "flex min-w-0 flex-1 flex-col overflow-auto focus:outline-none",
            desktop ? "p-4" : "p-2",
            wide && "pt-3 pr-7 pb-1",
            agenda && "p-0",
          )}
          tabIndex={-1}
        >
          {main}
        </main>
      </div>
      <Drawer open={drawerShown} onClose={closeDrawer} returnFocus={menuButton}>
        {sidebar}
      </Drawer>
      {!desktop && place.kind !== "settings" && (
        <>
          {!drawerShown && (
            <button
              type="button"
              className="fixed right-[max(16px,env(safe-area-inset-right))] bottom-[calc(var(--height-bottom-bar)+max(16px,env(safe-area-inset-bottom))+16px)] z-bar flex h-13 items-center justify-center gap-2 rounded-[14px] bg-accent pr-5 pl-4 text-action-large font-semibold text-on-accent shadow-card hover:bg-accent-press active:bg-accent-press max-[379px]:size-14 max-[379px]:rounded-[16px] max-[379px]:p-0"
              aria-label="Create"
              aria-keyshortcuts="c"
              onClick={() => editor.openCreate()}
            >
              <PlusIcon size={24} />
              <span className="max-[379px]:hidden">Create</span>
            </button>
          )}
          <div className="flex-none">
            <ViewBar view={place.kind === "view" ? place.view : null} date={date} />
          </div>
        </>
      )}
      <Toaster />
    </div>
  );
}
