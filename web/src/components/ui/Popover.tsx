import { Popover as BasePopover } from "@base-ui/react/popover";
import { useMemo, useRef, type ReactNode } from "react";
import { cn } from "../../lib/cn";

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

const POPUP_CLASS =
  "max-h-[calc(100dvh-16px)] w-max max-w-[min(var(--width-popover),calc(100vw-16px))] overflow-auto rounded-card border border-hairline bg-surface text-ink shadow-float focus:outline-none motion-safe:animate-float-in";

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
      open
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
        onClose();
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
            {children}
          </BasePopover.Popup>
        </BasePopover.Positioner>
      </BasePopover.Portal>
    </BasePopover.Root>
  );
}
