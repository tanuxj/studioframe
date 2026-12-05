import { Suspense } from "react";
import { Skeleton } from "@/components/feedback/skeleton";
import styles from "./auth-layout.module.css";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className={styles.page}>
      {/* Pages below read cookies / search params, so they render per request behind this boundary. */}
      <Suspense fallback={<Skeleton width={400} height={320} />}>{children}</Suspense>
    </main>
  );
}
