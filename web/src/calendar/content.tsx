import type { DayHeaderInfo } from "@fullcalendar/react";
import { useLayoutEffect, useRef, useState } from "react";
import { RANGE_DASH, WEEKDAY_SHORT, formatTime } from "../dates";
import { displayTitle } from "./events";

interface WallClock {
  readonly hour: number;
  readonly minute: number;
}

export interface FormatArg {
  readonly date: WallClock;
  readonly start: WallClock;
  readonly end?: WallClock | null;
}

export function slotLabel(arg: FormatArg): string {
  return formatTime(arg.date);
}

export function eventTimeText(arg: FormatArg): string {
  return arg.end ? `${formatTime(arg.start)}${RANGE_DASH}${formatTime(arg.end)}` : formatTime(arg.start);
}

export function weekdayHead(dow: number): string {
  return WEEKDAY_SHORT[(dow + 6) % 7] ?? "";
}

export interface DayHeadProps {
  dow: number;
  dayNumber: string;
  today: boolean;
}

export function DayHead({ dow, dayNumber, today }: DayHeadProps) {
  return (
    <span
      className={`group flex flex-col items-center justify-center gap-0.5 rounded-control in-focus-visible:outline-2 in-focus-visible:-outline-offset-2 in-focus-visible:outline-focus-ring in-focus-visible:outline-solid ${dayNumber === "" ? "h-9" : "h-14 max-md:h-12"}`}
      data-today={today || undefined}
    >
      <span className="text-small leading-4 font-medium text-muted group-data-today:font-bold group-data-today:text-accent-ink">
        {weekdayHead(dow)}
      </span>
      {dayNumber !== "" && (
        <span className="min-w-[34px] rounded-[8px] px-1.5 text-center font-num text-day-number leading-[26px] font-semibold text-ink transition-[background-color] duration-(--duration-fast) ease-out group-hover:bg-hover group-data-today:bg-accent group-data-today:font-bold group-data-today:text-on-accent group-data-today:group-hover:bg-accent">
          {dayNumber}
        </span>
      )}
    </span>
  );
}

export function dayHeaderContent(info: DayHeaderInfo) {
  return <DayHead dow={info.dow} dayNumber={info.dayNumberText} today={info.isToday} />;
}

export interface EventContentArg {
  readonly isMirror: boolean;
  readonly event: {
    readonly title: string;
    readonly allDay: boolean;
    readonly start: Date | null;
    readonly end: Date | null;
  };
  readonly view: { readonly type: string };
  readonly timeText: string;
  readonly timeClass: string;
  readonly titleClass: string;
}

const TWO_LINES_FROM_MINUTES = 45;
const FULL_TIME_FROM_MINUTES = 60;

function startOf(timeText: string): string {
  return timeText.split(RANGE_DASH)[0] ?? timeText;
}

function minutesOf(event: EventContentArg["event"]): number {
  if (!event.start || !event.end) return 30;
  return (event.end.getTime() - event.start.getTime()) / 60_000;
}

export function eventContent(info: EventContentArg) {
  if (info.isMirror && info.event.title === "") {
    return (
      <>
        {info.timeText !== "" && <div className={info.timeClass}>{info.timeText}</div>}
        <div className={info.titleClass}>{displayTitle("")}</div>
      </>
    );
  }
  if (info.event.allDay || !info.view.type.startsWith("timeGrid")) return true;
  const minutes = minutesOf(info.event);
  if (minutes >= TWO_LINES_FROM_MINUTES) {
    const short = minutes < FULL_TIME_FROM_MINUTES;
    return <TwoLines title={info.event.title} time={short ? startOf(info.timeText) : info.timeText} short={short} />;
  }
  return (
    <div className="flex h-full min-w-0 items-center gap-1 px-[5px] whitespace-nowrap">
      <span className="text-event leading-[18px] font-semibold">{info.event.title}</span>
      <span className="hidden font-num text-event-time leading-4 font-medium @min-[120px]/ev:inline">
        {startOf(info.timeText)}
      </span>
    </div>
  );
}

function TwoLines({ title, time, short }: { title: string; time: string; short: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  const titleEl = useRef<HTMLDivElement>(null);
  const [fits, setFits] = useState(true);
  useLayoutEffect(() => {
    const box = root.current?.parentElement;
    const line = titleEl.current;
    if (!box || !line) return;
    const timeHeight = short ? 14 : 16;
    const check = () => setFits((short ? 0 : line.offsetTop) + line.offsetHeight + timeHeight <= box.clientHeight);
    check();
    const observer = new ResizeObserver(check);
    observer.observe(box);
    return () => observer.disconnect();
  }, [title, short]);
  return (
    <div ref={root} className={`flex h-full min-w-0 flex-col px-[5px] ${short ? "justify-center" : "pt-1"}`}>
      <div ref={titleEl} className="text-event leading-[18px] font-semibold wrap-break-word">
        {title}
      </div>
      {fits && (
        <div
          className={`font-num font-medium whitespace-nowrap ${short ? "text-[11px] leading-3.5" : "text-event-time leading-4"}`}
        >
          {time}
        </div>
      )}
    </div>
  );
}
