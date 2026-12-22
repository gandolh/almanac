// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MESSAGES, Notifications, blockedHelp } from "./Notifications";

const KEY = "AQID";

function browser({ permission, subscribed }: { permission: NotificationPermission; subscribed: boolean }) {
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
    pushManager: { getSubscription: async () => (on ? subscription : null) },
  };
  vi.stubGlobal("Notification", { permission, requestPermission: async () => permission });
  vi.stubGlobal("PushManager", class {});
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  Object.defineProperty(navigator, "serviceWorker", {
    configurable: true,
    value: { getRegistration: async () => registration },
  });
}

function server(answer: (method: string) => Response | Promise<Response>) {
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) =>
    url.endsWith("/api/push/key") ? Response.json({ publicKey: KEY }) : answer(init?.method ?? "GET"),
  );
}

afterEach(() => {
  cleanup();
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
