import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { gzipSync } from "node:zlib";
import { LINK_ERROR_MESSAGES, LINK_MAX_BYTES, NOT_A_GOOGLE_ADDRESS } from "@almanac/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CHOIR, PRIVATE_ADDRESS, PUBLIC_ADDRESS, googleFeed } from "../../testing/link-fixtures.js";
import { checkAddress } from "./address.js";
import { AddressError, LinkError } from "./errors.js";
import { createCalendarFetcher, type FetchLike } from "./fetch.js";
import { contentHash } from "./hash.js";

const FILE = googleFeed({ name: "Choir" }, CHOIR);

function stub(answer: (url: string, init: RequestInit) => Response | Promise<Response>) {
  return vi.fn<FetchLike>(async (url, init) => answer(url, init));
}

async function failure(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error("expected a failure");
}

async function codeOf(promise: Promise<unknown>): Promise<string> {
  const error = await failure(promise);
  expect(error).toBeInstanceOf(LinkError);
  expect((error as LinkError).message).toBe(LINK_ERROR_MESSAGES[(error as LinkError).code]);
  return (error as LinkError).code;
}

describe("checkAddress", () => {
  it("takes Google's secret and public addresses, and says which", () => {
    expect(checkAddress(PRIVATE_ADDRESS)).toEqual({ url: PRIVATE_ADDRESS, kind: "private" });
    expect(checkAddress(`  ${PUBLIC_ADDRESS}\n`)).toEqual({ url: PUBLIC_ADDRESS, kind: "public" });
    expect(checkAddress(PUBLIC_ADDRESS.replace("calendar.google.com", "CALENDAR.Google.com")).url).toBe(PUBLIC_ADDRESS);
  });

  it.each([
    ["plain http", PUBLIC_ADDRESS.replace("https:", "http:")],
    ["another host", PUBLIC_ADDRESS.replace("calendar.google.com", "calendar.google.com.example.org")],
    ["a look-alike host", PUBLIC_ADDRESS.replace("calendar.google.com", "calendar-google.com")],
    ["loopback", "https://127.0.0.1/calendar/ical/x/public/basic.ics"],
    ["a port", PUBLIC_ADDRESS.replace("calendar.google.com", "calendar.google.com:8443")],
    ["a user", PUBLIC_ADDRESS.replace("https://", "https://ana@")],
    ["a query", `${PUBLIC_ADDRESS}?ctz=Europe/Bucharest`],
    ["a fragment", `${PUBLIC_ADDRESS}#x`],
    ["the embed page", "https://calendar.google.com/calendar/embed?src=ana%40gmail.com"],
    ["no key", "https://calendar.google.com/calendar/ical/ana%40gmail.com/private-/basic.ics"],
    ["an extra segment", "https://calendar.google.com/calendar/ical/ana%40gmail.com/x/public/basic.ics"],
    ["a different file", PUBLIC_ADDRESS.replace("basic.ics", "full.ics")],
    ["too long", PUBLIC_ADDRESS.replace("en.romanian", "x".repeat(2000))],
    ["not an address", "Holidays in Romania"],
    ["nothing", " "],
  ])("refuses %s", (_label, raw) => {
    expect(() => checkAddress(raw)).toThrow(AddressError);
    expect(() => checkAddress(raw)).toThrow(NOT_A_GOOGLE_ADDRESS);
  });
});

describe("contentHash", () => {
  it("ignores the DTSTAMP lines, folded ones included, and nothing else", () => {
    const later = googleFeed({ name: "Choir", stamp: "20261202T111500Z" }, CHOIR);
    expect(later).not.toBe(FILE);
    expect(contentHash(later)).toBe(contentHash(FILE));
    const folded = FILE.replace("DTSTAMP:20261202T101500Z", "DTSTAMP:2026120\r\n 2T101500Z");
    expect(contentHash(folded)).toBe(contentHash(FILE));
    expect(contentHash(FILE.replace("Choir rehearsal", "Choir practice"))).not.toBe(contentHash(FILE));
    expect(contentHash(FILE)).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe("createCalendarFetcher", () => {
  it("asks once, without following redirects, and answers the file", async () => {
    const fetch = stub(() => new Response(FILE, { status: 200, headers: { "content-type": "text/calendar" } }));
    await expect(createCalendarFetcher({ fetch })(PUBLIC_ADDRESS)).resolves.toBe(FILE);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0]?.[0]).toBe(PUBLIC_ADDRESS);
    expect(fetch.mock.calls[0]?.[1]).toMatchObject({ redirect: "manual" });
  });

  it("refuses an address off Google's host before any request", async () => {
    const fetch = stub(() => new Response(FILE));
    const error = await failure(
      createCalendarFetcher({ fetch })("https://127.0.0.1:8809/calendar/ical/x/public/basic.ics"),
    );
    expect(error).toBeInstanceOf(AddressError);
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each([
    [404, "not_found"],
    [410, "not_found"],
    [401, "refused"],
    [403, "refused"],
    [500, "unavailable"],
    [503, "unavailable"],
  ])("names a %i %s", async (status, code) => {
    const fetch = stub(() => new Response("nope", { status }));
    expect(await codeOf(createCalendarFetcher({ fetch })(PUBLIC_ADDRESS))).toBe(code);
  });

  it("treats a 302 as unavailable and doesn't follow it", async () => {
    const fetch = stub(() => new Response(null, { status: 302, headers: { location: "https://example.com/" } }));
    expect(await codeOf(createCalendarFetcher({ fetch })(PUBLIC_ADDRESS))).toBe("unavailable");
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("treats a network error and the timeout as unavailable", async () => {
    const down = stub(() => Promise.reject(new TypeError("fetch failed")));
    expect(await codeOf(createCalendarFetcher({ fetch: down })(PUBLIC_ADDRESS))).toBe("unavailable");
    const silent = stub(
      (_url, init) =>
        new Promise<Response>((_resolve, reject) => {
          init.signal?.addEventListener("abort", () => reject(init.signal?.reason));
        }),
    );
    expect(await codeOf(createCalendarFetcher({ fetch: silent, timeoutMs: 20 })(PUBLIC_ADDRESS))).toBe("unavailable");
  });

  it("says not_calendar for a body without BEGIN:VCALENDAR", async () => {
    const fetch = stub(() => new Response("<!doctype html><title>Sign in</title>", { status: 200 }));
    expect(await codeOf(createCalendarFetcher({ fetch })(PUBLIC_ADDRESS))).toBe("not_calendar");
  });

  it("stops reading past 20 MB", async () => {
    const chunk = new Uint8Array(1024 * 1024).fill(65);
    let sent = 0;
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        sent++;
        controller.enqueue(chunk);
      },
    });
    const fetch = stub(() => new Response(body, { status: 200 }));
    expect(await codeOf(createCalendarFetcher({ fetch })(PUBLIC_ADDRESS))).toBe("too_large");
    expect(sent * chunk.byteLength).toBeLessThanOrEqual(LINK_MAX_BYTES + 3 * chunk.byteLength);
  });

  describe("with Node's fetch against a loopback server", () => {
    let server: Server | undefined;
    afterEach(async () => {
      await new Promise((resolve) => server?.close(resolve));
      server = undefined;
    });

    async function serve(body: Buffer): Promise<FetchLike> {
      server = createServer((_request, response) => {
        response.writeHead(200, { "content-type": "text/calendar", "content-encoding": "gzip" });
        response.end(body);
      });
      await new Promise<void>((resolve) => server?.listen(0, "127.0.0.1", resolve));
      const { port } = server.address() as AddressInfo;
      return (_url, init) => fetch(`http://127.0.0.1:${port}/`, init);
    }

    it("reads a gzip body", async () => {
      const forward = await serve(gzipSync(FILE));
      await expect(createCalendarFetcher({ fetch: forward })(PUBLIC_ADDRESS)).resolves.toBe(FILE);
    });

    it("counts the 20 MB after decompression", async () => {
      const large = Buffer.alloc(LINK_MAX_BYTES + 1024, "A");
      const packed = gzipSync(large);
      expect(packed.byteLength).toBeLessThan(1024 * 1024);
      const forward = await serve(packed);
      expect(await codeOf(createCalendarFetcher({ fetch: forward })(PUBLIC_ADDRESS))).toBe("too_large");
    });
  });
});
