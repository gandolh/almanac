import { cn } from "../lib/cn";

export const INPUT = [
  "box-border h-editor-field w-full min-w-0 rounded-field border border-input-edge bg-input px-3 text-input-phone text-ink max-md:h-(--size-touch)",
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-focus-ring",
  "aria-invalid:border-danger",
].join(" ");

export const SELECT = cn(INPUT, "pe-2");

export const SELECT_WIDE = cn(SELECT, "w-full");

export const SELECT_CALENDAR = cn(SELECT, "w-full");

export const NOTES = cn(INPUT, "h-auto min-h-[72px] resize-y py-2.5 leading-[22px] max-md:h-auto");

export const TITLE = cn(INPUT, "h-12 text-range font-semibold max-md:h-13");

export const LABEL = "text-small leading-[18px] font-semibold text-muted";

export const ERROR = "text-small leading-tight font-semibold text-danger";
export const HINT = "text-small leading-tight text-muted";

export const CHECK = "inline-flex min-h-8 w-fit items-center gap-2 text-meta text-ink max-md:min-h-(--size-touch)";
export const CHECK_BOX = "m-0 size-[18px] accent-accent";
