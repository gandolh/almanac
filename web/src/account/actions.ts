import { useSession, useWardResult, type AuthError, type SessionState } from "../../vendor/ward/ward-auth-react.js";
import { disablePush, enablePush, forgetPush, type PushApp, type PushEnableResult } from "../../vendor/push/push.js";
import { accountMessage } from "../auth/messages";
import { authClient } from "../auth/session";
import { appBase } from "../base";
import { deletePushSubscription, getPushKey, savePushSubscription } from "../push/push-api";
import { LOGIN, pathFor } from "../router";

export class AccountActionError extends Error {
  readonly code: AuthError["code"];
  constructor(error: AuthError) {
    super(accountMessage(error));
    this.name = "AccountActionError";
    this.code = error.code;
  }
}

export interface WardLink {
  available: boolean;
  linked: boolean;
}

export function wardLinkOf(state: SessionState): WardLink {
  return state.status === "signed_in"
    ? { available: state.ward.enabled, linked: state.ward.linked }
    : { available: false, linked: false };
}

export function useWardLink(): WardLink {
  return wardLinkOf(useSession());
}

export async function linkWard(currentPassword: string): Promise<void> {
  const result = await authClient().startWardLink(currentPassword);
  if (!result.ok) throw new AccountActionError(result.error);
}

export async function unlinkWard(currentPassword: string): Promise<void> {
  const client = authClient();
  const result = await client.unlinkWard(currentPassword);
  if (!result.ok) throw new AccountActionError(result.error);
  if (client.getState().status === "signed_out") window.location.replace(pathFor(LOGIN));
}

export const push: PushApp = {
  scope: appBase(),
  key: getPushKey,
  save: savePushSubscription,
  delete: deletePushSubscription,
};

const PUSH_WAIT_MS = 5000;
const PUSH_LOCK = "almanac-push";

export class SignOutError extends Error {
  readonly pushBack: Promise<boolean> | undefined;
  constructor(message: string, pushBack: Promise<boolean> | undefined) {
    super(message);
    this.name = "SignOutError";
    this.pushBack = pushBack;
  }
}

let signingOut: Promise<void> | undefined;
let turningOn: Promise<boolean> | undefined;

interface Turn {
  ended: Promise<void>;
  end: () => void;
}

interface Attempt extends Turn {
  stopsForSignOut: boolean;
  isGivenUp: boolean;
  endpoint?: string;
}

let newest: Attempt | undefined;
const underWay = new Set<Attempt>();

function startTurn(): Turn {
  let end!: () => void;
  const ended = new Promise<void>((resolve) => (end = resolve));
  return { ended, end };
}

function startAttempt(stopsForSignOut: boolean): Attempt {
  newest = { ...startTurn(), stopsForSignOut, isGivenUp: false };
  return newest;
}

function endAttempt(attempt: Attempt): void {
  underWay.delete(attempt);
  attempt.end();
}

function giveUp(attempt: Attempt): void {
  attempt.isGivenUp = true;
  endAttempt(attempt);
}

async function holdPushLock(options: LockOptions, turn: Turn, onLost?: () => void): Promise<void> {
  if (!("locks" in navigator)) return;
  await new Promise<void>((resolve) => {
    let isHeld = false;
    const hold = () => {
      isHeld = true;
      resolve();
      return turn.ended;
    };
    navigator.locks.request(PUSH_LOCK, options, hold).catch(() => {
      if (isHeld) onLost?.();
      resolve();
    });
  });
}

function falseWhenLate(answer: Promise<boolean>, onLate?: () => void): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<boolean>((resolve) => {
    timer = setTimeout(() => {
      onLate?.();
      resolve(false);
    }, PUSH_WAIT_MS);
  });
  return Promise.race([answer, late]).finally(() => clearTimeout(timer));
}

async function currentEndpoint(): Promise<string | undefined> {
  const registration = await navigator.serviceWorker.getRegistration(push.scope);
  if (registration?.scope !== new URL(push.scope, location.href).href) return undefined;
  return (await registration.pushManager.getSubscription())?.endpoint;
}

async function hasPush(): Promise<boolean> {
  try {
    return Notification.permission === "granted" && (await currentEndpoint()) !== undefined;
  } catch {
    return false;
  }
}

const isReplaced = (attempt: Attempt) => newest !== undefined && newest !== attempt;
const isToUndo = (attempt: Attempt) => attempt.isGivenUp && !isReplaced(attempt);

async function isPushOfAnother(attempt: Attempt): Promise<boolean> {
  const endpoint = await currentEndpoint().catch(() => undefined);
  if (endpoint === undefined) return false;
  return endpoint !== attempt.endpoint || (attempt.isGivenUp && isReplaced(attempt));
}

function pushInTurn(attempt: Attempt): PushApp {
  const stopWhenOver = () => {
    if (attempt.stopsForSignOut && signingOut !== undefined) throw new Error("A sign-out is under way.");
    if (isToUndo(attempt)) throw new Error("This turning on was given up.");
  };
  return {
    ...push,
    key: async () => {
      underWay.add(attempt);
      await holdPushLock({ mode: "shared" }, attempt, () => giveUp(attempt));
      stopWhenOver();
      const key = await push.key();
      stopWhenOver();
      return key;
    },
    save: async (subscription) => {
      stopWhenOver();
      attempt.endpoint = subscription.endpoint;
      try {
        await push.save(subscription);
      } catch (error) {
        // enablePush() then calls unsubscribe(), which in Chromium ends the subscription the browser has now, not its own.
        if (!(await isPushOfAnother(attempt))) throw error;
      }
    },
  };
}

async function turnOnInTurn(attempt: Attempt): Promise<PushEnableResult> {
  try {
    const result = await enablePush(pushInTurn(attempt));
    if (result !== "on" || !isToUndo(attempt) || (await isPushOfAnother(attempt))) return result;
    await forgetPush(push);
    throw new Error("This turning on was given up.");
  } finally {
    endAttempt(attempt);
  }
}

export function turnPushOn(): Promise<PushEnableResult> {
  return turnOnInTurn(startAttempt(false));
}

export function turnPushOff(): Promise<void> {
  underWay.forEach(giveUp);
  newest = undefined;
  return disablePush(push);
}

async function restorePush(attempt: Attempt): Promise<boolean> {
  try {
    return Notification.permission === "granted" && (await turnOnInTurn(attempt)) === "on";
  } catch {
    return false;
  }
}

function turnPushBackOn(): Promise<boolean> {
  const attempt = startAttempt(true);
  turningOn = falseWhenLate(restorePush(attempt), () => giveUp(attempt)).finally(() => {
    turningOn = undefined;
  });
  return turningOn;
}

async function takeSignOutTurn(turn: Turn): Promise<void> {
  const before = Array.from(underWay);
  const wait = new AbortController();
  const timer = setTimeout(() => {
    wait.abort();
    before.forEach(giveUp);
  }, PUSH_WAIT_MS);
  await Promise.all([holdPushLock({ signal: wait.signal }, turn), ...before.map(({ ended }) => ended)]);
  clearTimeout(timer);
  if (wait.signal.aborted) await holdPushLock({ steal: true }, turn);
}

async function endPushAndSession(): Promise<{ hadPush: boolean; failure: string | undefined }> {
  const turn = startTurn();
  try {
    const interrupted = turningOn !== undefined;
    await takeSignOutTurn(turn);
    const hadPush = interrupted || (await falseWhenLate(hasPush()));
    await forgetPush(push);
    const result = await authClient().logout();
    return { hadPush, failure: result.ok ? undefined : accountMessage(result.error) };
  } finally {
    turn.end();
    signingOut = undefined;
  }
}

async function signOutOnce(): Promise<void> {
  const { hadPush, failure } = await endPushAndSession();
  if (failure !== undefined) throw new SignOutError(failure, hadPush ? turnPushBackOn() : undefined);
  window.location.replace(pathFor(LOGIN));
}

export function signOut(): Promise<void> {
  signingOut ??= signOutOnce();
  return signingOut;
}

export function useWardNotice(): { message: string; failed: boolean; clear: () => void } {
  const { result, error, clear } = useWardResult();
  if (error !== undefined) return { message: accountMessage(error), failed: true, clear };
  const message = result === "linked" ? "Ward is linked. You can sign in with Ward now." : "";
  return { message, failed: false, clear };
}
