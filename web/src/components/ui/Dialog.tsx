import { Dialog as BaseDialog } from "@base-ui/react/dialog";
import { useContext, useRef, type ReactNode } from "react";
import { cn } from "../../lib/cn";
import { ICON_BUTTON, DIALOG } from "../looks";
import { CloseIcon } from "../icons";
import { Button } from "../Button";
import { DismissContext, useCloseRequest, useExit } from "./exit";

export interface DialogProps {
  open: boolean;
  onClose: () => void;
  // Asked before Esc, the ✕, Cancel or Back close the dialog. False keeps it open.
  mayDismiss?: () => boolean;
  title: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  size?: "small" | "medium" | "large";
  dismissOnBackdrop?: boolean;
  className?: string;
}

const FOCUSABLE =
  "input:not(:disabled), select:not(:disabled), textarea:not(:disabled), button:not(:disabled), a[href]";

export function Dialog({
  open,
  onClose,
  mayDismiss,
  title,
  children,
  footer,
  size = "medium",
  dismissOnBackdrop = true,
  className,
}: DialogProps) {
  const popupRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const footerRef = useRef<HTMLElement>(null);
  const exit = useExit(onClose, { open });
  const dismiss = () => {
    if (mayDismiss && !mayDismiss()) return false;
    exit.dismiss();
    return true;
  };
  useCloseRequest(exit.open, dismiss);

  return (
    <BaseDialog.Root
      open={exit.open}
      onOpenChangeComplete={exit.settle}
      onOpenChange={(next, details) => {
        if (!next && !(details.reason === "escape-key" && details.event.defaultPrevented)) dismiss();
      }}
      disablePointerDismissal={!dismissOnBackdrop}
    >
      <BaseDialog.Portal>
        <BaseDialog.Backdrop className={DIALOG.backdrop} />
        <BaseDialog.Popup
          ref={popupRef}
          className={cn(DIALOG.popup, DIALOG[size], className)}
          initialFocus={() =>
            popupRef.current?.querySelector<HTMLElement>("[data-autofocus]") ??
            bodyRef.current?.querySelector<HTMLElement>(FOCUSABLE) ??
            footerRef.current?.querySelector<HTMLElement>("button:not(:disabled)") ??
            true
          }
        >
          <DismissContext value={dismiss}>
            <div className={DIALOG.frame}>
              <header className={DIALOG.head}>
                <BaseDialog.Title className={DIALOG.title}>{title}</BaseDialog.Title>
                <BaseDialog.Close className={ICON_BUTTON} aria-label="Close">
                  <CloseIcon size={20} />
                </BaseDialog.Close>
              </header>
              <div ref={bodyRef} className={DIALOG.body}>
                {children}
              </div>
              {footer && (
                <footer ref={footerRef} className={DIALOG.footer}>
                  {footer}
                </footer>
              )}
            </div>
          </DismissContext>
        </BaseDialog.Popup>
      </BaseDialog.Portal>
    </BaseDialog.Root>
  );
}

export function DialogCancel() {
  const dismiss = useContext(DismissContext);
  return (
    <Button variant="quiet" onClick={dismiss ?? undefined}>
      Cancel
    </Button>
  );
}
