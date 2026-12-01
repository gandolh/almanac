export type CommandName = "create" | "focusSearch";

const handlers = new Map<CommandName, (() => void)[]>();

export function registerCommand(name: CommandName, fn: () => void): () => void {
  const list = handlers.get(name) ?? [];
  list.push(fn);
  handlers.set(name, list);
  return () => {
    const current = handlers.get(name);
    const index = current?.lastIndexOf(fn) ?? -1;
    if (current && index >= 0) current.splice(index, 1);
  };
}

export function runCommand(name: CommandName): boolean {
  const fn = handlers.get(name)?.at(-1);
  if (!fn) return false;
  fn();
  return true;
}
