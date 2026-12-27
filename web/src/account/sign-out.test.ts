import { locks } from "node:worker_threads";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { databasePath, openDb } from "../../../server/src/db/open";
import { startSignedInApp, type SignedInTestApp } from "../../../server/src/testing/testApp";
import { vapidEnv } from "../../../server/src/testing/vapid";
import { signOut, SignOutError, turnPushOff, turnPushOn } from "./actions";

const ENDPOINT = "https://fcm.googleapis.com/fcm/send/this-browser";
const OTHER_ENDPOINT = "https://fcm.googleapis.com/fcm/send/the-phone";
const NEW_ENDPOINT = "https://fcm.googleapis.com/fcm/send/this-browser-again";
const NEWER_ENDPOINT = "https://fcm.googleapis.com/fcm/send/this-browser-once-more";
const keys = { p256dh: `B${"A".repeat(86)}`, auth: "A".repeat(22) };

let server: SignedInTestApp;
let subscribed: boolean;
let replace: ReturnType<typeof vi.fn>;

const BROWSERS = [
  { kind: "without Web Locks", hasLocks: false },
  { kind: "with Web Locks", hasLocks: true },
];
let origins = 0;

function webLocksOfANewOrigin(): Pick<LockManager, "request"> {
  origins += 1;
  const origin = `origin-${origins}`;
  const request = (name: string, ...rest: unknown[]) =>
    Reflect.apply(locks.request, locks, [`${origin} ${name}`, ...rest]) as Promise<unknown>;
  return { request };
}

const navigatorWith = (serviceWorker: object, hasLocks: boolean) =>
  hasLocks ? { serviceWorker, locks: webLocksOfANewOrigin() } : { serviceWorker };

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

function browser({ subscription, hasLocks }: { subscription: boolean; hasLocks: boolean }) {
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
  vi.stubGlobal("navigator", navigatorWith({ getRegistration: async () => registration }, hasLocks));
}

async function save(endpoint: string): Promise<void> {
  const res = await server.inject({
    method: "PUT",
    url: "/api/push/subscriptions",
    payload: { endpoint, expirationTime: null, keys },
  });
  expect(res.statusCode).toBe(204);
}

async function deleteRow(endpoint: string): Promise<void> {
  const res = await server.inject({ method: "DELETE", url: "/api/push/subscriptions", payload: { endpoint } });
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

describe.each(BROWSERS)("signing out $kind", ({ hasLocks }) => {
  it("leaves no row for this browser in the push store, no subscription in it, and no session", async () => {
    browser({ subscription: true, hasLocks });
    await save(ENDPOINT);
    await save(OTHER_ENDPOINT);
    await signOut();
    expect(storedEndpoints()).toEqual([OTHER_ENDPOINT]);
    expect(subscribed).toBe(false);
    expect(await sessionStatus()).toBe(401);
    expect(replace).toHaveBeenCalledWith("/login");
  });

  it("signs out a browser with no subscription, and touches nobody's", async () => {
    browser({ subscription: false, hasLocks });
    await save(OTHER_ENDPOINT);
    await signOut();
    expect(storedEndpoints()).toEqual([OTHER_ENDPOINT]);
    expect(await sessionStatus()).toBe(401);
    expect(replace).toHaveBeenCalledWith("/login");
  });

  it("still signs out, unsubscribed, when the server never answers the delete", async () => {
    browser({ subscription: true, hasLocks });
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

type Step = "key" | "subscribe" | "save" | "saved" | "logout";

function hold() {
  let open!: () => void;
  let arrive!: () => void;
  const opened = new Promise<void>((resolve) => (open = resolve));
  const reached = new Promise<void>((resolve) => (arrive = resolve));
  const pass = () => {
    arrive();
    return opened;
  };
  return { open, reached, pass };
}

const asFarAsItGets = async () => {
  for (let i = 0; i < 200; i += 1) await new Promise((resolve) => setImmediate(resolve));
};

describe.each(BROWSERS)("a sign-out that fails $kind", ({ hasLocks }) => {
  let holds: Partial<Record<Step, ReturnType<typeof hold>>>;
  let failing: Partial<Record<Step, number | "offline">>;
  let logouts: number;
  let saves: number;
  let questions: number;
  let question: ReturnType<typeof hold> | undefined;
  let permission: NotificationPermission;
  let scope: string;
  let pageGone: boolean;
  let nextEndpoints: string[];

  const toPage = <T>(value: T): T | Promise<T> => (pageGone ? new Promise<T>(() => undefined) : value);

  function stepOf(url: string, method: string | undefined): Step | undefined {
    if (url.endsWith("/api/push/key")) return "key";
    if (url.endsWith("/auth/logout")) return "logout";
    return method === "PUT" ? "save" : undefined;
  }

  async function network(url: string, init: RequestInit = {}): Promise<Response> {
    const step = stepOf(url, init.method);
    if (step === "logout") logouts += 1;
    if (step === "save") saves += 1;
    const fails = step && failing[step];
    if (step === "key" && fails === undefined) {
      const answer = await toServer(url, init);
      await holds.key?.pass();
      return toPage(answer);
    }
    if (step) await holds[step]?.pass();
    if (fails === "offline") throw new TypeError("Failed to fetch");
    if (fails !== undefined) return Response.json({ error: "internal" }, { status: fails });
    const answer = await toServer(url, init);
    if (step === "save") await holds.saved?.pass();
    return toPage(answer);
  }

  beforeEach(async () => {
    holds = {};
    failing = { logout: 503 };
    logouts = 0;
    saves = 0;
    questions = 0;
    question = undefined;
    permission = "granted";
    scope = "https://almanac.example/";
    pageGone = false;
    nextEndpoints = [];
    subscribed = true;
    let endpoint = ENDPOINT;
    const subscription = () => ({
      endpoint,
      options: { applicationServerKey: null },
      toJSON: () => ({ endpoint, keys }),
      unsubscribe: async () => !(subscribed = false),
    });
    const registration = {
      get scope() {
        return scope;
      },
      active: {},
      pushManager: {
        getSubscription: async () => (subscribed ? subscription() : null),
        subscribe: async () => {
          await holds.subscribe?.pass();
          if (failing.subscribe !== undefined) throw new DOMException("push service error", "AbortError");
          endpoint = nextEndpoints.shift() ?? NEW_ENDPOINT;
          subscribed = true;
          return toPage(subscription());
        },
      },
    };
    vi.stubGlobal("navigator", navigatorWith({ getRegistration: async () => registration }, hasLocks));
    vi.stubGlobal("Notification", {
      get permission() {
        return permission;
      },
      requestPermission: async () => {
        questions += 1;
        await question?.pass();
        return (permission = "granted");
      },
    });
    vi.stubGlobal("fetch", network);
    replace.mockImplementation(() => (pageGone = true));
    await save(ENDPOINT);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  async function failedSignOut(): Promise<SignOutError> {
    const error: unknown = await signOut().catch((reason: unknown) => reason);
    if (!(error instanceof SignOutError)) throw new Error("The sign-out was expected to fail.");
    return error;
  }

  const left = async () => ({ subscribed, rows: storedEndpoints(), session: await sessionStatus() });
  const NOTHING = { subscribed: false, rows: [], session: 401 };
  const ON_AGAIN = { subscribed: true, rows: [NEW_ENDPOINT], session: 200 };

  it("turns the reminders on again, in the browser and on the server", async () => {
    const error = await failedSignOut();
    expect(error.message).toBe("That didn't work. Try again.");
    expect(await error.pushBack).toBe(true);
    expect(await left()).toEqual(ON_AGAIN);
    expect(questions).toBe(0);
    expect(replace).not.toHaveBeenCalled();
  });

  it("says that they stay off when nothing gets through", async () => {
    failing = { logout: "offline", key: "offline", save: "offline" };
    const error = await failedSignOut();
    expect(error.message).toBe("Almanac can't be reached. Check your connection and try again.");
    expect(await error.pushBack).toBe(false);
    expect(subscribed).toBe(false);
  });

  it("subscribes nothing when the session ended all the same and only the answer was lost", async () => {
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      const answer = await network(url, init);
      if (stepOf(url, init?.method) === "logout") throw new TypeError("Failed to fetch");
      return answer;
    });
    failing = {};
    expect(await (await failedSignOut()).pushBack).toBe(false);
    expect(await left()).toEqual(NOTHING);
  });

  it.each<Step>(["subscribe", "save"])("says that they stay off when the step '%s' fails", async (step) => {
    failing[step] = 500;
    expect(await (await failedSignOut()).pushBack).toBe(false);
    expect(await left()).toEqual({ subscribed: false, rows: [], session: 200 });
  });

  it.each([
    { what: "that was never asked", permission: "default" as const, subscribed: false },
    { what: "with the reminders turned off", permission: "granted" as const, subscribed: false },
    { what: "that forbids them", permission: "denied" as const, subscribed: true },
  ])("leaves a browser $what alone", async (browserHas) => {
    ({ permission, subscribed } = browserHas);
    const error = await failedSignOut();
    await asFarAsItGets();
    expect(error.pushBack).toBeUndefined();
    expect(subscribed).toBe(false);
    expect(questions).toBe(0);
  });

  it("leaves another app's subscription in a wider scope alone", async () => {
    scope = "https://almanac.example/wider/";
    const error = await failedSignOut();
    await asFarAsItGets();
    expect(error.pushBack).toBeUndefined();
    expect(await left()).toEqual({ subscribed: true, rows: [ENDPOINT], session: 200 });
  });

  it("asks nothing when the permission went away meanwhile", async () => {
    const logout = (holds.logout = hold());
    const failed = failedSignOut();
    await logout.reached;
    permission = "default";
    logout.open();
    expect(await (await failed).pushBack).toBe(false);
    expect(questions).toBe(0);
  });

  it("says that they stay off when the browser has no worker for this app any more", async () => {
    const logout = (holds.logout = hold());
    const failed = failedSignOut();
    await logout.reached;
    scope = "https://almanac.example/wider/";
    logout.open();
    expect(await (await failed).pushBack).toBe(false);
    expect(subscribed).toBe(false);
  });

  const STEPS: Step[] = ["key", "subscribe", "save"];

  describe("and a second one while the reminders are being turned on", () => {
    async function stopAt(step: Step) {
      const held = (holds[step] = hold());
      const first = await failedSignOut();
      await held.reached;
      failing = {};
      return { first, held };
    }

    it.each(STEPS)("leaves nothing when '%s' ends before the second one gets to the server", async (step) => {
      const { first, held } = await stopAt(step);
      const logout = (holds.logout = hold());
      const second = signOut();
      await asFarAsItGets();
      held.open();
      await first.pushBack;
      logout.open();
      await second;
      await asFarAsItGets();
      expect(await left()).toEqual(NOTHING);
      expect(replace).toHaveBeenCalledWith("/login");
    });

    it.each(STEPS)("leaves nothing when '%s' takes longer than the second one needs", async (step) => {
      const { held } = await stopAt(step);
      const second = signOut();
      await asFarAsItGets();
      held.open();
      await second;
      await asFarAsItGets();
      expect(await left()).toEqual(NOTHING);
      expect(replace).toHaveBeenCalledWith("/login");
    });

    it.each(STEPS)("turns them on again when the second one fails too, from '%s'", async (step) => {
      const { held } = await stopAt(step);
      failing = { logout: 503 };
      const second = failedSignOut();
      await asFarAsItGets();
      held.open();
      expect(await (await second).pushBack).toBe(true);
      expect(await left()).toEqual(ON_AGAIN);
    });

    it.each([
      { step: "key" as const, next: "subscribe" as const },
      { step: "subscribe" as const, next: "save" as const },
    ])("stops the first one after '$step' and doesn't wait for '$next'", async ({ step, next }) => {
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
      const { held } = await stopAt(step);
      holds[next] = hold();
      const second = signOut();
      await asFarAsItGets();
      held.open();
      await second;
      expect(await left()).toEqual(NOTHING);
    });

    it("gives up after five seconds on a push service that never answers", async () => {
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
      const { first } = await stopAt("subscribe");
      const second = signOut();
      await asFarAsItGets();
      await vi.advanceTimersByTimeAsync(4999);
      await asFarAsItGets();
      expect(await sessionStatus()).toBe(200);
      await vi.advanceTimersByTimeAsync(1);
      expect(await first.pushBack).toBe(false);
      await second;
      expect(await left()).toEqual(NOTHING);
    });

    it("takes back an answer that comes after it gave up", async () => {
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
      const { held } = await stopAt("subscribe");
      const logout = (holds.logout = hold());
      const second = signOut();
      await vi.advanceTimersByTimeAsync(5000);
      await logout.reached;
      held.open();
      await asFarAsItGets();
      logout.open();
      await second;
      expect(await left()).toEqual(NOTHING);
    });
  });

  describe("and an answer that comes after the page said that they are off", () => {
    beforeEach(async () => {
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
      await save(OTHER_ENDPOINT);
    });

    const ON_IN_BOTH = { subscribed: true, rows: [OTHER_ENDPOINT, NEW_ENDPOINT], session: 200 };

    async function stopAt(step: Step) {
      const held = (holds[step] = hold());
      const { pushBack } = await failedSignOut();
      await held.reached;
      return { held, pushBack };
    }

    it.each([
      { step: "key" as const, saved: 0 },
      { step: "subscribe" as const, saved: 0 },
      { step: "save" as const, saved: 1 },
    ])("leaves them off when '$step' ends too late", async ({ step, saved }) => {
      const { held, pushBack } = await stopAt(step);
      await vi.advanceTimersByTimeAsync(5000);
      expect(await pushBack).toBe(false);
      failing = {};
      held.open();
      await asFarAsItGets();
      expect(await left()).toEqual({ subscribed: false, rows: [OTHER_ENDPOINT], session: 200 });
      expect(saves).toBe(saved);
    });

    it("leaves on what was turned on in Settings meanwhile", async () => {
      const { held, pushBack } = await stopAt("subscribe");
      await vi.advanceTimersByTimeAsync(5000);
      expect(await pushBack).toBe(false);
      failing = {};
      const fromSettings = turnPushOn();
      await asFarAsItGets();
      held.open();
      expect(await fromSettings).toBe("on");
      await asFarAsItGets();
      expect(await left()).toEqual(ON_IN_BOTH);
    });

    it("leaves on what a second sign-out that failed is turning on", async () => {
      const { held, pushBack } = await stopAt("subscribe");
      const second = failedSignOut();
      await vi.advanceTimersByTimeAsync(5000);
      expect(await pushBack).toBe(false);
      const { pushBack: secondPushBack } = await second;
      await asFarAsItGets();
      held.open();
      expect(await secondPushBack).toBe(true);
      await asFarAsItGets();
      expect(await left()).toEqual(ON_IN_BOTH);
    });
  });

  async function startWithRemindersOff() {
    subscribed = false;
    await deleteRow(ENDPOINT);
    await save(OTHER_ENDPOINT);
  }

  async function anotherTab() {
    vi.resetModules();
    return import("./actions");
  }

  const TABS = [{ from: "the same tab" }, ...(hasLocks ? [{ from: "another tab" }] : [])];

  describe.each(TABS)("and one in $from while Settings turns the reminders on", ({ from }) => {
    let signOutThere: typeof signOut;

    beforeEach(async () => {
      failing = {};
      await startWithRemindersOff();
      replace.mockImplementation(() => undefined);
      signOutThere = from === "another tab" ? (await anotherTab()).signOut : signOut;
    });

    const turnedOn = () =>
      turnPushOn().then(
        (state) => state,
        () => "failed",
      );
    const OFF_AND_OUT = { subscribed: false, rows: [OTHER_ENDPOINT], session: 401 };

    it.each(STEPS)("leaves nothing when '%s' and the logout are both slow", async (step) => {
      const held = (holds[step] = hold());
      const logout = (holds.logout = hold());
      const fromSettings = turnedOn();
      await held.reached;
      const signedOut = signOutThere();
      await asFarAsItGets();
      held.open();
      expect(await fromSettings).toBe("on");
      logout.open();
      await signedOut;
      await asFarAsItGets();
      expect(await left()).toEqual(OFF_AND_OUT);
      expect(replace).toHaveBeenCalledWith("/login");
    });

    it.each([
      { step: "key" as const, saved: 0 },
      { step: "subscribe" as const, saved: 0 },
      { step: "saved" as const, saved: 1 },
    ])("waits five seconds and no longer when '$step' gets no answer", async ({ step, saved }) => {
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
      const held = (holds[step] = hold());
      const fromSettings = turnedOn();
      await held.reached;
      const signedOut = signOutThere();
      await asFarAsItGets();
      await vi.advanceTimersByTimeAsync(4999);
      await asFarAsItGets();
      expect(await sessionStatus()).toBe(200);
      await vi.advanceTimersByTimeAsync(1);
      await signedOut;
      expect(await sessionStatus()).toBe(401);
      held.open();
      expect(await fromSettings).toBe("failed");
      expect(saves).toBe(saved);
      expect(await left()).toEqual(OFF_AND_OUT);
    });

    it("doesn't wait for an open question", async () => {
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
      permission = "default";
      question = hold();
      const fromSettings = turnedOn();
      await question.reached;
      await signOutThere();
      expect(await sessionStatus()).toBe(401);
      question.open();
      expect(await fromSettings).toBe("failed");
      expect(await left()).toEqual(OFF_AND_OUT);
    });
  });

  describe.runIf(hasLocks)("and what else waits for a turn", () => {
    beforeEach(async () => {
      replace.mockImplementation(() => undefined);
    });

    it.each([
      {
        ends: "worked",
        fails: {},
        state: "failed",
        after: { subscribed: false, rows: [OTHER_ENDPOINT], session: 401 },
      },
      {
        ends: "failed",
        fails: { logout: 503 },
        state: "on",
        after: { subscribed: true, rows: [OTHER_ENDPOINT, NEW_ENDPOINT], session: 200 },
      },
    ])("turning on waits for a sign-out in another tab that $ends", async ({ fails, state, after }) => {
      await startWithRemindersOff();
      failing = fails;
      const logout = (holds.logout = hold());
      const signedOut = (await anotherTab()).signOut().catch(() => undefined);
      await logout.reached;
      const fromSettings = turnPushOn().catch(() => "failed");
      await asFarAsItGets();
      expect(subscribed).toBe(false);
      logout.open();
      await signedOut;
      expect(await fromSettings).toBe(state);
      expect(await left()).toEqual(after);
    });

    it("turning on waits its turn when the sign-out before it had to take the turn away", async () => {
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
      await startWithRemindersOff();
      const held = (holds.subscribe = hold());
      void (await anotherTab()).turnPushOn();
      await held.reached;
      delete holds.subscribe;
      const failed = failedSignOut();
      await asFarAsItGets();
      const fromSettings = turnPushOn();
      await vi.advanceTimersByTimeAsync(5000);
      expect((await failed).pushBack).toBeUndefined();
      expect(await fromSettings).toBe("on");
      expect(await left()).toEqual({ subscribed: true, rows: [OTHER_ENDPOINT, NEW_ENDPOINT], session: 200 });
    });

    it("two turnings on don't wait for each other", async () => {
      await startWithRemindersOff();
      const held = (holds.subscribe = hold());
      const first = turnPushOn();
      await held.reached;
      delete holds.subscribe;
      expect(await (await anotherTab()).turnPushOn()).toBe("on");
      held.open();
      expect(await first).toBe("on");
    });

    it("a sign-out doesn't wait again for an attempt that ran out its five seconds", async () => {
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
      const held = (holds.subscribe = hold());
      const { pushBack } = await failedSignOut();
      await held.reached;
      await vi.advanceTimersByTimeAsync(5000);
      expect(await pushBack).toBe(false);
      failing = {};
      await (await anotherTab()).signOut();
      expect(await sessionStatus()).toBe(401);
    });

    it("two sign-outs both end when the first one's logout takes longer than five seconds", async () => {
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
      failing = {};
      const logout = (holds.logout = hold());
      const first = signOut();
      await logout.reached;
      const second = (await anotherTab()).signOut();
      await asFarAsItGets();
      expect(logouts).toBe(1);
      await vi.advanceTimersByTimeAsync(5000);
      await asFarAsItGets();
      expect(logouts).toBe(2);
      logout.open();
      await Promise.all([first, second]);
      expect(await left()).toEqual(NOTHING);
    });

    it("nothing is held up when the browser refuses its locks", async () => {
      const refused = { request: async () => Promise.reject(new DOMException("denied", "SecurityError")) };
      vi.stubGlobal("navigator", { serviceWorker: navigator.serviceWorker, locks: refused });
      failing = {};
      await startWithRemindersOff();
      expect(await turnPushOn()).toBe("on");
      await signOut();
      expect(await left()).toEqual({ subscribed: false, rows: [OTHER_ENDPOINT], session: 401 });
    });
  });

  async function heldFirst(step: Step, turnOn: () => Promise<unknown>) {
    const held = (holds[step] = hold());
    const answer = turnOn();
    await held.reached;
    delete holds[step];
    delete failing.save;
    return { held, answer };
  }

  describe.runIf(hasLocks)("and turns on again what another tab was turning on, whose answer comes later", () => {
    beforeEach(async () => {
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
      nextEndpoints = [NEW_ENDPOINT, NEWER_ENDPOINT];
      await startWithRemindersOff();
    });

    it.each([
      { what: "the answer to the save", step: "saved" as const, fails: {}, old: [] },
      { what: "the save itself", step: "save" as const, fails: {}, old: [NEW_ENDPOINT] },
      { what: "a save that fails", step: "save" as const, fails: { save: 500 }, old: [] },
    ])("keeps its own subscription and row after $what", async ({ step, fails, old }) => {
      failing = { ...failing, ...fails };
      const there = await anotherTab();
      const { held, answer } = await heldFirst(step, () => there.turnPushOn().catch(() => "failed"));
      const failed = failedSignOut();
      await asFarAsItGets();
      await vi.advanceTimersByTimeAsync(5000);
      expect(await (await failed).pushBack).toBe(true);
      held.open();
      await asFarAsItGets();
      expect(await left()).toEqual({ subscribed: true, rows: [OTHER_ENDPOINT, ...old, NEWER_ENDPOINT], session: 200 });
      expect(await answer).toBe("on");
    });
  });

  describe("and an answer that comes after the switch was used", () => {
    beforeEach(async () => {
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
      await save(OTHER_ENDPOINT);
    });

    const OFF = { subscribed: false, rows: [OTHER_ENDPOINT], session: 200 };
    const ON = { subscribed: true, rows: [OTHER_ENDPOINT, NEW_ENDPOINT], session: 200 };

    async function givenUpAt(step: Step) {
      const { held, answer } = await heldFirst(step, async () => (await failedSignOut()).pushBack);
      await vi.advanceTimersByTimeAsync(5000);
      expect(await answer).toBe(false);
      return held;
    }

    it.each<Step>(["key", "subscribe"])("leaves them off when '%s' ends after on and off", async (step) => {
      const held = await givenUpAt(step);
      expect(await turnPushOn()).toBe("on");
      await turnPushOff();
      held.open();
      await asFarAsItGets();
      expect(await left()).toEqual(OFF);
    });

    it.each<Step>(["key", "subscribe"])("leaves them on when '%s' ends after on, off and on", async (step) => {
      const held = await givenUpAt(step);
      expect(await turnPushOn()).toBe("on");
      await turnPushOff();
      expect(await turnPushOn()).toBe("on");
      held.open();
      await asFarAsItGets();
      expect(await left()).toEqual(ON);
    });

    it("leaves them on when the old save fails after on", async () => {
      failing.save = 500;
      const held = await givenUpAt("save");
      expect(await turnPushOn()).toBe("on");
      held.open();
      await asFarAsItGets();
      expect(await left()).toEqual(ON);
    });

    it("says that turning on failed when the old save fails and nothing took its place", async () => {
      await startWithRemindersOff();
      failing.save = 500;
      const { held, answer } = await heldFirst("save", () => turnPushOn().catch(() => "failed"));
      failing.subscribe = 500;
      const failed = failedSignOut();
      await asFarAsItGets();
      await vi.advanceTimersByTimeAsync(5000);
      expect(await (await failed).pushBack).toBe(false);
      held.open();
      expect(await answer).toBe("failed");
      expect(await left()).toEqual(OFF);
    });

    it.each<Step>(["key", "subscribe"])("leaves them off when '%s' was under way at the off", async (step) => {
      await startWithRemindersOff();
      const { held, answer } = await heldFirst(step, () => turnPushOn().catch(() => "failed"));
      await turnPushOff();
      held.open();
      expect(await answer).toBe("failed");
      expect(await left()).toEqual(OFF);
    });
  });

  it("is one sign-out when it is pressed twice", async () => {
    const logout = (holds.logout = hold());
    const first = failedSignOut();
    await logout.reached;
    const second = signOut().catch((error: unknown) => error);
    await asFarAsItGets();
    logout.open();
    expect(await (await first).pushBack).toBe(true);
    expect(await second).toBe(await first);
    expect(logouts).toBe(1);
    expect(await left()).toEqual(ON_AGAIN);
  });

  it("still signs out when the browser never says whether it has a subscription", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    failing = {};
    const never = () => new Promise(() => undefined);
    vi.stubGlobal("navigator", navigatorWith({ getRegistration: never }, hasLocks));
    const done = signOut();
    await vi.advanceTimersByTimeAsync(7000);
    await done;
    expect(await sessionStatus()).toBe(401);
  });
});
