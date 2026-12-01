import { Toggle } from "@base-ui/react/toggle";
import { ToggleGroup as BaseToggleGroup } from "@base-ui/react/toggle-group";
import type { KeyboardEvent, ReactNode } from "react";

interface ToggleGroupBase {
  label: string;
  className?: string;
  children: ReactNode;
}

export type ToggleGroupProps<Value extends string> =
  | (ToggleGroupBase & { multiple: true; value: readonly Value[]; onValueChange: (value: Value[]) => void })
  | (ToggleGroupBase & { multiple?: false; value: Value; onValueChange: (value: Value) => void });

function moveByColumn(event: KeyboardEvent<HTMLElement>) {
  if (event.defaultPrevented || (event.key !== "ArrowDown" && event.key !== "ArrowUp")) return;
  const items = Array.from(event.currentTarget.querySelectorAll<HTMLElement>("button:not(:disabled)"));
  const index = items.indexOf(document.activeElement as HTMLElement);
  if (index < 0) return;
  event.preventDefault();
  items[(index + (event.key === "ArrowDown" ? 1 : -1) + items.length) % items.length]?.focus();
}

export function ToggleGroup<Value extends string>(props: ToggleGroupProps<Value>) {
  const { label, className, children } = props;
  return (
    <BaseToggleGroup
      aria-label={label}
      className={className}
      multiple={props.multiple === true}
      value={props.multiple === true ? props.value : [props.value]}
      onKeyDown={moveByColumn}
      onValueChange={(next) => {
        if (props.multiple === true) props.onValueChange(next);
        else props.onValueChange(next[0] ?? props.value);
      }}
    >
      {children}
    </BaseToggleGroup>
  );
}

export const ToggleItem = Toggle;
