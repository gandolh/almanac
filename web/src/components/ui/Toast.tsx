import { Toast } from "@base-ui/react/toast";
import { CloseIcon } from "../icons";

const VIEWPORT_CLASS =
  "pointer-events-none fixed bottom-6 left-6 z-toast grid max-w-[min(var(--container-toast),calc(100vw-48px))] items-end justify-items-start max-md:right-2 max-md:bottom-[max(8px,env(safe-area-inset-bottom))] max-md:left-2 max-md:max-w-none max-md:justify-items-stretch";
const TOAST_CLASS = [
  "pointer-events-auto flex min-h-12 [translate:var(--toast-swipe-movement-x,0)_var(--toast-swipe-movement-y,0)] items-center gap-1 rounded-control bg-toast-surface py-1.5 pr-2 pl-4 text-meta leading-tight text-toast-ink shadow-float [grid-area:1/1] data-limited:hidden [&_:focus-visible]:outline-toast-action",
  "motion-safe:animate-toast-in motion-safe:transition-opacity motion-safe:duration-100 motion-safe:ease-in data-ending-style:pointer-events-none data-ending-style:opacity-0",
].join(" ");
const ACTION_CLASS =
  "min-h-9 rounded-small bg-transparent px-3 text-meta font-semibold text-toast-action hover:bg-toast-hover";
const CLOSE_CLASS =
  "flex size-9 flex-none items-center justify-center rounded-pill bg-transparent p-0 text-toast-ink hover:bg-toast-hover";

export interface ToastAction {
  label: string;
  onAction: () => void;
}

export interface ToastOptions {
  action?: ToastAction;
  duration?: number;
  type?: "info" | "error";
}

const manager = Toast.createToastManager();

export function toastTiming({ action, duration, type = "info" }: ToastOptions): {
  timeout: number;
  priority: "low" | "high";
} {
  if (type === "error") return { timeout: 0, priority: "high" };
  return { timeout: duration ?? (action ? 8000 : 5000), priority: "low" };
}

export function showToast(message: string, options: ToastOptions = {}): () => void {
  manager.close();
  const { action } = options;
  const id = manager.add({
    title: message,
    type: options.type ?? "info",
    ...toastTiming(options),
    actionProps: action
      ? {
          children: action.label,
          onClick: () => {
            manager.close(id);
            action.onAction();
          },
        }
      : undefined,
  });
  return () => manager.close(id);
}

export function Toaster() {
  return (
    <Toast.Provider toastManager={manager} limit={1}>
      <Toast.Portal>
        <Toast.Viewport className={VIEWPORT_CLASS}>
          <ToastList />
        </Toast.Viewport>
      </Toast.Portal>
    </Toast.Provider>
  );
}

function ToastList() {
  const { toasts } = Toast.useToastManager();
  return toasts.map((toast) => (
    <Toast.Root key={toast.id} toast={toast} className={TOAST_CLASS}>
      <Toast.Title render={<span />} className="mr-2 flex-1 py-2" />
      <Toast.Action className={ACTION_CLASS} />
      <Toast.Close className={CLOSE_CLASS} aria-label="Dismiss">
        <CloseIcon size={18} />
      </Toast.Close>
    </Toast.Root>
  ));
}
