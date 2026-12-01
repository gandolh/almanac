import type { FeedState } from "@almanac/shared";
import type { Db } from "../../db/open.js";
import { hashFeedToken, sameFeedTokenHash } from "./token.js";

export interface FeedTokenStore {
  state(userId: string): FeedState;
  replace(userId: string, token: string): string;
  remove(userId: string): boolean;
  userFor(token: string): string | undefined;
}

const NO_HASH = "0".repeat(64);

export function createFeedTokenStore(db: Db, now: () => Date = () => new Date()): FeedTokenStore {
  const createdAtOf = db.prepare<[string], { createdAt: string }>(
    "SELECT created_at AS createdAt FROM feed_tokens WHERE user_id = ?",
  );
  const upsert = db.prepare<[string, string, string]>(`
    INSERT INTO feed_tokens (user_id, token_hash, created_at) VALUES (?, ?, ?)
    ON CONFLICT (user_id) DO UPDATE SET token_hash = excluded.token_hash, created_at = excluded.created_at`);
  const deleteRow = db.prepare<[string]>("DELETE FROM feed_tokens WHERE user_id = ?");
  const byHash = db.prepare<[string], { userId: string; tokenHash: string }>(
    "SELECT user_id AS userId, token_hash AS tokenHash FROM feed_tokens WHERE token_hash = ?",
  );

  return {
    state(userId) {
      const createdAt = createdAtOf.get(userId)?.createdAt ?? null;
      return { on: createdAt !== null, createdAt };
    },
    replace(userId, token) {
      const at = now().toISOString();
      upsert.run(userId, hashFeedToken(token), at);
      return at;
    },
    remove: (userId) => deleteRow.run(userId).changes > 0,
    userFor(token) {
      const presented = hashFeedToken(token);
      const row = byHash.get(presented);
      const same = sameFeedTokenHash(row?.tokenHash ?? NO_HASH, presented);
      return row !== undefined && same ? row.userId : undefined;
    },
  };
}
