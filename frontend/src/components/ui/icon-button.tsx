import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils/cn";
import styles from "./icon-button.module.css";

/**
 * A familiar icon action. The label is the accessible name and the hover/focus tooltip, so nobody has to guess
 * what the icon does. `shortcut` is appended to the tooltip ("Undo  Ctrl+Z").
 */
export function IconButton({ label, shortcut, children, active, className, type = "button", ...rest }: { label: string; shortcut?: string; children: ReactNode; active?: boolean } & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children">) {
  return (
    <button type={type} aria-label={label} data-tip={shortcut ? `${label}  ${shortcut}` : label} aria-pressed={active} className={cn(styles.btn, active && styles.active, className)} {...rest}>
      {children}
    </button>
  );
}
