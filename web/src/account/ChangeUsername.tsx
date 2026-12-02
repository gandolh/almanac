import { useRef, useState, type FormEvent } from "react";
import { useRenameUser, useSession } from "../../vendor/ward/ward-auth-react.js";
import { accountMessage } from "../auth/messages";
import "../auth/session";
import { Button } from "../components/Button";
import { AuthField } from "../components/Field";

export function UsernameForm() {
  const session = useSession();
  const current = session.status === "signed_in" ? session.user.username : "";
  const rename = useRenameUser();
  const [name, setName] = useState(current);
  const [empty, setEmpty] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (rename.pending) return;
    const next = name.trim();
    if (next === "") {
      setEmpty(true);
      inputRef.current?.focus();
      return;
    }
    if (next === current) return;
    void rename.renameUser(next).then((saved) => {
      if (!saved) inputRef.current?.focus();
    });
  };

  const error = empty ? "Enter a username." : rename.error !== null ? accountMessage(rename.error) : undefined;
  return (
    <form className="flex flex-col gap-3" onSubmit={submit} noValidate>
      <AuthField
        ref={inputRef}
        label="Username"
        type="text"
        name="username"
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        value={name}
        error={error}
        onChange={(event) => {
          setName(event.target.value);
          setEmpty(false);
          rename.reset();
        }}
      />
      <div className="flex">
        <Button type="submit" variant="primary" disabled={rename.pending}>
          {rename.pending ? "Saving…" : "Save username"}
        </Button>
      </div>
      {rename.done && (
        <p className="text-meta leading-body text-ink-2" role="status">
          Username changed. You are now {current}. Sign in with that name from now on.
        </p>
      )}
    </form>
  );
}
