import Link from "next/link";
import styles from "./brand.module.css";

/** Four viewfinder corners frame the image at the heart of every production. */
export function BrandMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" className={styles.mark}>
      <rect width="32" height="32" rx="9" fill="currentColor" />
      <path d="M7 12V8h5m8 0h5v4M7 20v4h5m8 0h5v-4" fill="none" stroke="#f4f8ed" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="m14 12 6 4-6 4Z" fill="#d4e8bb" />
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
