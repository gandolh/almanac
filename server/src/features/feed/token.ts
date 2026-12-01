import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

export const FEED_TOKEN_BYTES = 32;

export const FEED_TOKEN_LENGTH = Math.ceil((FEED_TOKEN_BYTES * 4) / 3);

const TOKEN_SHAPE = new RegExp(`^[A-Za-z0-9_-]{${FEED_TOKEN_LENGTH}}$`);

export function generateFeedToken(): string {
  return randomBytes(FEED_TOKEN_BYTES).toString("base64url");
}

export function isFeedTokenShaped(value: string): boolean {
  return TOKEN_SHAPE.test(value);
}

export function hashFeedToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

export function sameFeedTokenHash(stored: string, presented: string): boolean {
  const a = Buffer.from(stored, "hex");
  const b = Buffer.from(presented, "hex");
  if (a.length !== 32 || b.length !== 32) return false;
  return timingSafeEqual(a, b);
}
