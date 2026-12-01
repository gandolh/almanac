import { useSession, useWardResult, type AuthError, type SessionState } from "../../vendor/ward/ward-auth-react.js";
import { accountMessage } from "../auth/messages";
import { authClient } from "../auth/session";
import { LOGIN, pathFor } from "../router";
import { openChangePassword } from "./ChangePassword";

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

export async function changePassword(): Promise<void> {
  openChangePassword();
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

export async function signOut(): Promise<void> {
  const result = await authClient().logout();
  if (!result.ok) throw new Error(accountMessage(result.error));
  window.location.replace(pathFor(LOGIN));
}

export function useWardNotice(): { message: string; failed: boolean; clear: () => void } {
  const { result, error, clear } = useWardResult();
  if (error !== undefined) return { message: accountMessage(error), failed: true, clear };
  const message = result === "linked" ? "Ward is linked. You can sign in with Ward now." : "";
  return { message, failed: false, clear };
}
