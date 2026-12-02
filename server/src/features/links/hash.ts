import { createHash } from "node:crypto";

const DTSTAMP = /^DTSTAMP[;:]/i;
const CONTINUATION = /^[ \t]/;

export function contentHash(text: string): string {
  const kept: string[] = [];
  let skipping = false;
  for (const line of text.replace(/^\uFEFF/, "").split(/\r\n|\n|\r/)) {
    if (skipping && CONTINUATION.test(line)) continue;
    skipping = DTSTAMP.test(line);
    if (!skipping) kept.push(line);
  }
  return createHash("sha256").update(kept.join("\n")).digest("hex");
}
