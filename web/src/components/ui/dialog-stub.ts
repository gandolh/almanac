import { createElement, type ReactNode } from "react";

interface PartProps {
  children?: ReactNode;
  className?: string;
  [prop: string]: unknown;
}

function attributes({ className, ...rest }: PartProps): Record<string, unknown> {
  const kept = Object.entries(rest).filter(
    ([name, value]) =>
      (name === "id" || name.startsWith("aria-") || name.startsWith("data-")) && typeof value !== "function",
  );
  return { className, ...Object.fromEntries(kept) };
}

const part = (tag: string, fixed: Record<string, string> = {}) =>
  function StaticPart(props: PartProps) {
    return createElement(tag, { ...fixed, ...attributes(props) }, props.children);
  };

export const Dialog = {
  Root: ({ open, children }: { open?: boolean; children?: ReactNode }) => (open ? children : null),
  Portal: ({ children }: { children?: ReactNode }) => children,
  Backdrop: () => null,
  Popup: part("div", { role: "dialog" }),
  Title: part("h2"),
  Close: part("button", { type: "button" }),
};

export const AlertDialog = {
  ...Dialog,
  Popup: part("div", { role: "alertdialog" }),
  Description: part("div"),
};
