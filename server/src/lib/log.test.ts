import { describe, expect, it } from "vitest";
import { loggedPath } from "./log.js";

describe("loggedPath", () => {
  it("is the address without its query", () => {
    expect(loggedPath("/api/search?q=wombat")).toBe("/api/search");
    expect(loggedPath("/api/search?q=wombat?letters")).toBe("/api/search");
    expect(loggedPath("/api/calendars")).toBe("/api/calendars");
  });

  it("hides a feed link's token, with or without a query, and no other path's parts", () => {
    expect(loggedPath("/api/feed/abcDEF123_-xyz/almanac.ics")).toBe("/api/feed/<token>/almanac.ics");
    expect(loggedPath("/api/feed/abcDEF123_-xyz/almanac.ics?x=1")).toBe("/api/feed/<token>/almanac.ics");
    expect(loggedPath("/api/feed/abcDEF123_-xyz?x=1")).toBe("/api/feed/<token>");
    expect(loggedPath("/api/feed")).toBe("/api/feed");
    expect(loggedPath("/api/events/12")).toBe("/api/events/12");
  });
});
