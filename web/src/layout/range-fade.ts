import { useState } from "react";

const FADES = ["motion-safe:animate-range-in-a", "motion-safe:animate-range-in-b"] as const;

interface Shown {
  key: string | null;
  changes: number;
  fading: boolean;
}

export function useRangeFade(key: string | null): string | undefined {
  const [shown, setShown] = useState<Shown>({ key, changes: 0, fading: false });
  let current = shown;
  if (shown.key !== key) {
    const fading = shown.key !== null && key !== null;
    current = { key, changes: shown.changes + (fading ? 1 : 0), fading };
    setShown(current);
  }
  return current.fading ? FADES[current.changes % 2] : undefined;
}
