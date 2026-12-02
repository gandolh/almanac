import { NOTIFICATIONS_LISTED, notificationListSchema, type Notification } from "@almanac/shared";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { databasePath, openDb, type Db } from "../../db/open.js";
import { featureApp } from "../../testing/featureApp.js";
import { startSignedInApp, type SignedInTestApp } from "../../testing/testApp.js";
import { notificationRoutes } from "./routes.js";
import { createNotificationStore, type NotificationStore } from "./store.js";

let t: SignedInTestApp;
let db: Db;
let store: NotificationStore;

function userId(username: string): string {
  return (db.prepare("SELECT id FROM auth_users WHERE username = ?").get(username) as { id: string }).id;
}

function add(username: string, title: string, createdAt: number): number {
  return store.add(userId(username), {
    kind: "reminder",
    title,
    body: "Str. Mare 4",
    url: "/almanac/day/2026/10/27",
    eventId: null,
    createdAt,
  });
}

async function list(inject = t.inject) {
  const res = await inject({ method: "GET", url: "/api/notifications" });
  expect(res.statusCode, res.body).toBe(200);
  return notificationListSchema.parse(res.json());
}

const read = (payload: object, inject = t.inject) =>
  inject({ method: "POST", url: "/api/notifications/read", payload });

beforeEach(async () => {
  t = await startSignedInApp({ REMINDER_TIMER: "off" });
  db = openDb(databasePath(t.dataDir));
  store = createNotificationStore(db);
});

afterEach(async () => {
  db.close();
  await t.close();
});

describe("/api/notifications", () => {
  it("answers 401 without a session", async () => {
    for (const [method, url] of [
      ["GET", "/api/notifications"],
      ["POST", "/api/notifications/read"],
      ["DELETE", "/api/notifications"],
      ["DELETE", "/api/notifications/1"],
    ] as const) {
      expect((await t.app.inject({ method, url, payload: {} })).statusCode, `${method} ${url}`).toBe(401);
    }
  });

  it("starts empty", async () => {
    expect(await list()).toEqual({ items: [], unread: 0 });
  });

  it("lists the newest 50, and counts every unread one", async () => {
    for (let n = 1; n <= NOTIFICATIONS_LISTED + 5; n++) add("owner", `Reminder ${n}`, Date.UTC(2026, 9, 27, 0, n));
    const { items, unread } = await list();
    expect(items).toHaveLength(NOTIFICATIONS_LISTED);
    expect(items[0]).toEqual({
      id: expect.any(Number),
      kind: "reminder",
      title: `Reminder ${NOTIFICATIONS_LISTED + 5}`,
      body: "Str. Mare 4",
      url: "/almanac/day/2026/10/27",
      createdAt: "2026-10-27T00:55:00.000Z",
      read: false,
    } satisfies Notification);
    expect(items.at(-1)?.title).toBe("Reminder 6");
    expect(unread).toBe(NOTIFICATIONS_LISTED + 5);
  });

  it("marks named ones read, then all", async () => {
    const a = add("owner", "A", 1000);
    add("owner", "B", 2000);
    add("owner", "C", 3000);
    expect((await read({ ids: [a] })).statusCode).toBe(204);
    let now = await list();
    expect(now.unread).toBe(2);
    expect(now.items.map((each) => [each.title, each.read])).toEqual([
      ["C", false],
      ["B", false],
      ["A", true],
    ]);
    expect((await read({ all: true })).statusCode).toBe(204);
    now = await list();
    expect(now.unread).toBe(0);
    expect(now.items.every((each) => each.read)).toBe(true);
  });

  it("removes one, then clears the rest", async () => {
    const a = add("owner", "A", 1000);
    add("owner", "B", 2000);
    expect((await t.inject({ method: "DELETE", url: `/api/notifications/${a}` })).statusCode).toBe(204);
    expect((await list()).items.map((each) => each.title)).toEqual(["B"]);
    expect((await t.inject({ method: "DELETE", url: "/api/notifications" })).statusCode).toBe(204);
    expect(await list()).toEqual({ items: [], unread: 0 });
    expect((await t.inject({ method: "DELETE", url: "/api/notifications" })).statusCode).toBe(204);
  });

  it("keeps each user to their own: another's id answers 404 and changes nothing", async () => {
    const other = await t.signInAs("other");
    const mine = add("owner", "Mine", 1000);
    const theirs = add("other", "Theirs", 2000);
    const notFound = { error: { code: "not_found", message: "There is no such notification." } };

    const removed = await t.inject({ method: "DELETE", url: `/api/notifications/${theirs}` });
    expect(removed.statusCode).toBe(404);
    expect(removed.json()).toEqual(notFound);
    const marked = await read({ ids: [mine, theirs] });
    expect(marked.statusCode).toBe(404);
    expect(marked.json()).toEqual(notFound);

    expect((await list()).items.map((each) => [each.title, each.read])).toEqual([["Mine", false]]);
    expect(await list(other.inject)).toMatchObject({ items: [{ title: "Theirs", read: false }], unread: 1 });

    expect((await read({ all: true })).statusCode).toBe(204);
    expect((await t.inject({ method: "DELETE", url: "/api/notifications" })).statusCode).toBe(204);
    expect(await list(other.inject)).toMatchObject({ items: [{ title: "Theirs", read: false }], unread: 1 });
  });

  it("answers 404 for an id that isn't one, and for one already gone", async () => {
    const a = add("owner", "A", 1000);
    await t.inject({ method: "DELETE", url: `/api/notifications/${a}` });
    for (const id of [String(a), "0", "abc", "1e3", "99999999999999999999"]) {
      expect((await t.inject({ method: "DELETE", url: `/api/notifications/${id}` })).statusCode, id).toBe(404);
    }
    expect((await read({ ids: [a] })).statusCode).toBe(404);
  });

  it("refuses a read body that is neither ids nor all", async () => {
    for (const payload of [
      {},
      { ids: [] },
      { ids: [0] },
      { ids: ["1"] },
      { ids: Array.from({ length: 201 }, (_, n) => n + 1) },
      { all: false },
      { all: true, ids: [1] },
    ]) {
      const res = await read(payload);
      expect(res.statusCode, JSON.stringify(payload)).toBe(400);
      expect(res.json<{ error: { code: string } }>().error.code).toBe("validation");
    }
  });

  it("refuses a change from another origin", async () => {
    add("owner", "A", 1000);
    const res = await t.inject({
      method: "DELETE",
      url: "/api/notifications",
      headers: { origin: "https://elsewhere.example" },
    });
    expect(res.statusCode).toBe(403);
    expect((await list()).items).toHaveLength(1);
  });
});

describe("the reply schema", () => {
  const bare = (rows: unknown, unread: unknown = 0) =>
    featureApp(notificationRoutes, {
      notifications: { list: () => rows as Notification[], unread: () => unread as number } as never,
    });

  const row = {
    id: 1,
    kind: "reminder",
    title: "Dentist, 14:30",
    body: "",
    url: "/almanac/day/2026/10/27",
    createdAt: "2026-10-27T12:20:00.000Z",
    read: false,
  };

  it("strips a field the schema doesn't name", async () => {
    const app = await bare([{ ...row, userId: "user-1", eventId: 7 }], 1);
    const res = await app.inject({ method: "GET", url: "/api/notifications" });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ items: [row], unread: 1 });
    await app.close();
  });

  it("answers 500 with the fixed message for a reply that fails its schema", async () => {
    const app = await bare([{ ...row, kind: "email" }]);
    const res = await app.inject({ method: "GET", url: "/api/notifications" });
    expect(res.statusCode).toBe(500);
    expect(res.json()).toEqual({ error: { code: "internal", message: "Something went wrong on the server." } });
    await app.close();
  });

  it("keeps a thrown message out of the reply", async () => {
    const app = await featureApp(notificationRoutes, {
      notifications: {
        list: () => {
          throw new Error("no such table: notifications");
        },
      } as never,
    });
    const res = await app.inject({ method: "GET", url: "/api/notifications" });
    expect(res.statusCode).toBe(500);
    expect(res.body).not.toContain("notifications");
    await app.close();
  });
});
