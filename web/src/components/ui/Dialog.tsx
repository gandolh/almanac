import { Dialog as BaseDialog } from "@base-ui/react/dialog";
import { useRef, type ReactNode } from "react";
import { cn } from "../../lib/cn";
import { ICON_BUTTON, DIALOG } from "../looks";
import { CloseIcon } from "../icons";

export interface DialogProps {
  open: boolean;
  onClose: () => void;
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

  return (
    <BaseDialog.Root
      open={open}
      onOpenChange={(next, details) => {
        if (!next && !(details.reason === "escape-key" && details.event.defaultPrevented)) onClose();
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
        </BaseDialog.Popup>
      </BaseDialog.Portal>
    </BaseDialog.Root>
  );
}
