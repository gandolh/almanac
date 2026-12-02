export const ICON_BUTTON = [
  "relative inline-flex size-icon-button flex-none items-center justify-center rounded-control bg-transparent p-0 text-ink-2",
  "transition-[background-color] duration-(--duration-fast) ease-out hover:bg-hover active:bg-press",
  "max-md:before:absolute max-md:before:inset-[calc((var(--size-icon-button)-var(--size-touch))/2)]",
].join(" ");

export const ICON_BUTTON_SMALL = [
  "relative inline-flex size-icon-button-small flex-none items-center justify-center rounded-control bg-transparent p-0 text-ink-2",
  "transition-[background-color] duration-(--duration-fast) ease-out hover:bg-hover active:bg-press",
  "max-md:before:absolute max-md:before:inset-[calc((var(--size-icon-button-small)-var(--size-touch))/2)]",
].join(" ");

export const ERROR_NOTE =
  "flex items-start gap-2 rounded-control bg-field px-3 py-2.5 text-meta leading-tight font-semibold text-danger";

export const ERROR_NOTE_TEXT = "min-w-0 flex-1";

export const DIALOG = {
  backdrop: [
    "fixed inset-0 z-float bg-scrim motion-safe:animate-scrim-in max-md:motion-safe:animate-scrim-in-sheet",
    "motion-safe:transition-opacity motion-safe:duration-(--duration-fast) motion-safe:ease-in max-md:motion-safe:duration-(--duration)",
    "data-ending-style:pointer-events-none data-ending-style:opacity-0",
  ].join(" "),
  popup: [
    "fixed inset-0 z-float m-auto flex h-fit overflow-hidden rounded-container border border-hairline bg-surface p-0 text-ink shadow-dialog max-md:h-full max-md:w-full max-md:rounded-none max-md:border-0 max-md:shadow-none",
    "motion-safe:animate-dialog-in max-md:motion-safe:animate-sheet-in",
    "motion-safe:transition-[opacity,translate] motion-safe:duration-(--duration-fast) motion-safe:ease-in max-md:motion-safe:duration-(--duration)",
    "data-ending-style:pointer-events-none data-ending-style:translate-y-1 data-ending-style:opacity-0 max-md:data-ending-style:translate-y-6",
  ].join(" "),
  small: "w-[min(var(--container-dialog-small),calc(100vw-32px))]",
  medium: "w-[min(var(--container-dialog-medium),calc(100vw-32px))]",
  large: "w-[min(var(--container-dialog-large),calc(100vw-32px))]",
  frame: [
    "flex max-h-[calc(100dvh-48px)] min-w-0 flex-1 flex-col",
    "max-md:max-h-none max-md:pt-[env(safe-area-inset-top)] max-md:pr-[env(safe-area-inset-right)] max-md:pl-[env(safe-area-inset-left)]",
  ].join(" "),
  head: "flex flex-none items-center gap-2 pt-4 pr-3 pb-2 pl-6 max-md:flex-row-reverse max-md:p-2 max-md:pr-4",
  title: "min-w-0 flex-1 text-range leading-tight font-semibold text-ink",
  body: "min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pt-2 pb-4 max-md:px-gutter-phone",
  footer: [
    "flex flex-none items-center justify-end gap-2 border-t border-divider px-6 pt-3.5 pb-3.5",
    "max-md:px-gutter-phone max-md:pt-3 max-md:pb-[max(12px,env(safe-area-inset-bottom))]",
  ].join(" "),
} as const;

export const GATE_CLASS =
  "grid min-h-dvh items-start justify-items-center bg-ground px-gutter-phone pt-[max(14vh,64px)] pb-12 max-md:pt-[calc(env(safe-area-inset-top)+max(7vh,80px))] max-md:leading-phone";

export const RADIO_ROW =
  "flex min-h-12 w-full items-center gap-3 bg-transparent px-3 py-1.5 text-left text-ink hover:bg-hover focus-visible:-outline-offset-2 data-checked:bg-accent-tint-soft data-checked:hover:bg-accent-tint-soft";

export const RADIO_TICK = "flex w-[18px] flex-none text-accent";
