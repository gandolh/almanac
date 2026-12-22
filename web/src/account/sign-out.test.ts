import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { databasePath, openDb } from "../../../server/src/db/open";
import { startSignedInApp, type SignedInTestApp } from "../../../server/src/testing/testApp";
import { vapidEnv } from "../../../server/src/testing/vapid";
import { signOut } from "./actions";

const ENDPOINT = "https://fcm.googleapis.com/fcm/send/this-browser";
const OTHER_ENDPOINT = "https://fcm.googleapis.com/fcm/send/the-phone";
const keys = { p256dh: `B${"A".repeat(86)}`, auth: "A".repeat(22) };

let server: SignedInTestApp;
let subscribed: boolean;
let replace: ReturnType<typeof vi.fn>;

const storedEndpoints = () => {
  const db = openDb(databasePath(server.config.dataDir));
  try {
    return db.prepare("SELECT endpoint FROM push_subscriptions ORDER BY endpoint").pluck().all();
  } finally {
    db.close();
  }
};

async function toServer(url: string, init: RequestInit = {}): Promise<Response> {
  const response = await server.inject({
    method: init.method,
    url: url.replace("/almanac-api", ""),
    headers: { ...(init.headers as Record<string, string>), origin: server.config.publicOrigin },
    payload: init.body as string | undefined,
  });
  return new Response(response.body || null, {
    status: response.statusCode,
    headers: { "content-type": String(response.headers["content-type"] ?? "") },
  });
}

function browser({ subscription }: { subscription: boolean }) {
  subscribed = subscription;
  const current = {
    endpoint: ENDPOINT,
    unsubscribe: async () => {
      subscribed = false;
      return true;
    },
  };
  const registration = {
    scope: "https://almanac.example/",
    pushManager: { getSubscription: async () => (subscribed ? current : null) },
  };
  vi.stubGlobal("navigator", { serviceWorker: { getRegistration: async () => registration } });
}

async function save(endpoint: string): Promise<void> {
  const res = await server.inject({
    method: "PUT",
    url: "/api/push/subscriptions",
    payload: { endpoint, expirationTime: null, keys },
  });
  expect(res.statusCode).toBe(204);
}

const sessionStatus = async () => (await server.inject({ method: "GET", url: "/api/push/key" })).statusCode;

beforeEach(async () => {
  server = await startSignedInApp(vapidEnv());
  replace = vi.fn();
  vi.stubGlobal("window", { location: { replace } });
  vi.stubGlobal("location", { href: "https://almanac.example/settings" });
  vi.stubGlobal("fetch", toServer);
});

afterEach(async () => {
  vi.unstubAllGlobals();
  await server.close();
});

describe("signing out", () => {
  it("leaves no row for this browser in the push store, no subscription in it, and no session", async () => {
    browser({ subscription: true });
    await save(ENDPOINT);
    await save(OTHER_ENDPOINT);
    await signOut();
    expect(storedEndpoints()).toEqual([OTHER_ENDPOINT]);
    expect(subscribed).toBe(false);
    expect(await sessionStatus()).toBe(401);
    expect(replace).toHaveBeenCalledWith("/login");
  });

  it("signs out a browser with no subscription, and touches nobody's", async () => {
    browser({ subscription: false });
    await save(OTHER_ENDPOINT);
    await signOut();
    expect(storedEndpoints()).toEqual([OTHER_ENDPOINT]);
    expect(await sessionStatus()).toBe(401);
    expect(replace).toHaveBeenCalledWith("/login");
  });

  it("still signs out, unsubscribed, when the server never answers the delete", async () => {
    browser({ subscription: true });
    await save(ENDPOINT);
    vi.stubGlobal("fetch", (url: string, init?: RequestInit) =>
      init?.method === "DELETE" ? new Promise<Response>(() => undefined) : toServer(url, init),
    );
    await signOut();
    expect(subscribed).toBe(false);
    expect(await sessionStatus()).toBe(401);
    expect(replace).toHaveBeenCalledWith("/login");
  });
});
