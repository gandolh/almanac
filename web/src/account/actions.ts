import { useSession, useWardResult, type AuthError, type SessionState } from "../../vendor/ward/ward-auth-react.js";
import { enablePush, forgetPush, type PushApp, type PushEnableResult } from "../../vendor/push/push.js";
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

interface Attempt {
  isGivenUp: boolean;
}

let newest: Attempt | undefined;

function startAttempt(): Attempt {
  newest = { isGivenUp: false };
  return newest;
}

export function turnPushOn(): Promise<PushEnableResult> {
  startAttempt();
  return enablePush(push);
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

async function hasPush(): Promise<boolean> {
  try {
    if (Notification.permission !== "granted") return false;
    const registration = await navigator.serviceWorker.getRegistration(push.scope);
    if (registration?.scope !== new URL(push.scope, location.href).href) return false;
    return (await registration.pushManager.getSubscription()) !== null;
  } catch {
    return false;
  }
}

const isToUndo = (attempt: Attempt) => attempt.isGivenUp && attempt === newest;

function pushUnlessOver(attempt: Attempt): PushApp {
  const stopWhenOver = () => {
    if (signingOut !== undefined) throw new Error("A sign-out is under way.");
    if (isToUndo(attempt)) throw new Error("The page has said that the reminders are off.");
  };
  return {
    ...push,
    key: async () => {
      const key = await push.key();
      stopWhenOver();
      return key;
    },
    save: async (subscription) => {
      stopWhenOver();
      await push.save(subscription);
    },
  };
}

async function restorePush(attempt: Attempt): Promise<boolean> {
  try {
    if (Notification.permission !== "granted") return false;
    if ((await enablePush(pushUnlessOver(attempt))) !== "on") return false;
  } catch {
    return false;
  }
  if (!isToUndo(attempt)) return true;
  await forgetPush(push);
  return false;
}

function turnPushBackOn(): Promise<boolean> {
  const attempt = startAttempt();
  const giveUp = () => {
    attempt.isGivenUp = true;
  };
  turningOn = falseWhenLate(restorePush(attempt), giveUp).finally(() => {
    turningOn = undefined;
  });
  return turningOn;
}

async function endPushAndSession(): Promise<{ hadPush: boolean; failure: string | undefined }> {
  try {
    const interrupted = turningOn !== undefined;
    await turningOn;
    const hadPush = interrupted || (await falseWhenLate(hasPush()));
    await forgetPush(push);
    const result = await authClient().logout();
    return { hadPush, failure: result.ok ? undefined : accountMessage(result.error) };
  } finally {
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
