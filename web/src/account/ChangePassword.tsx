import { useEffect, useId, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import {
  useChangePassword,
  useSession,
  useSetLocalPassword,
  useWardResult,
  type AuthError,
} from "../../vendor/ward/ward-auth-react.js";
import { accountMessage } from "../auth/messages";
import "../auth/session";
import { Button } from "../components/Button";
import { Dialog } from "../components/ui/Dialog";
import { AlertIcon, AuthField } from "../components/Field";
import { ERROR_NOTE, ERROR_NOTE_TEXT } from "../components/looks";

let open = false;
let returnFocus: HTMLElement | null = null;
const listeners = new Set<() => void>();

function setOpen(next: boolean): void {
  if (next === open) return;
  open = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function openChangePassword(): void {
  if (open) return;
  returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  setOpen(true);
}

const MIN_PASSWORD_LENGTH = 8;

export interface PasswordEntry {
  current: string;
  next: string;
  repeat: string;
}

export type PasswordProblems = Partial<Record<keyof PasswordEntry, string>>;

export function checkPasswords(entry: PasswordEntry, needsCurrent: boolean): PasswordProblems {
  const problems: PasswordProblems = {};
  if (needsCurrent && entry.current === "") problems.current = "Enter your current password.";
  if (entry.next.length < MIN_PASSWORD_LENGTH) problems.next = `Use at least ${MIN_PASSWORD_LENGTH} characters.`;
  else if (entry.repeat !== entry.next) problems.repeat = "The new passwords don't match.";
  return problems;
}

export function ChangePasswordDialog() {
  const isOpen = useSyncExternalStore(
    subscribe,
    () => open,
    () => false,
  );
  const { result, clear } = useWardResult();
  const confirmed = result === "reauthenticated";

  useEffect(() => {
    if (confirmed) setOpen(true);
  }, [confirmed]);

  if (!isOpen) return null;
  return (
    <PasswordDialog
      onClose={() => {
        setOpen(false);
        if (confirmed) clear();
        if (returnFocus?.isConnected) returnFocus.focus();
        returnFocus = null;
      }}
    />
  );
}

function PasswordDialog({ onClose }: { onClose: () => void }) {
  const formId = useId();
  const session = useSession();
  const user = session.status === "signed_in" ? session.user : null;
  const hasPassword = user?.hasPassword ?? true;
  const change = useChangePassword();
  const local = useSetLocalPassword();

  const cancel = (
    <Button variant="quiet" onClick={onClose}>
      Cancel
    </Button>
  );
  const submit = (label: string, pending: boolean) => (
    <Button type="submit" form={formId} variant="primary" disabled={pending}>
      {pending ? "Saving…" : label}
    </Button>
  );

  let title = "Change password";
  let body;
  let footer;
  if (change.done || local.done) {
    title = local.done ? "Password set" : "Password changed";
    body = (
      <p className="text-body leading-body text-ink-2" role="status">
        You're still signed in here. Almanac signed you out everywhere else; use the new password there.
      </p>
    );
    footer = (
      <Button variant="primary" autoFocus onClick={onClose}>
        Done
      </Button>
    );
  } else if (hasPassword) {
    body = (
      <PasswordForm
        id={formId}
        username={user?.username ?? ""}
        needsCurrent
        failure={change.error}
        onSubmit={(entry) => change.changePassword(entry.current, entry.next)}
        onEdit={change.reset}
        pending={change.pending}
      />
    );
    footer = (
      <>
        {cancel}
        {submit("Change password", change.pending)}
      </>
    );
  } else if (local.reauthenticated) {
    title = "Set a password";
    body = (
      <PasswordForm
        id={formId}
        username={user?.username ?? ""}
        needsCurrent={false}
        intro="Ward confirmed it's you. Choose a password for Almanac, so you can sign in without Ward too."
        failure={local.error}
        onSubmit={(entry) => local.setPassword(entry.next)}
        onEdit={local.reset}
        pending={local.pending}
      />
    );
    footer = (
      <>
        {cancel}
        {submit("Set password", local.pending)}
      </>
    );
  } else {
    title = "Set a password";
    body = <ConfirmWithWard failure={local.error} />;
    footer = (
      <>
        {cancel}
        <Button variant="primary" disabled={local.pending} data-autofocus onClick={() => void local.reauthenticate()}>
          {local.pending ? "Opening Ward…" : "Confirm with Ward"}
        </Button>
      </>
    );
  }

  return (
    <Dialog open onClose={onClose} title={title} size="small" dismissOnBackdrop={false} footer={footer}>
      {body}
    </Dialog>
  );
}

interface PasswordFormProps {
  id: string;
  username: string;
  needsCurrent: boolean;
  intro?: string;
  pending: boolean;
  failure: AuthError | null;
  onSubmit: (entry: PasswordEntry) => Promise<boolean>;
  onEdit: () => void;
}

const FIELDS = ["current", "next", "repeat"] as const;

function PasswordForm(props: PasswordFormProps) {
  const { id, username, needsCurrent, intro, pending, failure, onSubmit, onEdit } = props;
  const [entry, setEntry] = useState<PasswordEntry>({ current: "", next: "", repeat: "" });
  const [problems, setProblems] = useState<PasswordProblems>({});
  const currentRef = useRef<HTMLInputElement>(null);
  const nextRef = useRef<HTMLInputElement>(null);
  const repeatRef = useRef<HTMLInputElement>(null);

  const update = (key: keyof PasswordEntry) => (event: { target: { value: string } }) => {
    setEntry((value) => ({ ...value, [key]: event.target.value }));
    if (problems[key]) setProblems((value) => ({ ...value, [key]: undefined }));
    onEdit();
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (pending) return;
    const found = checkPasswords(entry, needsCurrent);
    setProblems(found);
    const first = FIELDS.find((key) => found[key] !== undefined);
    if (first !== undefined) {
      ({ current: currentRef, next: nextRef, repeat: repeatRef })[first].current?.focus();
      return;
    }
    void onSubmit(entry).then((saved) => {
      if (saved || !needsCurrent) return;
      setEntry((value) => ({ ...value, current: "" }));
      currentRef.current?.focus();
    });
  };

  const wrongCurrent = failure?.code === "invalid_credentials";
  const currentError = problems.current ?? (failure !== null && wrongCurrent ? accountMessage(failure) : undefined);
  const blockFailure = failure !== null && !wrongCurrent ? accountMessage(failure) : null;

  return (
    <form id={id} className="flex flex-col gap-4" onSubmit={submit} noValidate>
      {intro && <p className="text-body leading-body text-ink-2">{intro}</p>}
      <input
        className="sr-only"
        type="text"
        name="username"
        autoComplete="username"
        value={username}
        readOnly
        tabIndex={-1}
        aria-hidden="true"
      />
      {needsCurrent && (
        <AuthField
          ref={currentRef}
          label="Current password"
          type="password"
          autoComplete="current-password"
          data-autofocus
          value={entry.current}
          error={currentError}
          onChange={update("current")}
        />
      )}
      <AuthField
        ref={nextRef}
        label="New password"
        type="password"
        autoComplete="new-password"
        data-autofocus={needsCurrent ? undefined : true}
        value={entry.next}
        error={problems.next}
        hint={`At least ${MIN_PASSWORD_LENGTH} characters.`}
        onChange={update("next")}
      />
      <AuthField
        ref={repeatRef}
        label="New password, again"
        type="password"
        autoComplete="new-password"
        value={entry.repeat}
        error={problems.repeat}
        onChange={update("repeat")}
      />
      {blockFailure !== null && (
        <p className={ERROR_NOTE} role="alert">
          <AlertIcon />
          <span className={ERROR_NOTE_TEXT}>{blockFailure}</span>
        </p>
      )}
    </form>
  );
}

function ConfirmWithWard({ failure }: { failure: AuthError | null }) {
  return (
    <div className="flex flex-col gap-4">
      <p className="text-body leading-body text-ink-2">
        You sign in with Ward, and Almanac has no password for you yet. Confirm it's you with your Ward password, then
        choose one here, so you can still sign in while Ward is down.
      </p>
      {failure !== null && (
        <p className={ERROR_NOTE} role="alert">
          <AlertIcon />
          <span className={ERROR_NOTE_TEXT}>{accountMessage(failure)}</span>
        </p>
      )}
    </div>
  );
}
