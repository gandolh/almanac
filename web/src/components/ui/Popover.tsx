import { Popover as BasePopover } from "@base-ui/react/popover";
import { useMemo, useRef, type ReactNode } from "react";
import { cn } from "../../lib/cn";
import { DismissContext, useCloseRequest, useExit } from "./exit";

export interface PopoverProps {
  anchor: Element | DOMRect;
  onClose: () => void;
  children: ReactNode;
  placement?: "below" | "side";
  label?: string;
  labelledBy?: string;
  className?: string;
  autoFocus?: boolean;
}

const POPUP_CLASS = [
  "max-h-[calc(100dvh-16px)] w-max max-w-[min(var(--width-popover),calc(100vw-16px))] overflow-auto rounded-card border border-hairline bg-surface text-ink shadow-float focus:outline-none",
  "data-[side=left]:[--float-from:4px_0] data-[side=right]:[--float-from:-4px_0] data-[side=top]:[--float-from:0_4px] motion-safe:animate-float-in",
  "motion-safe:transition-opacity motion-safe:duration-100 motion-safe:ease-in data-ending-style:pointer-events-none data-ending-style:opacity-0",
].join(" ");

const GAP = 8;
const MARGIN = 8;

export function Popover({
  anchor,
  onClose,
  children,
  placement = "below",
  label,
  labelledBy,
  className,
  autoFocus = true,
}: PopoverProps) {
  const popupRef = useRef<HTMLDivElement>(null);
  const exit = useExit(onClose, { owner: anchor });
  useCloseRequest(exit.open, exit.dismiss);

  const virtualAnchor = useMemo(() => {
    if (!(anchor instanceof Element)) return { getBoundingClientRect: () => anchor };
    let last = anchor.getBoundingClientRect();
    return {
      contextElement: anchor,
      getBoundingClientRect: () => {
        if (anchor.isConnected) last = anchor.getBoundingClientRect();
        return last;
      },
    };
  }, [anchor]);

  return (
    <BasePopover.Root
      open={exit.open}
      onOpenChangeComplete={exit.settle}
      onOpenChange={(open, details) => {
        if (open) return;
        if (details.reason === "escape-key" && details.event.defaultPrevented) return;
        const target = details.event.target;
        if (
          details.reason === "outside-press" &&
          anchor instanceof Element &&
          target instanceof Node &&
          anchor.contains(target)
        )
          return;
        exit.dismiss();
      }}
    >
      <BasePopover.Portal>
        <BasePopover.Positioner
          className="z-float"
          anchor={virtualAnchor}
          side={placement === "below" ? "bottom" : "right"}
          align="start"
          sideOffset={GAP}
          collisionPadding={MARGIN}
        >
          <BasePopover.Popup
            ref={popupRef}
            aria-label={labelledBy ? undefined : label}
            aria-labelledby={labelledBy}
            className={cn(POPUP_CLASS, className)}
            data-placement={placement}
            initialFocus={
              autoFocus ? () => popupRef.current?.querySelector<HTMLElement>("[data-autofocus]") ?? true : false
            }
          >
            <DismissContext value={exit.dismiss}>{children}</DismissContext>
          </BasePopover.Popup>
        </BasePopover.Positioner>
      </BasePopover.Portal>
    </BasePopover.Root>
  );
}
