import type { Temporal } from "temporal-polyfill";
import { CalendarList } from "../calendars/CalendarList";
import { PlusIcon } from "../components/icons";
import { dateKey } from "../dates";
import { useEventEditor } from "../event/EventEditor";
import { DayCard } from "./DayCard";
import { MiniMonth } from "./MiniMonth";

export interface SidebarProps {
  date: Temporal.PlainDate;
  today: Temporal.PlainDate;
  onPickDate: (date: Temporal.PlainDate) => void;
  showDay: boolean;
}

export function Sidebar({ date, today, onPickDate, showDay }: SidebarProps) {
  const editor = useEventEditor();
  return (
    <div className="flex flex-col gap-3 px-3 pt-4 pb-6 min-[1100px]:px-0 min-[1100px]:pt-0">
      <button
        type="button"
        className="inline-flex h-create w-full items-center justify-center gap-1.5 rounded-control bg-accent px-4 text-action-large font-semibold text-on-accent transition-[background-color] duration-(--duration-fast) ease-out hover:bg-accent-press hover:text-on-accent active:bg-accent-press"
        onClick={() => editor.openCreate()}
        aria-keyshortcuts="c"
      >
        <PlusIcon size={20} />
        <span>Create</span>
      </button>
      <MiniMonth key={dateKey(date)} date={date} today={today} onPick={onPickDate} />
      <CalendarList />
      {showDay && <DayCard date={date} today={today} />}
    </div>
  );
}
