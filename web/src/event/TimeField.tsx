import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { parseTimeText, type TimeOption } from "./editor-state";
import { placeTimeList, roomAround } from "./time-list";
import { cn } from "../lib/cn";
import { INPUT } from "./looks";
import { useCloseRequest } from "../components/ui/exit";

export interface TimeFieldProps {
  value: string;
  options: () => readonly TimeOption[];
  onChange: (value: string) => void;
  label: string;
  invalid?: boolean;
  describedBy?: string;
}

const NO_OPTIONS: readonly TimeOption[] = [];

export function TimeField({ value, options: getOptions, onChange, label, invalid, describedBy }: TimeFieldProps) {
  const [typed, setTyped] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const listId = useId();
  const fieldRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const options = open ? getOptions() : NO_OPTIONS;
  const selected = options.findIndex((option) => option.value === value);
  const listShown = open && options.length > 0;
  const closeList = () => {
    setTyped(null);
    setOpen(false);
    setActive(-1);
  };
  useCloseRequest(listShown, closeList);

  useLayoutEffect(() => {
    const field = fieldRef.current;
    const list = listRef.current;
    if (!listShown || !field || !list) return;
    const place = () => {
      list.style.maxHeight = "";
      const { align, side, maxHeight } = placeTimeList(
        field.getBoundingClientRect(),
        { width: list.offsetWidth, height: list.offsetHeight },
        roomAround(field),
      );
      list.dataset.align = align;
      list.dataset.side = side;
      if (maxHeight !== null) list.style.maxHeight = `${maxHeight}px`;
    };
    place();
    const viewport = window.visualViewport;
    window.addEventListener("resize", place);
    viewport?.addEventListener("resize", place);
    return () => {
      window.removeEventListener("resize", place);
      viewport?.removeEventListener("resize", place);
    };
  }, [listShown]);

  useLayoutEffect(() => {
    const list = listRef.current;
    if (!open || !list) return;
    const row = list.querySelector<HTMLElement>(active >= 0 ? '[data-active="true"]' : '[aria-selected="true"]');
    if (!row) return;
    if (active < 0) {
      list.scrollTop = row.offsetTop - (list.clientHeight - row.offsetHeight) / 2;
    } else if (row.offsetTop < list.scrollTop) {
      list.scrollTop = row.offsetTop;
    } else if (row.offsetTop + row.offsetHeight > list.scrollTop + list.clientHeight) {
      list.scrollTop = row.offsetTop + row.offsetHeight - list.clientHeight;
    }
  }, [open, active]);

  const commit = (text: string) => {
    const time = parseTimeText(text);
    if (time !== null && time !== value) onChange(time);
    setTyped(null);
  };

  const pick = (option: TimeOption) => {
    onChange(option.value);
    setTyped(null);
    setOpen(false);
    setActive(-1);
  };

  const move = (by: number) => {
    if (!open) {
      setOpen(true);
      return;
    }
    if (options.length === 0) return;
    const from = active >= 0 ? active : selected;
    const next = from < 0 ? (by > 0 ? 0 : options.length - 1) : Math.min(options.length - 1, Math.max(0, from + by));
    setTyped(null);
    setOpen(true);
    setActive(next);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        move(1);
        break;
      case "ArrowUp":
        event.preventDefault();
        move(-1);
        break;
      case "Enter": {
        event.preventDefault();
        const option = options[active];
        if (typed === null && open && option) pick(option);
        else commit(typed ?? value);
        setOpen(false);
        setActive(-1);
        break;
      }
      case "Escape":
        if (open || typed !== null) {
          event.preventDefault();
          closeList();
        }
        break;
    }
  };

  const activeId = open && active >= 0 ? `${listId}-${active}` : undefined;
  return (
    <div ref={fieldRef} className="relative w-time-field">
      <input
        type="text"
        role="combobox"
        className={cn(INPUT, "text-center tabular-nums")}
        value={typed ?? value}
        aria-label={label}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        aria-expanded={open}
        aria-controls={listId}
        aria-haspopup="listbox"
        aria-autocomplete="none"
        aria-activedescendant={activeId}
        autoComplete="off"
        spellCheck={false}
        maxLength={8}
        onFocus={(event) => {
          event.currentTarget.select();
          setOpen(true);
        }}
        onClick={() => setOpen(true)}
        onChange={(event) => {
          setTyped(event.target.value);
          setActive(-1);
        }}
        onBlur={() => {
          if (typed !== null) commit(typed);
          setOpen(false);
          setActive(-1);
        }}
        onKeyDown={onKeyDown}
      />
      {listShown && (
        <ul
          ref={listRef}
          id={listId}
          role="listbox"
          aria-label={label}
          className="absolute top-[calc(100%+4px)] left-0 z-[1] m-0 box-border max-h-time-list w-max min-w-full list-none overflow-y-auto overscroll-contain rounded-control bg-surface py-2 shadow-float data-[align=end]:right-0 data-[align=end]:left-auto data-[side=above]:top-auto data-[side=above]:bottom-[calc(100%+4px)]"
          onMouseDown={(event) => event.preventDefault()}
        >
          {options.map((option, index) => (
            <li
              key={option.value}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={index === selected}
              data-active={index === active || undefined}
              className="flex min-h-9 cursor-pointer items-center px-4 text-meta whitespace-nowrap text-ink tabular-nums hover:bg-hover aria-selected:bg-accent-tint-soft aria-selected:text-accent-ink aria-selected:hover:bg-accent-tint-soft data-active:bg-hover max-md:min-h-(--size-touch) max-md:text-body"
              onClick={() => pick(option)}
            >
              {option.label}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
