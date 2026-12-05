import type { ReactNode } from "react";
import { cn } from "@/lib/utils/cn";
import styles from "./feedback.module.css";

type Tone = "info" | "success" | "warning" | "error";

/** Calm inline message. Errors use role=alert so they are announced; the rest use role=status. */
export function Banner({ tone = "info", children, action }: { tone?: Tone; children: ReactNode; action?: ReactNode }) {
  return (
    <div className={cn(styles.banner, styles[`tone_${tone}`])} role={tone === "error" ? "alert" : "status"}>
      <div>{children}</div>
      {action}
    </div>
  );
}
