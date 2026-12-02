import { useRef, useState, type FormEvent } from "react";
import {
  useChangePassword,
  useSession,
  useSetLocalPassword,
  type AuthError,
} from "../../vendor/ward/ward-auth-react.js";
import { accountMessage } from "../auth/messages";
import "../auth/session";
import { Button } from "../components/Button";
import { AlertIcon, AuthField } from "../components/Field";
import { ERROR_NOTE, ERROR_NOTE_TEXT } from "../components/looks";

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

export function PasswordSection() {
  const session = useSession();
  const user = session.status === "signed_in" ? session.user : null;
  const hasPassword = user?.hasPassword ?? true;
  const change = useChangePassword();
  const local = useSetLocalPassword();

  if (change.done || local.done) {
    return (
      <p className="text-meta leading-body text-ink-2" role="status">
        {local.done ? "Password set." : "Password changed."} You're still signed in here. Almanac signed you out
        everywhere else; use the new password there.
      </p>
    );
  }
  if (hasPassword) {
    return (
      <PasswordForm
        username={user?.username ?? ""}
        needsCurrent
        submitLabel="Change password"
        failure={change.error}
        onSubmit={(entry) => change.changePassword(entry.current, entry.next)}
        onEdit={change.reset}
        pending={change.pending}
      />
    );
  }
  if (local.reauthenticated) {
    return (
      <PasswordForm
        username={user?.username ?? ""}
        needsCurrent={false}
        submitLabel="Set password"
        intro="Ward confirmed it's you. Choose a password for Almanac, so you can sign in without Ward too."
        failure={local.error}
        onSubmit={(entry) => local.setPassword(entry.next)}
        onEdit={local.reset}
        pending={local.pending}
      />
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <ConfirmWithWard failure={local.error} />
      <div className="flex">
        <Button variant="primary" disabled={local.pending} onClick={() => void local.reauthenticate()}>
          {local.pending ? "Opening Ward…" : "Confirm with Ward"}
        </Button>
      </div>
    </div>
  );
}

interface PasswordFormProps {
  submitLabel: string;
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
  const { submitLabel, username, needsCurrent, intro, pending, failure, onSubmit, onEdit } = props;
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
    <form className="flex flex-col gap-4" onSubmit={submit} noValidate>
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
      <div className="flex">
        <Button type="submit" variant="primary" disabled={pending}>
          {pending ? "Saving…" : submitLabel}
        </Button>
      </div>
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
