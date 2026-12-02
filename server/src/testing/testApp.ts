import { randomBytes } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { FastifyInstance, InjectOptions, LightMyRequestResponse } from "fastify";
import { buildApp, type BuildAppOptions } from "../app.js";
import { openAccounts, seedUser } from "../plugins/auth/accounts.js";
import { SESSION_COOKIE } from "../plugins/auth/index.js";
import { AUTH_ROUTE_PREFIX, loadConfig, type Config } from "../config.js";
import { databasePath, openDb } from "../db/open.js";

export interface TestUser {
  username: string;
  password: string;
}

export interface SignedInUser extends TestUser {
  cookie: string;
  inject(options: InjectOptions): Promise<LightMyRequestResponse>;
}

export interface TestApp {
  app: FastifyInstance;
  config: Config;
  dataDir: string;
  owner: TestUser;
  createUser(username?: string): Promise<TestUser>;
  signIn(username?: string): Promise<string>;
  signInAs(username: string): Promise<SignedInUser>;
  close(): Promise<void>;
}

export interface SignedInTestApp extends TestApp {
  cookie: string;
  inject(options: InjectOptions): Promise<LightMyRequestResponse>;
}

export function sessionCookieFrom(res: LightMyRequestResponse): string | undefined {
  const header = res.headers["set-cookie"];
  const lines = header === undefined ? [] : Array.isArray(header) ? header : [header];
  return lines.map((line) => line.split(";")[0] ?? "").find((pair) => pair.startsWith(`${SESSION_COOKIE}=`));
}

function madeUpPassword(): string {
  return randomBytes(12).toString("base64url");
}

async function noNetwork(): Promise<string> {
  throw new Error("Tests never fetch a calendar from the network: pass fetchCalendar to startTestApp.");
}

export async function startTestApp(overrides: NodeJS.ProcessEnv = {}, options: BuildAppOptions = {}): Promise<TestApp> {
  const dataDir = await mkdtemp(join(tmpdir(), "almanac-test-"));
  try {
    const config = loadConfig({ DATA_DIR: dataDir, LINK_SYNC: "off", ...overrides });
    const app = await buildApp(config, { fetchCalendar: noNetwork, ...options });
    const owner: TestUser = { username: "owner", password: madeUpPassword() };
    const users = new Map<string, TestUser>([[owner.username, owner]]);
    const created = new Set<string>();

    async function createUser(username = owner.username): Promise<TestUser> {
      let user = users.get(username);
      if (user === undefined) {
        user = { username, password: madeUpPassword() };
        users.set(username, user);
      }
      if (!created.has(username)) {
        const db = openDb(databasePath(config.dataDir));
        try {
          await seedUser(openAccounts(db), user);
        } finally {
          db.close();
        }
        created.add(username);
      }
      return user;
    }

    async function signIn(username = owner.username): Promise<string> {
      const user = await createUser(username);
      const res = await app.inject({ method: "POST", url: `${AUTH_ROUTE_PREFIX}/login`, payload: user });
      const cookie = sessionCookieFrom(res);
      if (res.statusCode !== 200 || cookie === undefined) {
        throw new Error(`Signing in as ${username} answered ${res.statusCode} ${res.body}`);
      }
      return cookie;
    }

    return {
      app,
      config,
      dataDir,
      owner,
      createUser,
      signIn,
      async signInAs(username) {
        const cookie = await signIn(username);
        const user = await createUser(username);
        return {
          ...user,
          cookie,
          inject: (request) => app.inject({ ...request, headers: { cookie, ...request.headers } }),
        };
      },
      async close() {
        await app.close();
        await rm(dataDir, { recursive: true, force: true });
      },
    };
  } catch (error) {
    await rm(dataDir, { recursive: true, force: true });
    throw error;
  }
}

export async function startSignedInApp(
  overrides: NodeJS.ProcessEnv = {},
  options: BuildAppOptions = {},
): Promise<SignedInTestApp> {
  const t = await startTestApp(overrides, options);
  try {
    const cookie = await t.signIn();
    return {
      ...t,
      cookie,
      inject: (request) => t.app.inject({ ...request, headers: { cookie, ...request.headers } }),
    };
  } catch (error) {
    await t.close();
    throw error;
  }
}
