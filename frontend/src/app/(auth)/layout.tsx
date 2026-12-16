import { Suspense } from "react";
import { Skeleton } from "@/components/feedback/skeleton";
import Link from "next/link";
import {
  ArrowLeft,
  Clapperboard,
  PenLine,
  CalendarDays,
  Users,
} from "lucide-react";
import { Brand } from "@/components/layout/brand";
import styles from "./auth-layout.module.css";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <main className={styles.page}>
      <aside className={styles.story}>
        <Brand href="/" tone="dark" />
        <div className={styles.storyCopy}>
          <span className={styles.eyebrow}>
            FOR THE PEOPLE BEHIND THE PICTURE
          </span>
          <h2>
            Great stories.
            <br />
            <em>Beautifully together.</em>
          </h2>
          <p>
            A little less coordinating.
            <br />A lot more creating.
          </p>
          <div className={styles.workflow}>
            <span>
              <PenLine size={15} />
              Write
            </span>
            <i />
            <span>
              <CalendarDays size={15} />
              Plan
            </span>
            <i />
            <span>
              <Clapperboard size={15} />
              Shoot
            </span>
          </div>
        </div>
        <div className={styles.storyFooter}>
          <span>
            <Users size={14} /> Your story. Your crew. One workspace.
          </span>
          <span>FROM FIRST DRAFT TO FINAL FRAME</span>
        </div>
        <span className={styles.corner} aria-hidden="true" />
      </aside>
      <div className={styles.formSide}>
        <Link href="/" className={styles.back}>
          <ArrowLeft size={13} />
          Back to StudioFrame
        </Link>
        {/* Pages below read cookies / search params, so they render per request behind this boundary. */}
        <Suspense fallback={<Skeleton width={400} height={320} />}>
          {children}
        </Suspense>
        <p className={styles.footnote}>
          A thoughtful space for your next great production.
        </p>
      </div>
    </main>
  );
}
