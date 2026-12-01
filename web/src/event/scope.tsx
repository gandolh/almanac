import type { EditScope } from "@almanac/shared";
import { useId, useState } from "react";
import { createRoot } from "react-dom/client";
import { Button } from "../components/Button";
import { Dialog } from "../components/ui/Dialog";

export interface AskScopeOptions {
  action: "edit" | "delete";
  allowThis: boolean;
}

export const SCOPE_LABELS: Readonly<Record<EditScope, string>> = {
  this: "This event",
  following: "This and following events",
  all: "All events",
};

export function scopeChoices(allowThis: boolean): EditScope[] {
  return allowThis ? ["this", "following", "all"] : ["following", "all"];
}

export function scopeTitle(action: AskScopeOptions["action"]): string {
  return action === "edit" ? "Edit recurring event" : "Delete recurring event";
}

export interface ScopeDialogProps extends AskScopeOptions {
  onDone: (scope: EditScope | null) => void;
}

export function ScopeDialog({ action, allowThis, onDone }: ScopeDialogProps) {
  const choices = scopeChoices(allowThis);
  const [chosen, setChosen] = useState<EditScope>(choices[0] ?? "all");
  const formId = useId();
  const name = useId();
  return (
    <Dialog
      open
      onClose={() => onDone(null)}
      title={scopeTitle(action)}
      size="small"
      footer={
        <>
          <Button variant="quiet" onClick={() => onDone(null)}>
            Cancel
          </Button>
          <Button type="submit" form={formId} variant="primary">
            OK
          </Button>
        </>
      }
    >
      <form
        id={formId}
        onSubmit={(event) => {
          event.preventDefault();
          onDone(chosen);
        }}
      >
        <fieldset className="flex flex-col gap-1">
          <legend className="sr-only">Apply to</legend>
          {choices.map((scope) => (
            <label
              key={scope}
              className="flex min-h-(--size-touch) cursor-pointer items-center gap-3 text-body text-ink"
            >
              <input
                type="radio"
                className="m-0 size-[18px] accent-accent"
                name={name}
                value={scope}
                checked={chosen === scope}
                onChange={() => setChosen(scope)}
                data-autofocus={chosen === scope ? "" : undefined}
              />
              <span>{SCOPE_LABELS[scope]}</span>
            </label>
          ))}
        </fieldset>
      </form>
    </Dialog>
  );
}

export function answerOnce<T>(close: () => void, resolve: (answer: T) => void): (answer: T) => void {
  let answered = false;
  return (answer) => {
    if (answered) return;
    answered = true;
    queueMicrotask(() => {
      close();
      resolve(answer);
    });
  };
}

let pending: ((scope: EditScope | null) => void) | null = null;

export function askScope(options: AskScopeOptions): Promise<EditScope | null> {
  pending?.(null);
  return new Promise((resolve) => {
    const host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    const answer = answerOnce<EditScope | null>(() => {
      root.unmount();
      host.remove();
    }, resolve);
    const done = (scope: EditScope | null) => {
      if (pending === done) pending = null;
      answer(scope);
    };
    pending = done;
    root.render(<ScopeDialog action={options.action} allowThis={options.allowThis} onDone={done} />);
  });
}
