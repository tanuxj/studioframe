import { cn } from "@/lib/utils/cn";
import styles from "./feedback.module.css";

/** Small inline spinner. Pass label="" when the surrounding control already announces the state. */
export function Spinner({ size = "md", label = "Loading" }: { size?: "sm" | "md"; label?: string }) {
  return (
    <span className={cn(styles.spinner, size === "sm" && styles.spinnerSm)} role={label ? "status" : undefined} aria-label={label || undefined} aria-hidden={label ? undefined : true} />
  );
}
