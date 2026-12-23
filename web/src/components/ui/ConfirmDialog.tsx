import { AlertDialog } from "@base-ui/react/alert-dialog";
import { useRef, useState, type ReactNode } from "react";
import { Button } from "../Button";
import { CloseIcon } from "../icons";
import { DIALOG, ICON_BUTTON } from "../looks";
import { useCloseRequest, useExit } from "./exit";

export interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  message: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  pendingLabel: string;
  onConfirm: () => Promise<void>;
  confirmDisabled?: boolean;
  confirmTitle?: string;
  children?: ReactNode;
}

export function ConfirmDialog({
  open,
  onClose,
  title,
  message,
  confirmLabel,
  cancelLabel = "Cancel",
  pendingLabel,
  onConfirm,
  confirmDisabled = false,
  confirmTitle,
  children,
}: ConfirmDialogProps) {
  const [pending, setPending] = useState(false);
  const running = useRef(false);
  const popupRef = useRef<HTMLDivElement>(null);
  const exit = useExit(onClose, { open });
  useCloseRequest(exit.open, () => {
    if (running.current) return false;
    exit.dismiss();
    return true;
  });

  const confirm = () => {
    if (running.current) return;
    running.current = true;
    setPending(true);
    void onConfirm().finally(() => {
      running.current = false;
      setPending(false);
      onClose();
    });
  };

  return (
    <AlertDialog.Root
      open={exit.open}
      onOpenChangeComplete={exit.settle}
      onOpenChange={(next, details) => {
        if (next || running.current) return;
        if (details.reason === "escape-key" && details.event.defaultPrevented) return;
        exit.dismiss();
      }}
    >
      <AlertDialog.Portal>
        {/* Base UI draws none for a dialog inside another, and the one behind must be dimmed. */}
        <AlertDialog.Backdrop className={DIALOG.backdrop} forceRender />
        <AlertDialog.Popup
          ref={popupRef}
          className={`${DIALOG.popup} ${DIALOG.small}`}
          initialFocus={() => popupRef.current?.querySelector<HTMLElement>("[data-cancel]") ?? true}
        >
          <div className={DIALOG.frame}>
            <header className={DIALOG.head}>
              <AlertDialog.Title className={DIALOG.title}>{title}</AlertDialog.Title>
              <AlertDialog.Close className={ICON_BUTTON} aria-label="Close" disabled={pending}>
                <CloseIcon size={20} />
              </AlertDialog.Close>
            </header>
            <div className={DIALOG.body}>
              <AlertDialog.Description render={<div />}>{message}</AlertDialog.Description>
              {children}
            </div>
            <footer className={DIALOG.footer}>
              <AlertDialog.Close
                disabled={pending}
                data-cancel=""
                render={(props) => (
                  <Button {...props} variant="quiet">
                    {cancelLabel}
                  </Button>
                )}
              />
              <Button
                variant="primary"
                onClick={confirm}
                disabled={confirmDisabled || pending}
                title={confirmDisabled ? confirmTitle : undefined}
              >
                {pending ? pendingLabel : confirmLabel}
              </Button>
            </footer>
          </div>
        </AlertDialog.Popup>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
