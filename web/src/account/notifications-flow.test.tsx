// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { signOut, SignOutError } from "./actions";
import { MESSAGES, Notifications, blockedHelp } from "./Notifications";

const KEY = "AQID";

interface FakeBrowser {
  permission: NotificationPermission;
  subscribed: boolean;
  subscribing?: () => Promise<void>;
}

function browser({ permission, subscribed, subscribing }: FakeBrowser) {
  let on = subscribed;
  const subscription = {
    endpoint: "https://push.example/this-browser",
    options: { applicationServerKey: new Uint8Array([1, 2, 3]).buffer },
    toJSON: () => ({ endpoint: "https://push.example/this-browser", keys: { p256dh: "p", auth: "a" } }),
    unsubscribe: async () => {
      on = false;
      return true;
    },
  };
  const registration = {
    scope: new URL("/", window.location.href).href,
    active: {},
    pushManager: {
      getSubscription: async () => (on ? subscription : null),
      subscribe: async () => {
        await subscribing?.();
        on = true;
        return subscription;
      },
    },
  };
  vi.stubGlobal("Notification", { permission, requestPermission: async () => permission });
  vi.stubGlobal("PushManager", class {});
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  Object.defineProperty(navigator, "serviceWorker", {
    configurable: true,
    value: { getRegistration: async () => registration },
  });
  return { isSubscribed: () => on };
}

function server(answer: (method: string) => Response | Promise<Response>) {
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) =>
    url.endsWith("/api/push/key") ? Response.json({ publicKey: KEY }) : answer(init?.method ?? "GET"),
  );
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, "serviceWorker");
});

describe("the Notifications dialog in a browser", () => {
  it("stays on when the server couldn't save the subscription it already has", async () => {
    browser({ permission: "granted", subscribed: true });
    server(() => Promise.reject(new TypeError("offline")));
    render(<Notifications />);
    expect(await screen.findByText(MESSAGES.on)).toBeTruthy();
  });

  it("turns off when the server can't be reached", async () => {
    browser({ permission: "granted", subscribed: true });
    server((method) =>
      method === "DELETE" ? Promise.reject(new TypeError("offline")) : new Response(null, { status: 204 }),
    );
    render(<Notifications />);
    await userEvent.click(await screen.findByRole("switch"));
    expect(await screen.findByText(MESSAGES.off)).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("says where to lift a block the browser already has", async () => {
    browser({ permission: "denied", subscribed: false });
    server(() => new Response(null, { status: 204 }));
    render(<Notifications />);
    expect(await screen.findByText(blockedHelp(false))).toBeTruthy();
  });
});

describe("the Notifications dialog when a sign-out that fails comes in between", () => {
  async function turnOnUntilItSubscribes() {
    let letGo!: () => void;
    let arrive!: () => void;
    const held = new Promise<void>((resolve) => (letGo = resolve));
    const reached = new Promise<void>((resolve) => (arrive = resolve));
    let isFirst = true;
    const subscribing = async () => {
      if (!isFirst) return;
      isFirst = false;
      arrive();
      await held;
    };
    const { isSubscribed } = browser({ permission: "granted", subscribed: false, subscribing });
    vi.stubGlobal("fetch", async (url: string) => {
      if (url.endsWith("/api/push/key")) return Response.json({ publicKey: KEY });
      if (url.endsWith("/auth/logout")) return Response.json({ error: "internal" }, { status: 503 });
      return new Response(null, { status: 204 });
    });
    render(<Notifications />);
    fireEvent.click(await screen.findByRole("switch"));
    await reached;
    return { letGo, isSubscribed };
  }

  const asFarAsItGets = async () => {
    for (let i = 0; i < 50; i += 1) await new Promise((resolve) => setImmediate(resolve));
  };

  it("shows that they are on when the sign-out waited for them", async () => {
    const { letGo, isSubscribed } = await turnOnUntilItSubscribes();
    const signedOut = signOut().catch((error: unknown) => error);
    await asFarAsItGets();
    letGo();
    expect(await screen.findByText(MESSAGES.on)).toBeTruthy();
    const error = await signedOut;
    expect(error instanceof SignOutError && (await error.pushBack)).toBe(true);
    expect(isSubscribed()).toBe(true);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("says that it couldn't turn them on when the sign-out stopped waiting", async () => {
    const { letGo, isSubscribed } = await turnOnUntilItSubscribes();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const signedOut = signOut().catch((error: unknown) => error);
    await vi.advanceTimersByTimeAsync(5000);
    expect(await signedOut).toBeInstanceOf(SignOutError);
    vi.useRealTimers();
    letGo();
    expect((await screen.findByRole("alert")).textContent).toBe("Couldn't turn notifications on. Try again.");
    expect(screen.getByText(MESSAGES.off)).toBeTruthy();
    expect(isSubscribed()).toBe(false);
  });

  it("stays off when the switch is pressed on and off and the old turning on ends after that", async () => {
    const { letGo, isSubscribed } = await turnOnUntilItSubscribes();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const signedOut = signOut().catch((error: unknown) => error);
    await vi.advanceTimersByTimeAsync(5000);
    expect(await signedOut).toBeInstanceOf(SignOutError);
    vi.useRealTimers();
    cleanup();
    render(<Notifications />);
    fireEvent.click(await screen.findByRole("switch"));
    expect(await screen.findByText(MESSAGES.on)).toBeTruthy();
    fireEvent.click(screen.getByRole("switch"));
    expect(await screen.findByText(MESSAGES.off)).toBeTruthy();
    letGo();
    await asFarAsItGets();
    expect(isSubscribed()).toBe(false);
  });
});
