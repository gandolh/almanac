import type { EditScope, Occurrence } from "@almanac/shared";
import FullCalendar, {
  type CalendarApi,
  type CalendarOptions,
  type CalendarRef,
  type DateSelectInfo,
  type EventChangeInfo,
  type EventClickInfo,
  type EventInput,
  type EventSourceFuncInfo,
  type MoreLinkHandler,
  type NowIndicatorHeaderInfo,
  type PluginInput,
} from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/react/daygrid";
import interactionPlugin from "@fullcalendar/react/interaction";
import enGbLocale from "@fullcalendar/react/locales/en-gb";
import timeGridPlugin from "@fullcalendar/react/timegrid";
import monarchTheme from "@fullcalendar/react/themes/monarch";
import "./fullcalendar.css";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { isApiError } from "../api";
import { showToast } from "../components/ui/Toast";
import { currentCalendars, useCalendars } from "../data/calendars";
import { fetchOccurrences, onOccurrencesChanged, updateEvent } from "../data/occurrences";
import { useSettings } from "../data/settings";
import { Temporal, VIEW_LABELS, dateKey, formatTime, wireInstant, type CalendarView, type View } from "../dates";
import { DetailsPopover } from "../event/DetailsPopover";
import { useEventEditor, type EventEditor } from "../event/EventEditor";
import { askScope } from "../event/scope";
import { useResolvedTheme } from "../layout/theme";
import { dayHeaderContent, eventContent, eventTimeText, slotLabel } from "./content";
import {
  VIEW_TYPES,
  clickEnd,
  moveChanges,
  occurrenceOf,
  occurrencePatch,
  plainDateOf,
  toEventInputs,
  wireSpan,
  type WireSpan,
} from "./events";
import { holdSelection } from "./selection";
import { cn } from "../lib/cn";

export interface CalendarAreaProps {
  view: CalendarView;
  date: Temporal.PlainDate;
  onNavigate(view: View, date: Temporal.PlainDate): void;
  fade?: string;
}

export function CalendarArea({ view, date, onNavigate, fade }: CalendarAreaProps) {
  const { timeZone } = useSettings();
  const colorScheme = useResolvedTheme();
  const { calendars } = useCalendars();
  const editor = useEventEditor();
  const calendarRef = useRef<CalendarRef>(null);
  const rootRef = useRef<HTMLElement>(null);
  const [details, setDetails] = useState<Details | null>(null);
  const place = `${view}/${dateKey(date)}`;
  const [shownAt, setShownAt] = useState(place);
  if (shownAt !== place) {
    setShownAt(place);
    setDetails(null);
  }

  const latest = useRef<Latest>({ onNavigate, editor, timeZone });
  useLayoutEffect(() => {
    latest.current = { onNavigate, editor, timeZone };
  });

  const [mounted] = useState(createGate);
  useEffect(() => mounted.open(), [mounted]);

  const fetched = useRef<{ key: string; request: Promise<Occurrence[]>; unasked: boolean } | null>(null);
  const answered = useRef<{ key: string; occurrences: Occurrence[] } | null>(null);
  const quiet = useRef(false);
  const events = useCallback(
    async (info: EventSourceFuncInfo): Promise<EventInput[]> => {
      const from = wireInstant(Temporal.Instant.fromEpochMilliseconds(info.start.getTime()));
      const to = wireInstant(Temporal.Instant.fromEpochMilliseconds(info.end.getTime()));
      const key = `${from}/${to}`;
      if (fetched.current?.key !== key) {
        fetched.current = { key, request: fetchOccurrences(from, to), unasked: quiet.current };
        quiet.current = false;
      }
      const kept = fetched.current;
      try {
        const occurrences = await kept.request;
        await mounted.opened;
        answered.current = { key, occurrences };
        return toEventInputs(occurrences, currentCalendars());
      } catch (error) {
        if (fetched.current === kept) fetched.current = null;
        await mounted.opened;
        const before = answered.current;
        if (kept.unasked && before?.key === key) return toEventInputs(before.occurrences, currentCalendars());
        throw error;
      }
    },
    [mounted],
  );

  const api = useCallback((): CalendarApi | null => calendarRef.current?.getApi() ?? null, []);

  useEffect(() => {
    const calendar = api();
    if (!calendar) return;
    const type = VIEW_TYPES[view];
    if (calendar.view.type !== type) calendar.changeView(type, dateKey(date));
    else calendar.gotoDate(dateKey(date));
  }, [api, view, date]);

  useEffect(
    () =>
      onOccurrencesChanged((unasked) => {
        quiet.current = unasked;
        fetched.current = null;
        api()?.refetchEvents();
      }),
    [api],
  );

  const drawn = useRef(false);
  useEffect(() => {
    if (drawn.current) api()?.refetchEvents();
    drawn.current = true;
  }, [api, calendars, timeZone]);

  useEffect(() => holdSelection(() => api()?.unselect()), [api]);

  const selected = useRef<WireSpan | null>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      if (!target?.closest(".cal-mirror") && target?.closest("[data-no-swipe], a, button, [role=button], [role=link]"))
        return;
      if (!onSelection(root, event.clientX, event.clientY)) return;
      event.stopPropagation();
      const span = selected.current;
      if (span && event.button === 0) {
        event.preventDefault();
        const anchor = selectionElement(root) ?? pointRect({ x: event.clientX, y: event.clientY });
        if (anchor) latest.current.editor.openQuickCreate({ ...span, anchor });
      }
    };
    root.addEventListener("pointerdown", onPointerDown, true);
    return () => root.removeEventListener("pointerdown", onPointerDown, true);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || selected.current === null) return;
      if (document.querySelector("[role=dialog]:not([data-ending-style]), dialog[open]")) return;
      api()?.unselect();
    };
    document.addEventListener("keydown", onKeyDown, true);
    return () => document.removeEventListener("keydown", onKeyDown, true);
  }, [api]);

  const select = useCallback((info: DateSelectInfo) => {
    const span = selectionMade(info, latest.current, rootRef.current);
    if (span) selected.current = span;
  }, []);
  const unselected = useCallback(() => {
    selected.current = null;
  }, []);
  const eventClick = useCallback((info: EventClickInfo) => {
    info.jsEvent.preventDefault();
    const occurrence = occurrenceOf(info.event);
    if (occurrence) setDetails({ occurrence, anchor: info.el });
  }, []);
  const eventMoved = useCallback((info: EventChangeInfo) => void saveMove(info, latest.current.timeZone), []);
  const closeDetails = useCallback(() => setDetails(null), []);
  const navLinkDayClick = useCallback((day: Date) => {
    latest.current.onNavigate("day", plainDateOf(day, latest.current.timeZone));
  }, []);
  const moreLinkClick = useCallback((info: Parameters<MoreLinkHandler>[0]) => {
    latest.current.onNavigate("day", plainDateOf(info.date, latest.current.timeZone));
    return VIEW_TYPES.day;
  }, []);
  const nowChip = useCallback(
    (info: NowIndicatorHeaderInfo) =>
      formatTime(
        Temporal.Instant.fromEpochMilliseconds(info.date.getTime()).toZonedDateTimeISO(latest.current.timeZone),
      ),
    [],
  );
  const fetchFailed = useCallback((error: unknown) => fetchFailure(error, () => api()?.refetchEvents()), [api]);

  return (
    <section
      ref={rootRef}
      className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-card border border-hairline bg-surface shadow-card"
      aria-label={`${VIEW_LABELS[view]} view`}
      data-view={view}
    >
      <FullCalendar
        ref={calendarRef}
        plugins={PLUGINS}
        {...OPTIONS}
        className={cn(OPTIONS.className, fade)}
        colorScheme={colorScheme}
        nowIndicatorHeaderContent={nowChip}
        initialView={VIEW_TYPES[view]}
        initialDate={dateKey(date)}
        timeZone={timeZone}
        events={events}
        eventSourceFailure={fetchFailed}
        select={select}
        unselect={unselected}
        eventClick={eventClick}
        eventDrop={eventMoved}
        eventResize={eventMoved}
        eventDragStart={closeDetails}
        eventResizeStart={closeDetails}
        navLinkDayClick={navLinkDayClick}
        moreLinkClick={moreLinkClick}
      />
      {details && (
        <DetailsPopover occurrence={details.occurrence} anchor={details.anchor} onClose={() => setDetails(null)} />
      )}
    </section>
  );
}

const PLUGINS: PluginInput[] = [dayGridPlugin, timeGridPlugin, interactionPlugin, monarchTheme];

const SNAP_MS = 15 * 60_000;

const OPTIONS: CalendarOptions = {
  locale: enGbLocale,
  firstDay: 1,
  headerToolbar: false,
  height: "100%",
  className: "min-h-0 flex-1 font-sans text-event leading-tight text-ink",
  borderless: true,
  slotDuration: "00:30:00",
  snapDuration: "00:15:00",
  slotHeaderInterval: "01:00:00",
  slotHeaderFormat: slotLabel,
  slotHeaderInnerClass: "top-[-0.5em] my-0 font-num text-mini leading-none font-medium text-muted",
  slotLaneClass: (info) => (info.isMinor ? "border-hairline/30" : undefined),
  slotHeaderClass: (info) => (info.isMinor ? "border-transparent" : undefined),
  slotMinHeight: 24,
  dayHeaderClass: (info) => (info.isToday ? "bg-accent-tint" : undefined),
  dayLaneClass: (info) => (info.isToday ? "bg-accent-tint/40" : undefined),
  nowIndicatorDotClass: "hidden",
  nowIndicatorLineClass: "border-t-2",
  nowIndicatorHeaderClass:
    "m-0 rounded-[6px] bg-now-line px-[5px] py-0.5 font-num text-label leading-4 font-semibold text-on-now",
  scrollTime: "07:45:00",
  scrollTimeReset: false,
  nowIndicator: true,
  eventTitleClass: "min-w-0 overflow-hidden text-ellipsis whitespace-nowrap",
  eventTimeClass: "shrink-0 whitespace-nowrap",
  eventClass: (info) => (info.isMirror ? "cal-mirror shadow-raised" : undefined),
  rowEventClass: "rounded-event text-event font-semibold",
  columnEventClass: "@container/ev rounded-event",
  columnEventInnerClass: "h-full min-w-0 p-0",
  eventMinHeight: 24,
  eventShortHeight: 40,
  eventContent,
  eventTimeFormat: eventTimeText,
  allDayText: "All day",
  allDayHeaderInnerClass: "text-mini text-muted",
  dayHeaderContent,
  dayCellTopInnerClass: "rounded-[8px] font-num font-medium",
  fixedWeekCount: false,
  moreLinkText: (count: number) => `${count} more`,
  navLinks: true,
  editable: true,
  selectable: true,
  selectMirror: true,
  forceEventDuration: true,
  unselectCancel: "[role=dialog], dialog",
  highlightClass: "cal-highlight",
  eventDidMount: (info) => {
    info.el.dataset.noSwipe = "";
  },
  views: {
    timeGrid: {
      dayHeaderFormat: { weekday: "short", day: "numeric" },
      navLinkClass:
        "m-0 rounded-control focus-visible:outline-2 focus-visible:outline-solid focus-visible:-outline-offset-2 focus-visible:outline-focus-ring",
      dayCellClass: "bg-field",
      allDayHeaderClass: "bg-field",
      dayCellBottomClass: "h-1 min-h-0",
    },
    timeGridDay: { dayHeaderAlign: "start" },
    dayGridMonth: { dayHeaderFormat: { weekday: "short" }, dayMaxEvents: true, eventDurationEditable: false },
  },
};

interface Latest {
  onNavigate: CalendarAreaProps["onNavigate"];
  editor: EventEditor;
  timeZone: string;
}

interface Details {
  occurrence: Occurrence;
  anchor: Element;
}

function selectionMade(info: DateSelectInfo, latest: Latest, root: HTMLElement | null): WireSpan | null {
  const longer = clickEnd(info.start, info.end, info.allDay, SNAP_MS);
  if (longer !== null) {
    info.view.calendar.select({ start: info.start, end: longer, allDay: false });
    return null;
  }
  const span = wireSpan(info.start, info.end, info.allDay, latest.timeZone);
  const pointer = pointerOf(info.jsEvent);
  requestAnimationFrame(() => {
    const anchor = selectionElement(root) ?? pointRect(pointer) ?? root?.getBoundingClientRect();
    if (anchor) latest.editor.openQuickCreate({ ...span, anchor });
  });
  return span;
}

async function saveMove(info: EventChangeInfo, timeZone: string): Promise<void> {
  const occurrence = occurrenceOf(info.event);
  const start = info.event.start;
  if (!occurrence || !start) {
    info.revert();
    return;
  }
  const span = wireSpan(start, info.event.end, info.event.allDay, timeZone);
  let scope: EditScope | null = null;
  if (occurrence.seriesId !== null) {
    scope = await askScope({ action: "edit", allowThis: true });
    if (scope === null) {
      info.revert();
      return;
    }
  }
  try {
    await updateEvent(occurrence.eventId, occurrencePatch(occurrence, moveChanges(occurrence, span), scope));
  } catch (error) {
    info.revert();
    if (!isApiError(error, "signed_out")) {
      showToast(isApiError(error) ? error.message : "The event couldn't be moved. Try again.", { type: "error" });
    }
  }
}

function fetchFailure(error: unknown, retry: () => void): void {
  if (isApiError(error, "signed_out")) return;
  showToast(isApiError(error) ? error.message : "Your events couldn't be loaded.", {
    type: "error",
    action: { label: "Try again", onAction: retry },
  });
}

function pointerOf(event: UIEvent | null): { x: number; y: number } | null {
  const at = event as Partial<MouseEvent> | null;
  return typeof at?.clientX === "number" && typeof at.clientY === "number" ? { x: at.clientX, y: at.clientY } : null;
}

function selectionElement(root: HTMLElement | null): Element | null {
  return root?.querySelector(".cal-mirror") ?? root?.querySelector(".cal-highlight") ?? null;
}

function onSelection(root: HTMLElement, x: number, y: number): boolean {
  for (const shade of root.querySelectorAll(".cal-highlight")) {
    const box = shade.getBoundingClientRect();
    if (x >= box.left && x < box.right && y >= box.top && y < box.bottom) return true;
  }
  return false;
}

function pointRect(point: { x: number; y: number } | null): DOMRect | null {
  return point ? new DOMRect(point.x, point.y, 0, 0) : null;
}

function createGate(): { opened: Promise<void>; open: () => void } {
  let open = () => {};
  const opened = new Promise<void>((resolve) => {
    open = resolve;
  });
  return { opened, open };
}
