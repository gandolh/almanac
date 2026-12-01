let release: (() => void) | null = null;

export function holdSelection(clear: () => void): () => void {
  release = clear;
  return () => {
    if (release === clear) release = null;
  };
}

export function releaseSelection(): void {
  release?.();
}
