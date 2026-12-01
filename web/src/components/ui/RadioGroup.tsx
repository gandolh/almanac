import { Radio } from "@base-ui/react/radio";
import { RadioGroup as BaseRadioGroup } from "@base-ui/react/radio-group";

export function RadioGroup<Value extends string>({ onKeyDown, ...props }: BaseRadioGroup.Props<Value>) {
  return (
    <BaseRadioGroup<Value>
      {...props}
      onKeyDown={(event) => {
        onKeyDown?.(event);
        if (event.defaultPrevented || (event.key !== "Home" && event.key !== "End")) return;
        const items = Array.from(
          event.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]:not([aria-disabled="true"])'),
        );
        const target = event.key === "Home" ? items[0] : items.at(-1);
        if (!target) return;
        event.preventDefault();
        target.focus();
        target.click();
      }}
    />
  );
}

export const RadioItem = Radio.Root;
export const RadioIndicator = Radio.Indicator;
