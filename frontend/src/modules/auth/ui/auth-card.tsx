import type { ReactNode } from "react";
import styles from "./auth.module.css";

export function AuthCard({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <section className={styles.card} aria-labelledby="auth-title">
      <div>
        <p className={styles.brand}>StudioFrame</p>
        <h1 id="auth-title" style={{ marginTop: "var(--space-4)" }}>
          {title}
        </h1>
        {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
      </div>
      {children}
    </section>
  );
}
