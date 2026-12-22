import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";

export interface Exit {
  open: boolean;
  dismiss: () => void;
  settle: (open: boolean) => void;
}

export interface ExitOptions {
  owner?: unknown;
  open?: boolean;
}

export function useExit(onClose: () => void, { owner = null, open: ownerOpen = true }: ExitOptions = {}): Exit {
  const [leaving, setLeaving] = useState<{ owner: unknown } | null>(null);
  const [ownerCloses, setOwnerCloses] = useState(!ownerOpen);
  if (!ownerOpen && !ownerCloses) setOwnerCloses(true);
  if (leaving !== null && leaving.owner !== owner) setLeaving(null);
  const open = ownerOpen && (leaving === null || leaving.owner !== owner);
  return {
    open,
    dismiss: () => {
      if (ownerCloses || !ownerOpen) onClose();
      else setLeaving({ owner });
    },
    settle: (next) => {
      if (next || leaving === null || leaving.owner !== owner) return;
      setLeaving(null);
      onClose();
    },
  };
}

export const DismissContext = createContext<(() => void) | null>(null);

export function useDismiss(onClose: () => void): () => void {
  return useContext(DismissContext) ?? onClose;
}

type CloseWatcherCtor = new () => EventTarget & { destroy: () => void };

// Android's Back, for something that is open. The browser sends the request to the newest watcher, so the
// topmost popup gets it. As in Base UI's drawer: Android only, and no history entries. `onRequest` returns
// false to stay open.
export function useCloseRequest(open: boolean, onRequest: () => boolean | void): void {
  const latest = useRef(onRequest);
  useLayoutEffect(() => {
    latest.current = onRequest;
  });
  useEffect(() => {
    const { CloseWatcher } = window as Window & { CloseWatcher?: CloseWatcherCtor };
    if (!open || !CloseWatcher || !/android/i.test(navigator.userAgent)) return;
    let watcher: InstanceType<CloseWatcherCtor>;
    const arm = () => {
      let refused = false;
      watcher = new CloseWatcher();
      watcher.addEventListener("cancel", (event) => {
        refused = latest.current() === false;
        if (refused) event.preventDefault();
      });
      // A request the browser won't let be refused ends the watcher anyway.
      watcher.addEventListener("close", () => {
        if (refused) arm();
      });
    };
    arm();
    return () => watcher.destroy();
  }, [open]);
}
