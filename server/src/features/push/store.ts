import { PUSH_SUBSCRIPTIONS_PER_USER } from "@almanac/shared";
import type { Db } from "../../db/open.js";

export interface PushSubscriptionKeys {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export interface StoredPushSubscription extends PushSubscriptionKeys {
  createdAt: string;
  lastSuccessAt: string | null;
}

export interface PushSubscriptionStore {
  save(userId: string, subscription: PushSubscriptionKeys): void;
  remove(userId: string, endpoint: string): boolean;
  list(userId: string): StoredPushSubscription[];
  userIds(): string[];
  forget(endpoint: string): void;
  markDelivered(endpoint: string): void;
}

interface Row {
  endpoint: string;
  p256dh: string;
  auth: string;
  createdAt: string;
  lastSuccessAt: string | null;
}

export function createPushSubscriptionStore(db: Db, now: () => Date = () => new Date()): PushSubscriptionStore {
  const holderOf = db.prepare<[string], { userId: string }>(
    "SELECT user_id AS userId FROM push_subscriptions WHERE endpoint = ?",
  );
  const insertRow = db.prepare<[Record<string, string>]>(`
    INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth, created_at)
    VALUES (@userId, @endpoint, @p256dh, @auth, @at)`);
  const rekeyRow = db.prepare<[Record<string, string>]>(
    "UPDATE push_subscriptions SET p256dh = @p256dh, auth = @auth WHERE endpoint = @endpoint",
  );
  const trimRows = db.prepare<[string, string, number]>(`
    DELETE FROM push_subscriptions WHERE user_id = ? AND id NOT IN (
      SELECT id FROM push_subscriptions WHERE user_id = ? ORDER BY id DESC LIMIT ?)`);
  const listRows = db.prepare<[string], Row>(`
    SELECT endpoint, p256dh, auth, created_at AS createdAt, last_success_at AS lastSuccessAt
    FROM push_subscriptions WHERE user_id = ? ORDER BY id`);
  const users = db.prepare<[], { userId: string }>(
    "SELECT DISTINCT user_id AS userId FROM push_subscriptions ORDER BY user_id",
  );
  const deleteOwn = db.prepare<[string, string]>("DELETE FROM push_subscriptions WHERE endpoint = ? AND user_id = ?");
  const deleteAny = db.prepare<[string]>("DELETE FROM push_subscriptions WHERE endpoint = ?");
  const delivered = db.prepare<[string, string]>(
    "UPDATE push_subscriptions SET last_success_at = ? WHERE endpoint = ?",
  );

  const save = db.transaction((userId: string, { endpoint, p256dh, auth }: PushSubscriptionKeys) => {
    const holder = holderOf.get(endpoint)?.userId;
    if (holder === userId) {
      rekeyRow.run({ endpoint, p256dh, auth });
    } else {
      if (holder !== undefined) deleteAny.run(endpoint);
      insertRow.run({ userId, endpoint, p256dh, auth, at: now().toISOString() });
    }
    trimRows.run(userId, userId, PUSH_SUBSCRIPTIONS_PER_USER);
  });

  return {
    save(userId, subscription) {
      save(userId, subscription);
    },
    remove: (userId, endpoint) => deleteOwn.run(endpoint, userId).changes > 0,
    list: (userId) => listRows.all(userId),
    userIds: () => users.all().map((row) => row.userId),
    forget(endpoint) {
      deleteAny.run(endpoint);
    },
    markDelivered(endpoint) {
      delivered.run(now().toISOString(), endpoint);
    },
  };
}
