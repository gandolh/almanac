import { calendarListSchema } from "@almanac/shared";
import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { databasePath, openDb } from "./db/open.js";
import { startSignedInApp, startTestApp, type TestApp } from "./testing/testApp.js";

let t: TestApp | undefined;
let lines: string[] = [];
afterEach(async () => {
  await t?.close();
  t = undefined;
  lines = [];
});

describe("the app", () => {
  it("answers the health check", async () => {
    t = await startTestApp();
    const res = await t.app.inject({ method: "GET", url: "/api/health" });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: "ok" });
  });

  it("answers an unknown route in the error shape, once signed in (the session guard answers 401 before that)", async () => {
    const app = await startSignedInApp();
    t = app;
    const res = await app.inject({ method: "GET", url: "/api/nothing" });
    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual({ error: { code: "not_found", message: "There is no such route." } });
  });

  it("refuses to start on a bad environment", async () => {
    await expect(startTestApp({ PORT: "70000" })).rejects.toThrow("PORT");
  });
});

interface Line {
  msg: string;
  req?: Record<string, unknown>;
}

const server = { logger: { level: "info", stream: { write: (line: string) => void lines.push(line) } } };
const logged = (msg: string): Line[] =>
  lines.map((line) => JSON.parse(line) as Line).filter((line) => line.msg === msg);
const loggedUrls = () => logged("incoming request").map((line) => line.req?.["url"]);

describe("the log", () => {
  it("has a search's method, path, caller, status and time, and nothing of what was typed", async () => {
    const app = await startSignedInApp({}, { server });
    t = app;
    const calendars = await app.inject({ method: "GET", url: "/api/calendars" });
    const payload = {
      calendarId: calendarListSchema.parse(calendars.json()).calendars[0]?.id,
      title: "Wombat letters",
      allDay: false,
      start: "2030-01-07T16:00:00Z",
      end: "2030-01-07T17:00:00Z",
    };
    expect((await app.inject({ method: "POST", url: "/api/events", payload })).statusCode).toBe(201);
    const origin = await app.app.listen({ host: "127.0.0.1", port: 0 });
    lines = [];

    const res = await fetch(`${origin}/api/search?q=wombat%20letters`, {
      headers: { cookie: app.cookie, "accept-version": "1.x" },
    });

    expect(await res.json()).toMatchObject({ results: [{ title: "Wombat letters" }] });
    expect(logged("incoming request")).toMatchObject([{ time: expect.any(Number) as number }]);
    expect(logged("incoming request")[0]?.req).toEqual({
      method: "GET",
      url: "/api/search",
      version: "1.x",
      host: new URL(origin).host,
      remoteAddress: "127.0.0.1",
      remotePort: expect.any(Number) as number,
    });
    await expect
      .poll(() => logged("request completed"))
      .toMatchObject([{ res: { statusCode: 200 }, responseTime: expect.any(Number) as number }]);
    expect(lines.join("")).not.toMatch(/wombat|letters|\?/i);
  });

  it("has nothing typed from a search that is refused or an address with no route", async () => {
    const app = await startSignedInApp({}, { server });
    t = app;
    lines = [];

    const answers = [
      await app.app.inject({ method: "GET", url: "/api/search?q=wombat" }),
      await app.inject({ method: "GET", url: `/api/search?q=${"wombat".repeat(20)}` }),
      await app.inject({ method: "GET", url: "/api/nowhere?q=wombat" }),
    ];

    expect(answers.map((res) => res.statusCode)).toEqual([401, 400, 404]);
    expect(loggedUrls()).toEqual(["/api/search", "/api/search", "/api/nowhere"]);
    expect(lines.join("")).not.toMatch(/wombat|\?/);
  });

  it("names the path alone when a write from another origin is refused", async () => {
    const app = await startSignedInApp({}, { server });
    t = app;
    lines = [];

    const res = await app.inject({
      method: "POST",
      url: "/api/events?title=wombat",
      headers: { origin: "https://example.net" },
    });

    expect(res.statusCode).toBe(403);
    expect(logged("cross-origin write refused")).toMatchObject([{ method: "POST", url: "/api/events" }]);
    expect(lines.join("")).not.toMatch(/wombat|\?/);
  });

  it("says why a search ended in a 500, without the words searched for", async () => {
    const app = await startSignedInApp({}, { server });
    t = app;
    const db = openDb(databasePath(app.config.dataDir));
    db.exec("ALTER TABLE events RENAME TO events_gone");
    db.close();
    lines = [];

    const res = await app.inject({ method: "GET", url: "/api/search?q=wombat" });

    expect(res.statusCode).toBe(500);
    expect(logged("unhandled error")).toMatchObject([{ err: { message: "no such table: events" } }]);
    expect(lines.join("")).not.toMatch(/wombat|\?/);
  });

  it("names the route of a reply that fails its schema, and neither the address nor the reply's own text", async () => {
    t = await startTestApp({}, { server });
    t.app.get("/api/wrong/:name", { schema: { response: { 200: z.object({ count: z.number() }) } } }, () => ({
      count: "wombat in the reply",
    }));
    const cookie = await t.signIn();
    lines = [];

    const res = await t.app.inject({ method: "GET", url: "/api/wrong/one?q=wombat", headers: { cookie } });

    expect(res.statusCode).toBe(500);
    expect(logged("GET /api/wrong/:name: the reply doesn't match its schema")).toHaveLength(1);
    expect(lines.join("")).not.toMatch(/wombat|\?/);
  });

  it("keeps the level it is given", async () => {
    t = await startTestApp({}, { server: { logger: { ...server.logger, level: "warn" } } });
    const cookie = await t.signIn();
    expect(lines).toEqual([]);
    await t.app.inject({ method: "POST", url: "/api/events", headers: { cookie, origin: "https://example.net" } });
    expect(logged("cross-origin write refused")).toHaveLength(1);
  });
});
