// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AccountMenu } from "./AccountMenu";

const UNREACHABLE = "Almanac can't be reached. Check your connection and try again.";
const WITH_PUSH_OFF = `${UNREACHABLE} Notifications are off in this browser now.`;
const SIGNED_IN = { user: { id: "u1", username: "ana" }, session: {}, ward: { enabled: false, linked: false } };
const PUBLIC_KEY = `B${"A".repeat(86)}`;

type Answer = () => Response;
const offline: Answer = () => {
  throw new TypeError("Failed to fetch");
};
const saved: Answer = () => new Response(null, { status: 204 });
const key: Answer = () => Response.json({ publicKey: PUBLIC_KEY });

let subscribed: boolean;
let asked: { key: ((answer: Answer) => void)[]; logout: ((answer: Answer) => void)[] };

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  subscribed = true;
  asked = { key: [], logout: [] };
  const endpoint = "https://push.example/this-browser";
  const subscription = {
    endpoint,
    options: { applicationServerKey: null },
    toJSON: () => ({ endpoint, keys: { p256dh: "p", auth: "a" } }),
    unsubscribe: async () => !(subscribed = false),
  };
  const registration = {
    scope: new URL("/", window.location.href).href,
    active: {},
    pushManager: {
      getSubscription: async () => (subscribed ? subscription : null),
      subscribe: async () => ((subscribed = true), subscription),
    },
  };
  Object.defineProperty(navigator, "serviceWorker", {
    configurable: true,
    value: { getRegistration: async () => registration },
  });
  vi.stubGlobal("Notification", { permission: "granted" });
  vi.stubGlobal("fetch", async (url: string) => {
    if (url.endsWith("/auth/session")) return Response.json(SIGNED_IN);
    const waiting = url.endsWith("/auth/logout") ? asked.logout : url.endsWith("/api/push/key") ? asked.key : undefined;
    if (waiting === undefined) return saved();
    return new Promise<Answer>((resolve) => waiting.push(resolve)).then((answer) => answer());
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  Reflect.deleteProperty(navigator, "serviceWorker");
});

const settle = () =>
  act(async () => {
    for (let i = 0; i < 20; i += 1) await new Promise((resolve) => setImmediate(resolve));
  });
const wait = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
const notice = () => screen.getByRole("status").textContent;

async function pressSignOut(): Promise<void> {
  fireEvent.click(screen.getByRole("button", { name: "Account: ana" }));
  await settle();
  fireEvent.click(screen.getByRole("menuitem", { name: "Sign out" }));
  await settle();
}

async function openPage() {
  const page = render(<AccountMenu />);
  await settle();
  return page;
}

async function answer(waiting: ((answer: Answer) => void)[], as: Answer): Promise<void> {
  const next = waiting.shift();
  if (next === undefined) throw new Error("Nothing was asked.");
  next(as);
  await settle();
}

describe("a sign-out that fails, in the account menu", () => {
  it("says why for six seconds, and nothing of notifications in a browser without them", async () => {
    subscribed = false;
    await openPage();
    await pressSignOut();
    await answer(asked.logout, offline);
    expect(notice()).toBe(UNREACHABLE);
    expect(asked.key).toEqual([]);
    await wait(5999);
    expect(notice()).toBe(UNREACHABLE);
    await wait(1);
    expect(notice()).toBe("");
  });

  it("says at once why, then that notifications are off, for six seconds more", async () => {
    await openPage();
    await pressSignOut();
    await answer(asked.logout, offline);
    expect(notice()).toBe(UNREACHABLE);
    await wait(4000);
    await answer(asked.key, offline);
    expect(notice()).toBe(WITH_PUSH_OFF);
    await wait(5999);
    expect(notice()).toBe(WITH_PUSH_OFF);
    await wait(1);
    expect(notice()).toBe("");
  });

  it("says that they are off while the first notice still shows, when nothing answers", async () => {
    await openPage();
    await pressSignOut();
    await answer(asked.logout, offline);
    await wait(4999);
    expect(notice()).toBe(UNREACHABLE);
    await wait(1);
    expect(notice()).toBe(WITH_PUSH_OFF);
  });

  it("says nothing of it when they are on again", async () => {
    await openPage();
    await pressSignOut();
    await answer(asked.logout, offline);
    await answer(asked.key, key);
    expect(subscribed).toBe(true);
    expect(notice()).toBe(UNREACHABLE);
    await wait(6000);
    expect(notice()).toBe("");
  });

  it("drops both at a new press, and says them again when that one fails too", async () => {
    await openPage();
    await pressSignOut();
    await answer(asked.logout, offline);
    await pressSignOut();
    expect(notice()).toBe("");
    await answer(asked.key, offline);
    expect(notice()).toBe("");
    await answer(asked.logout, offline);
    expect(notice()).toBe(UNREACHABLE);
    await answer(asked.key, offline);
    expect(notice()).toBe(WITH_PUSH_OFF);
  });

  it("leaves no notice waiting when the menu is gone before either answer", async () => {
    const early = await openPage();
    await pressSignOut();
    early.unmount();
    await answer(asked.logout, offline);
    await answer(asked.key, offline);
    expect(vi.getTimerCount()).toBe(0);

    subscribed = true;
    const late = await openPage();
    await pressSignOut();
    await answer(asked.logout, offline);
    late.unmount();
    await answer(asked.key, offline);
    expect(vi.getTimerCount()).toBe(0);
  });
});
