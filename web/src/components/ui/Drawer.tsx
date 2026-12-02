import { Drawer as BaseDrawer } from "@base-ui/react/drawer";
import { useRef, type ReactNode, type RefObject } from "react";

export interface DrawerProps {
  open: boolean;
  onClose: () => void;
  returnFocus: RefObject<HTMLElement | null>;
  children: ReactNode;
}

const BACKDROP_CLASS = [
  "fixed inset-0 z-drawer bg-scrim motion-safe:transition-opacity motion-safe:duration-(--duration-sheet) motion-safe:ease-out",
  "data-starting-style:opacity-0 data-ending-style:pointer-events-none data-ending-style:opacity-0",
  "motion-safe:data-ending-style:duration-200 motion-safe:data-ending-style:ease-in",
].join(" ");

const POPUP_CLASS = [
  "fixed inset-y-0 left-0 z-drawer w-[min(var(--width-drawer),85vw)] translate-x-[var(--drawer-swipe-movement-x,0px)] overflow-y-auto overscroll-contain bg-ground pt-[env(safe-area-inset-top)] pr-0 pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] shadow-dialog focus:outline-none data-swiping:select-none",
  "motion-safe:transition-[translate] motion-safe:duration-(--duration-sheet) motion-safe:ease-out data-swiping:duration-0",
  "data-starting-style:-translate-x-full data-ending-style:-translate-x-full motion-safe:data-ending-style:duration-200 motion-safe:data-ending-style:ease-in",
  "motion-safe:data-ending-style:data-swiping:duration-200",
].join(" ");

export function Drawer({ open, onClose, returnFocus, children }: DrawerProps) {
  const popupRef = useRef<HTMLDivElement>(null);
  return (
    <BaseDrawer.Root
      open={open}
      swipeDirection="left"
      onOpenChange={(next, details) => {
        if (!next && !(details.reason === "escape-key" && details.event.defaultPrevented)) onClose();
      }}
    >
      <BaseDrawer.Portal>
        <BaseDrawer.Backdrop className={BACKDROP_CLASS} />
        <BaseDrawer.Viewport className="fixed inset-0 z-drawer">
          <BaseDrawer.Popup
            ref={popupRef}
            id="sidebar"
            className={POPUP_CLASS}
            finalFocus={returnFocus}
            initialFocus={() =>
              popupRef.current?.querySelector<HTMLElement>("[data-autofocus]") ??
              popupRef.current?.querySelector<HTMLElement>("button:not(:disabled)") ??
              true
            }
          >
            <BaseDrawer.Title className="sr-only">Calendars</BaseDrawer.Title>
            <BaseDrawer.Content>{children}</BaseDrawer.Content>
          </BaseDrawer.Popup>
        </BaseDrawer.Viewport>
      </BaseDrawer.Portal>
    </BaseDrawer.Root>
  );
}
