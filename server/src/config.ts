import { createECDH } from "node:crypto";
import { isAbsolute, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { parseTrustedProxies, wardClientOptionsFromEnv, type WardClientOptions } from "../vendor/ward/ward-auth.js";

const REPO_ROOT = fileURLToPath(new URL("../../", import.meta.url));

const DEFAULT_DATA_DIR = "./data";

export const AUTH_ROUTE_PREFIX = "/auth";

export const WARD_CALLBACK_PATH = `${AUTH_ROUTE_PREFIX}/ward/callback`;

export interface VapidKeys {
  publicKey: string;
  privateKey: string;
  subject: string;
}

export const VAPID_KEYS = ["VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY", "VAPID_SUBJECT"] as const;

export interface Config {
  host: string;
  port: number;
  dataDir: string;
  publicOrigin: string;
  apiPrefix: string;
  webBase: string;
  ward: WardClientOptions | undefined;
  trustedProxies: string[];
  push: VapidKeys | undefined;
  reminderTimer: boolean;
  linkSync: boolean;
}

export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConfigError";
  }
}

const optional = <T extends z.ZodType>(schema: T) =>
  z.preprocess((value) => (value === "" ? undefined : value), schema.optional());

const envSchema = z.object({
  HOST: optional(z.string()).transform((value) => value ?? "127.0.0.1"),
  PORT: optional(
    z.coerce.number<string>().int().min(1).max(65535, { message: "PORT must be a port number (1-65535)." }),
  ).transform((value) => value ?? 8809),
  DATA_DIR: optional(z.string()).transform((value) => value ?? DEFAULT_DATA_DIR),
  PUBLIC_ORIGIN: optional(
    z.string().refine((value) => URL.canParse(value) && new URL(value).origin === value, {
      message: "PUBLIC_ORIGIN must be a bare origin such as https://example.com: no path and no trailing slash.",
    }),
  ).transform((value) => value ?? "http://localhost:5177"),
  ALMANAC_API_PREFIX: optional(
    z.string().regex(/^\/[^\s?#]*[^/\s?#]$/, {
      message: "ALMANAC_API_PREFIX must be a path such as /almanac-api: a leading slash and no trailing slash.",
    }),
  ).transform((value) => value ?? "/almanac-api"),
  ALMANAC_BASE: optional(
    z.string().regex(/^\/([^\s?#]*\/)?$/, {
      message: "ALMANAC_BASE must be a path such as /almanac/: a leading and a trailing slash.",
    }),
  ).transform((value) => value ?? "/almanac/"),
  REMINDER_TIMER: optional(z.enum(["on", "off"], { message: "REMINDER_TIMER must be on or off." })).transform(
    (value) => value !== "off",
  ),
  LINK_SYNC: optional(z.enum(["on", "off"], { message: "LINK_SYNC must be on or off." })).transform(
    (value) => value !== "off",
  ),
});

function describe(issue: z.core.$ZodIssue): string {
  const key = String(issue.path[0] ?? "");
  return issue.message.startsWith(key) ? issue.message : `${key}: ${issue.message}`;
}

function wardSettings(
  env: NodeJS.ProcessEnv,
  apiPrefix: string | undefined,
  problems: string[],
): WardClientOptions | undefined {
  let ward: WardClientOptions | undefined;
  try {
    ward = wardClientOptionsFromEnv(env);
  } catch (error) {
    problems.push(
      `${error instanceof Error ? error.message : String(error)}. Set all of them, or leave WARD_OIDC_ISSUER empty for local accounts only.`,
    );
    return undefined;
  }
  if (ward === undefined || apiPrefix === undefined) return ward;
  const expected = `${apiPrefix}${WARD_CALLBACK_PATH}`;
  if (!URL.canParse(ward.redirectUri) || new URL(ward.redirectUri).pathname !== expected) {
    problems.push(
      `WARD_OIDC_REDIRECT_URI must be the callback as the browser reaches it: the app's origin, then ${expected}.`,
    );
  }
  return ward;
}

const base64urlOf = (value: string, bytes: number) =>
  /^[A-Za-z0-9_-]+$/.test(value) && Buffer.from(value, "base64url").length === bytes;

function isVapidSubject(value: string): boolean {
  if (!URL.canParse(value)) return false;
  const url = new URL(value);
  if (url.protocol === "mailto:") return /^[^@\s]+@[^@\s]+$/.test(url.pathname);
  return url.protocol === "https:" && url.hostname !== "";
}

function isVapidPair(publicKey: string, privateKey: string): boolean {
  const ecdh = createECDH("prime256v1");
  try {
    ecdh.setPrivateKey(Buffer.from(privateKey, "base64url"));
  } catch {
    return false;
  }
  return ecdh.getPublicKey().equals(Buffer.from(publicKey, "base64url"));
}

function pushSettings(env: NodeJS.ProcessEnv, problems: string[]): VapidKeys | undefined {
  const value = (key: (typeof VAPID_KEYS)[number]) => {
    const raw = env[key]?.trim() ?? "";
    return raw === "" ? undefined : raw;
  };
  const publicKey = value("VAPID_PUBLIC_KEY");
  const privateKey = value("VAPID_PRIVATE_KEY");
  const subject = value("VAPID_SUBJECT");
  if (publicKey === undefined && privateKey === undefined && subject === undefined) return undefined;
  if (publicKey === undefined || privateKey === undefined || subject === undefined) {
    const missing = VAPID_KEYS.filter((key) => value(key) === undefined);
    problems.push(
      `${missing.join(", ")} ${missing.length === 1 ? "is" : "are"} not set. Set all three VAPID settings for push notifications, or leave all three empty for none.`,
    );
    return undefined;
  }
  const before = problems.length;
  const fromRun = "the same `npm run vapid-keys -w @almanac/server` run";
  if (!base64urlOf(publicKey, 65))
    problems.push(`VAPID_PUBLIC_KEY must be the public key from ${fromRun} (87 base64url characters).`);
  if (!base64urlOf(privateKey, 32))
    problems.push(`VAPID_PRIVATE_KEY must be the private key from ${fromRun} (43 base64url characters).`);
  if (!isVapidSubject(subject)) {
    problems.push(
      "VAPID_SUBJECT must be a mailto: URL with an address, such as mailto:johndoe@example.com, or an https: URL.",
    );
  }
  if (problems.length === before && !isVapidPair(publicKey, privateKey)) {
    problems.push(`VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY are not one pair. Copy both from ${fromRun}.`);
  }
  return problems.length === before ? { publicKey, privateKey, subject } : undefined;
}

function trustedProxies(value: string, problems: string[]): string[] {
  const entries = value
    .split(",")
    .map((entry) => entry.trim())
    .filter((entry) => entry !== "");
  try {
    parseTrustedProxies(entries);
  } catch (error) {
    problems.push(`AUTH_TRUSTED_PROXIES: ${error instanceof Error ? error.message : String(error)}.`);
  }
  return entries;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = envSchema.safeParse(env);
  const problems = parsed.success ? [] : parsed.error.issues.map(describe);
  const apiPrefix = envSchema.shape.ALMANAC_API_PREFIX.safeParse(env.ALMANAC_API_PREFIX);
  const ward = wardSettings(env, apiPrefix.success ? apiPrefix.data : undefined, problems);
  const proxies = trustedProxies(env.AUTH_TRUSTED_PROXIES ?? "", problems);
  const push = pushSettings(env, problems);
  if (!parsed.success || problems.length > 0) {
    throw new ConfigError(problems.join("\n"));
  }
  const values = parsed.data;
  return {
    host: values.HOST,
    port: values.PORT,
    dataDir: values.DATA_DIR,
    publicOrigin: values.PUBLIC_ORIGIN,
    apiPrefix: values.ALMANAC_API_PREFIX,
    webBase: values.ALMANAC_BASE,
    ward,
    trustedProxies: proxies,
    push,
    reminderTimer: values.REMINDER_TIMER,
    linkSync: values.LINK_SYNC,
  };
}

export function loadEnvFile(): string | undefined {
  const path = `${REPO_ROOT}.env`;
  try {
    process.loadEnvFile(path);
    return path;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
    return undefined;
  }
}

export function resolveDataDir(configured: string): string {
  return isAbsolute(configured) ? configured : resolve(REPO_ROOT, configured);
}

export interface SeedConfig {
  username: string;
  password: string;
  dataDir: string;
}

export function loadSeedConfig(env: NodeJS.ProcessEnv = process.env): SeedConfig {
  return {
    username: env.SEED_USERNAME?.trim() ?? "",
    password: env.SEED_PASSWORD ?? "",
    dataDir: resolveDataDir(env.DATA_DIR || DEFAULT_DATA_DIR),
  };
}
