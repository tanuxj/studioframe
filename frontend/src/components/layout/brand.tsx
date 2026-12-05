import Link from "next/link";
import styles from "./brand.module.css";

/** The StudioFrame mark: a speech-bubble frame with a play triangle, plus the wordmark. */
export function BrandMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" className={styles.mark}>
      <path d="M6 5h20a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H15l-6 5v-5H6a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3Z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
      <path d="M13 11.5v5.5l5-2.75-5-2.75Z" fill="currentColor" />
    </svg>
  );
}

export function Brand({ href = "/", tone = "light" }: { href?: string; tone?: "light" | "dark" }) {
  return (
    <Link href={href} className={`${styles.brand} ${tone === "dark" ? styles.onDark : ""}`} aria-label="StudioFrame home">
      <BrandMark />
      <span className={styles.word}>
        studio<b>frame</b>
      </span>
    </Link>
  );
}
