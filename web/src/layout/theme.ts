import { createThemeStore } from "../../vendor/theme/theme.js";
import { THEME_OPTIONS } from "./theme-options";

export type { Theme } from "../../vendor/theme/theme.js";
export { THEME_COLORS } from "./theme-options";

export const { getTheme, setTheme, useTheme, useResolvedTheme } = createThemeStore(THEME_OPTIONS);
