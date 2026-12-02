import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { openDb, type Db } from "../../db/open.js";
import { createNotificationStore, type NewNotification, type NotificationStore } from "./store.js";

let db: Db;
let store: NotificationStore;

function addUser(name: string): string {
  db.prepare(
    `INSERT INTO auth_users (id, username, username_folded, password_hash, role, created_at, updated_at)
     VALUES (?, ?, ?, NULL, 'user', 0, 0)`,
  ).run(`id-${name}`, name, name);
  return `id-${name}`;
}

const reminder = (title: string, createdAt: number): NewNotification => ({
  kind: "reminder",
  title,
  body: "",
  url: "/almanac/day/2026/10/27",
  eventId: null,
  createdAt,
});

const count = () => (db.prepare("SELECT COUNT(*) AS n FROM notifications").get() as { n: number }).n;

beforeEach(() => {
  db = openDb(":memory:");
  store = createNotificationStore(db, 3);
});

afterEach(() => {
  db.close();
});

describe("the notification store", () => {
  it("lists a user's rows newest first, ties broken by the later id, and counts the unread", () => {
    const ana = addUser("ana");
    const ion = addUser("ion");
    store.add(ana, reminder("First", 1000));
    store.add(ana, reminder("Second", 2000));
    store.add(ana, reminder("Third", 2000));
    store.add(ion, reminder("Theirs", 3000));
    expect(store.list(ana).map((each) => each.title)).toEqual(["Third", "Second", "First"]);
    expect(store.list(ana)[0]).toMatchObject({ kind: "reminder", createdAt: "1970-01-01T00:00:02.000Z", read: false });
    expect(store.list(ana, 2)).toHaveLength(2);
    expect(store.unread(ana)).toBe(3);
    expect(store.unread(ion)).toBe(1);
  });

  it("keeps at most the cap per user, dropping that user's oldest", () => {
    const ana = addUser("ana");
    const ion = addUser("ion");
    store.add(ion, reminder("Theirs", 1));
    for (let n = 1; n <= 5; n++) store.add(ana, reminder(`R${n}`, n * 1000));
    expect(store.list(ana).map((each) => each.title)).toEqual(["R5", "R4", "R3"]);
    expect(store.list(ion).map((each) => each.title)).toEqual(["Theirs"]);
  });

  it("marks named rows read, and refuses the whole list when one id isn't the user's", () => {
    const ana = addUser("ana");
    const ion = addUser("ion");
    const a = store.add(ana, reminder("A", 1000));
    const b = store.add(ana, reminder("B", 2000));
    const theirs = store.add(ion, reminder("Theirs", 3000));
    expect(store.markRead(ana, [a, theirs], 5000)).toBe(false);
    expect(store.unread(ana)).toBe(2);
    expect(store.unread(ion)).toBe(1);
    expect(store.markRead(ana, [a, a], 5000)).toBe(true);
    expect(store.list(ana).map((each) => [each.id, each.read])).toEqual([
      [b, false],
      [a, true],
    ]);
    expect(store.markAllRead(ana, 6000)).toBe(1);
    expect(store.unread(ana)).toBe(0);
    expect(store.unread(ion)).toBe(1);
  });

  it("removes one of the user's rows, clears them all, and leaves another user's alone", () => {
    const ana = addUser("ana");
    const ion = addUser("ion");
    const a = store.add(ana, reminder("A", 1000));
    store.add(ana, reminder("B", 2000));
    const theirs = store.add(ion, reminder("Theirs", 3000));
    expect(store.remove(ana, theirs)).toBe(false);
    expect(store.remove(ana, a)).toBe(true);
    expect(store.remove(ana, a)).toBe(false);
    expect(store.list(ana).map((each) => each.title)).toEqual(["B"]);
    expect(store.clear(ana)).toBe(1);
    expect(store.list(ana)).toEqual([]);
    expect(store.list(ion).map((each) => each.title)).toEqual(["Theirs"]);
  });

  it("prunes rows created before a time, for every user", () => {
    const ana = addUser("ana");
    const ion = addUser("ion");
    store.add(ana, reminder("Old", 1000));
    store.add(ion, reminder("Old too", 1500));
    store.add(ana, reminder("New", 2000));
    expect(store.prune(2000)).toBe(2);
    expect(store.list(ana).map((each) => each.title)).toEqual(["New"]);
    expect(store.list(ion)).toEqual([]);
  });

  it("goes with its user, and outlives its event", () => {
    const ana = addUser("ana");
    db.prepare(
      `INSERT INTO calendars (id, user_id, name, color, visible, position, created_at, updated_at)
       VALUES (1, ?, 'Personal', 'blue', 1, 0, '', '')`,
    ).run(ana);
    db.prepare(
      `INSERT INTO events (id, user_id, calendar_id, title, all_day, start_date, end_date, tzid, search_text, created_at, updated_at)
       VALUES (7, ?, 1, 'Dentist', 1, '2026-10-27', '2026-10-28', 'UTC', 'dentist', '', '')`,
    ).run(ana);
    store.add(ana, { ...reminder("Dentist", 1000), eventId: 7 });
    db.prepare("DELETE FROM events WHERE id = 7").run();
    expect(db.prepare("SELECT event_id AS eventId FROM notifications").get()).toEqual({ eventId: null });
    expect(store.list(ana).map((each) => each.title)).toEqual(["Dentist"]);
    db.prepare("DELETE FROM auth_users WHERE id = ?").run(ana);
    expect(count()).toBe(0);
  });
});
