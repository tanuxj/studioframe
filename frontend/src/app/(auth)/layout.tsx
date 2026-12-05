import { Suspense } from "react";
import { Skeleton } from "@/components/feedback/skeleton";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: "var(--space-5)" }}>
      {/* Pages below read cookies / search params, so they render per request behind this boundary. */}
      <Suspense fallback={<Skeleton width={400} height={320} />}>{children}</Suspense>
    </main>
  );
}
