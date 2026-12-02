import type { Link } from "@almanac/shared";
import { describe, expect, it, vi } from "vitest";
import { createLinksStore, type LinksSource } from "./links";

vi.mock("../auth/session", () => ({ authClient: () => ({ getState: () => ({ status: "signed_in" }), subscribe: () => () => undefined }) }));

function link(calendarId: number, fields: Partial<Link> = {}): Link {
  return {
    calendarId,
    name: `Linked ${calendarId}`,
    color: "red",
    kind: "public",
    eventCount: 1,
    lastSyncedAt: "2026-11-11T08:00:00Z",
    lastError: null,
    lastErrorAt: null,
    window: { from: "2025-11-11", to: "2028-11-11" },
    ...fields,
  };
}

function source(first: Link[]): LinksSource {
  return {
    list: () => Promise.resolve(first),
    create: (body) => Promise.resolve(link(9, { name: body.url })),
    replace: (id) => Promise.resolve(link(id, { lastError: null })),
    sync: (id) => Promise.resolve(link(id, { eventCount: 5 })),
  };
}

describe("the links store", () => {
  it("loads the list, then adds, updates and forgets links", async () => {
    const store = createLinksStore(source([link(7, { lastError: "not_found" })]));
    await store.resource.refresh();
    const names = () => store.resource.store.getState().value.map((each) => each.calendarId);
    expect(names()).toEqual([7]);

    await store.create({ url: "https://calendar.example/a.ics" });
    expect(names()).toEqual([7, 9]);

    await store.replace(7, "https://calendar.example/b.ics");
    expect(store.resource.store.getState().value[0]?.lastError).toBeNull();

    await store.sync(9);
    expect(store.resource.store.getState().value[1]?.eventCount).toBe(5);

    store.forget(7);
    expect(names()).toEqual([9]);
  });
});
