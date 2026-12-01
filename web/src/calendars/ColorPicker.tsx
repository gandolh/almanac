import { CALENDAR_COLOR_KEYS, type CalendarColor } from "@almanac/shared";
import type { CSSProperties } from "react";
import { CheckIcon } from "../components/icons";
import { calendarColor, calendarInk } from "../data/calendars";
import { ToggleGroup, ToggleItem } from "../components/ui/ToggleGroup";

export function colorName(color: CalendarColor): string {
  return color.charAt(0).toUpperCase() + color.slice(1);
}

export interface ColorPickerProps {
  value: CalendarColor;
  onChange: (color: CalendarColor) => void;
  label?: string;
  autoFocus?: boolean;
}

export function ColorPicker({ value, onChange, label = "Colour", autoFocus = false }: ColorPickerProps) {
  return (
    <ToggleGroup<CalendarColor>
      label={label}
      value={value}
      onValueChange={onChange}
      className="grid grid-cols-[repeat(5,32px)] gap-2 max-md:grid-cols-[repeat(5,var(--size-touch))]"
    >
      {CALENDAR_COLOR_KEYS.map((color) => {
        const chosen = color === value;
        return (
          <ToggleItem
            key={color}
            value={color}
            aria-label={colorName(color)}
            title={colorName(color)}
            data-autofocus={autoFocus && chosen ? "" : undefined}
            className="flex size-8 items-center justify-center rounded-pill bg-(color:--swatch) p-0 text-(color:--on-calendar) transition-[box-shadow] duration-(--duration-fast) ease-out hover:shadow-[0_0_0_4px_color-mix(in_srgb,var(--swatch)_24%,transparent)] focus-visible:outline-offset-3 max-md:size-touch"
            style={{ "--swatch": calendarColor({ color }), "--on-calendar": calendarInk(color) } as CSSProperties}
          >
            {chosen && <CheckIcon size={18} strokeWidth={3} />}
          </ToggleItem>
        );
      })}
    </ToggleGroup>
  );
}
