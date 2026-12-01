import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "../lib/cn";

export type ButtonVariant = "primary" | "secondary" | "quiet" | "danger";
export type ButtonSize = "compact" | "regular" | "large";

interface ButtonLook {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: ReactNode;
  block?: boolean;
}

const BASE = [
  "relative inline-flex min-h-control flex-none items-center justify-center gap-1.5 rounded-control bg-transparent px-4",
  "text-center text-meta leading-tight font-semibold whitespace-nowrap text-ink no-underline select-none",
  "transition-[background-color,color] duration-(--duration-fast) ease-out",
  "disabled:pointer-events-none disabled:opacity-45 aria-disabled:pointer-events-none aria-disabled:opacity-45",
].join(" ");

const VARIANTS: Record<ButtonVariant, string> = {
  primary:
    "bg-accent text-on-accent hover:bg-accent-press hover:text-on-accent active:bg-accent-press active:text-on-accent",
  secondary: [
    "bg-control text-ink hover:bg-control-hover hover:text-ink active:bg-control-press",
    "aria-expanded:bg-accent-tint aria-expanded:text-accent-ink aria-expanded:hover:bg-accent-tint aria-expanded:active:bg-accent-tint",
  ].join(" "),
  quiet: "border border-outline bg-surface text-ink hover:bg-field active:bg-control-press",
  danger: "px-3 text-danger hover:bg-hover active:bg-press",
};

const SIZES: Record<ButtonSize, string> = {
  compact:
    "max-md:before:absolute max-md:before:inset-x-0 max-md:before:inset-y-[calc((var(--height-control)-var(--size-touch))/2)]",
  regular: "max-md:min-h-(--size-touch) max-md:px-[18px] max-md:text-body",
  large: "min-h-control-large px-6 text-action-large",
};

export function buttonClass({ variant = "secondary", size = "regular", block }: ButtonLook, extra?: string): string {
  return cn(BASE, VARIANTS[variant], SIZES[size], block && "flex w-full flex-auto", "[&_svg]:flex-none", extra);
}

export interface ButtonProps extends ButtonLook, ButtonHTMLAttributes<HTMLButtonElement> {}

export function Button({ variant, size, icon, block, className, type = "button", children, ...rest }: ButtonProps) {
  return (
    <button {...rest} type={type} className={buttonClass({ variant, size, block }, className)}>
      {icon}
      {children}
    </button>
  );
}
