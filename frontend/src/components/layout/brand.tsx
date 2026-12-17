import Link from "next/link";
import styles from "./brand.module.css";
/** Two interlocking film strips form an S inside a frame. */
export function BrandMark({ size = 28 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      aria-hidden="true"
      className={styles.mark}
    >
      <rect width="40" height="40" rx="10" fill="currentColor" />
      <path
        d="M28 10H15a5 5 0 0 0-5 5v3h15v7H12M12 30h13a5 5 0 0 0 5-5v-3H15v-7h13"
        fill="none"
        stroke="#fafaf7"
        strokeWidth="3"
        strokeLinejoin="round"
      />
    </svg>
  );
}
export function Brand({
  href = "/",
  tone = "light",
}: {
  href?: string;
  tone?: "light" | "dark";
}) {
  return (
    <Link
      href={href}
      className={`${styles.brand} ${tone === "dark" ? styles.onDark : ""}`}
      aria-label="StudioFrame home"
    >
      <BrandMark />
      <span className={styles.word}>
        studio<b>frame</b>
      </span>
    </Link>
  );
}
