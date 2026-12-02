import { CheckIcon } from "../components/icons";
import { RADIO_ROW, RADIO_TICK } from "../components/looks";
import { RadioGroup, RadioIndicator, RadioItem } from "../components/ui/RadioGroup";
import { setTheme, useTheme, type Theme } from "../layout/theme";

export const THEME_LABELS: Readonly<Record<Theme, string>> = { light: "Light", dark: "Dark", system: "System" };

const CHOICES: readonly { value: Theme; hint: string }[] = [
  { value: "light", hint: "Always light." },
  { value: "dark", hint: "Always dark." },
  { value: "system", hint: "Follows this device." },
];

export function ThemeChoice() {
  const theme = useTheme();
  return (
    <RadioGroup<Theme>
      aria-label="Theme"
      value={theme}
      onValueChange={setTheme}
      className="overflow-hidden rounded-control border border-hairline"
    >
      {CHOICES.map(({ value, hint }) => (
        <RadioItem key={value} value={value} className={RADIO_ROW}>
          <span className={RADIO_TICK}>
            <RadioIndicator>
              <CheckIcon size={18} />
            </RadioIndicator>
          </span>
          <span className="flex min-w-0 flex-col">
            <span className="text-meta max-md:text-body">{THEME_LABELS[value]}</span>
            <span className="text-small text-muted">{hint}</span>
          </span>
        </RadioItem>
      ))}
    </RadioGroup>
  );
}
