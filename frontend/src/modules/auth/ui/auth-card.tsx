import type { ReactNode } from "react";
import { Brand } from "@/components/layout/brand";
import styles from "./auth.module.css";

export function AuthCard({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <section className={styles.card} aria-labelledby="auth-title">
      <div>
        <Brand href="/" />
        <h1 id="auth-title" style={{ marginTop: "var(--space-4)" }}>
          {title}
        </h1>
        {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
      </div>
      {children}
    </section>
  );
}
