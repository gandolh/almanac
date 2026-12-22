import { Dialog as BaseDialog } from "@base-ui/react/dialog";
import { useRef, type ReactNode } from "react";
import { DIALOG } from "../looks";
import { DismissContext, useCloseRequest, useExit } from "./exit";

export interface SheetProps {
  onClose: () => void;
  labelledBy: string;
  children: ReactNode;
}

const SHEET_CLASS = [
  "fixed inset-x-0 bottom-0 z-float max-h-[85dvh] overflow-y-auto overscroll-contain rounded-t-sheet border border-b-0 border-hairline bg-surface px-5 pt-2 pb-[max(16px,env(safe-area-inset-bottom))] text-ink shadow-float focus:outline-none",
  "motion-safe:animate-sheet-in motion-safe:transition-[opacity,translate] motion-safe:duration-(--duration) motion-safe:ease-in",
  "data-ending-style:pointer-events-none data-ending-style:translate-y-6 data-ending-style:opacity-0",
].join(" ");

export function Sheet({ onClose, labelledBy, children }: SheetProps) {
  const popupRef = useRef<HTMLDivElement>(null);
  const exit = useExit(onClose);
  useCloseRequest(exit.open, exit.dismiss);
  return (
    <BaseDialog.Root
      open={exit.open}
      onOpenChangeComplete={exit.settle}
      onOpenChange={(next, details) => {
        if (!next && !(details.reason === "escape-key" && details.event.defaultPrevented)) exit.dismiss();
      }}
    >
      <BaseDialog.Portal>
        <BaseDialog.Backdrop className={DIALOG.backdrop} />
        <BaseDialog.Popup
          ref={popupRef}
          aria-labelledby={labelledBy}
          className={SHEET_CLASS}
          initialFocus={() => popupRef.current?.querySelector<HTMLElement>("[data-autofocus]") ?? true}
        >
          <div className="mx-auto mb-2 h-1 w-10 rounded-[2px] bg-outline" aria-hidden="true" />
          <DismissContext value={exit.dismiss}>{children}</DismissContext>
        </BaseDialog.Popup>
      </BaseDialog.Portal>
    </BaseDialog.Root>
  );
}
