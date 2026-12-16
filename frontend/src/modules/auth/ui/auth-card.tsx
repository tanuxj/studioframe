import type { ReactNode } from "react";
import { Brand } from "@/components/layout/brand";
import styles from "./auth.module.css";

export function AuthCard({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <section className={styles.card} aria-labelledby="auth-title">
      <div>
        <div className={styles.authBrand}><Brand href="/" /></div>
        <p className={styles.eyebrow}>YOUR NEXT CHAPTER STARTS HERE</p>
        <h1 id="auth-title">
          {title}
        </h1>
        {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
      </div>
      {children}
    </section>
  );
}
