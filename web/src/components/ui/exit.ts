import { createContext, useContext, useState } from "react";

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
