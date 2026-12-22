import type { Calendar, Occurrence } from "@almanac/shared";
import { Fragment, type CSSProperties } from "react";
import { displayTitle } from "../calendar/events";
import { PlaceIcon } from "../components/icons";
import { calendarColor } from "../data/calendars";
import { RANGE_DASH, formatTime, sameDate, zonedOf, type Temporal } from "../dates";

const DAY_MS = 86_400_000;

// What the row says on `day`. An event over within 24 hours keeps both times on its first day.
export function rowTime(
  occurrence: Pick<Occurrence, "allDay" | "start" | "end">,
  day: Temporal.PlainDate,
  timeZone: string,
): string {
  if (occurrence.allDay) return "All day";
  const start = zonedOf(occurrence.start, timeZone);
  const end = zonedOf(occurrence.end, timeZone);
  const firstDay = sameDate(start.toPlainDate(), day);
  if (end.epochMilliseconds - start.epochMilliseconds <= DAY_MS) {
    return firstDay ? `${formatTime(start)}${RANGE_DASH}${formatTime(end)}` : `Until ${formatTime(end)}`;
  }
  const covered =
    start.epochMilliseconds <= day.toZonedDateTime(timeZone).epochMilliseconds &&
    end.epochMilliseconds >= day.add({ days: 1 }).toZonedDateTime(timeZone).epochMilliseconds;
  if (covered) return "All day";
  return firstDay ? `From ${formatTime(start)}` : `Until ${formatTime(end)}`;
}

// Whether the event is still ahead on `day`. One that began on an earlier day has begun.
function startsAfter(occurrence: Occurrence, day: Temporal.PlainDate, timeZone: string, clock: string): boolean {
  if (occurrence.allDay) return false;
  const start = zonedOf(occurrence.start, timeZone);
  return sameDate(start.toPlainDate(), day) && formatTime(start) > clock;
}

export interface DayRowsProps {
  occurrences: readonly Occurrence[];
  calendars: readonly Calendar[];
  day: Temporal.PlainDate;
  timeZone: string;
  now?: string | null;
  phone?: boolean;
  onOpen: (occurrence: Occurrence, anchor: Element) => void;
}

export function DayRows({ occurrences, calendars, day, timeZone, now = null, phone = false, onOpen }: DayRowsProps) {
  const colors = new Map(calendars.map((calendar) => [calendar.id, calendarColor(calendar)]));
  const later = occurrences.findIndex((occurrence) => startsAfter(occurrence, day, timeZone, now ?? ""));
  const ruleAt = now === null ? -1 : later < 0 ? occurrences.length : later;
  return (
    <ul className="m-0 mt-1 flex list-none flex-col p-0">
      {occurrences.map((occurrence, index) => {
        return (
          <Fragment key={occurrence.id}>
            {index === ruleAt && <NowRule time={now ?? ""} phone={phone} />}
            <li className="border-t border-hairline">
              <button
                type="button"
                className={
                  phone
                    ? "grid min-h-[47px] w-full grid-cols-[104px_12px_minmax(0,1fr)] items-start gap-x-2.5 bg-transparent py-3 text-left text-action-large leading-[22px] text-ink hover:bg-hover"
                    : "grid w-full grid-cols-[90px_12px_minmax(0,1fr)] items-start gap-x-2.5 rounded-small bg-transparent py-1.5 text-left text-body leading-5 text-ink hover:bg-hover"
                }
                style={{ "--calendar-color": colors.get(occurrence.calendarId) } as CSSProperties}
                onClick={(event) => onOpen(occurrence, event.currentTarget)}
              >
                <span className="font-num font-medium whitespace-nowrap text-muted tabular-nums">
                  {rowTime(occurrence, day, timeZone)}
                </span>
                <span
                  className="mt-1 block size-3 flex-none rounded-small bg-[var(--calendar-color,var(--color-accent))] max-md:mt-[5px]"
                  aria-hidden="true"
                />
                <span className="flex min-w-0 flex-col">
                  <span className="font-semibold wrap-break-word">{displayTitle(occurrence.title)}</span>
                  {occurrence.location.trim() !== "" && (
                    <span
                      className={
                        phone
                          ? "flex items-center gap-1 text-meta leading-5 text-muted"
                          : "flex items-center gap-1 text-small leading-[18px] text-muted"
                      }
                    >
                      <PlaceIcon size={14} />
                      <span className="min-w-0 wrap-break-word">{occurrence.location}</span>
                    </span>
                  )}
                </span>
              </button>
            </li>
          </Fragment>
        );
      })}
      {ruleAt === occurrences.length && <NowRule time={now ?? ""} phone={phone} />}
    </ul>
  );
}

function NowRule({ time, phone }: { time: string; phone: boolean }) {
  return (
    <li className="flex items-center border-t border-hairline py-1.5" aria-label={`Now, ${time}`}>
      <span
        className={`${phone ? "w-[104px] text-meta" : "w-[90px] text-small"} mr-2.5 flex-none text-right font-num font-bold text-now-line tabular-nums`}
      >
        {time}
      </span>
      <span className="h-0.5 flex-1 rounded-[2px] bg-now-line" />
    </li>
  );
}
