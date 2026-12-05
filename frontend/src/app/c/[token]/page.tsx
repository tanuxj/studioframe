import { Suspense } from "react";
import { getSharedCallSheet } from "@/lib/backend/callsheets";
import { AppError } from "@/server/errors";
import { CallSheetDocument } from "@/modules/callsheets/ui/call-sheet-document";
import { ConfirmBar } from "@/modules/callsheets/ui/call-sheet-parts";
import { Brand } from "@/components/layout/brand";
import styles from "@/modules/callsheets/ui/callsheet.module.css";

export const metadata = { title: "Call sheet · StudioFrame", robots: { index: false, follow: false }, referrer: "no-referrer" as const };

/** What someone outside the organization opens from their private link: the call sheet, and a button to confirm. */
async function Content({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  let sheet;
  try {
    sheet = await getSharedCallSheet(token);
  } catch (e) {
    if (e instanceof AppError && e.code === "not_found") {
      return (
        <div className={styles.pubCard}>
          <h1>This link is not valid any more</h1>
          <p className={styles.muted}>The call sheet may have been withdrawn, or a newer link was made. Ask the production office for a new one.</p>
        </div>
      );
    }
    throw e;
  }
  return (
    <div className={styles.pubCard}>
      <CallSheetDocument sheet={sheet} />
      <ConfirmBar status={sheet.mine?.status ?? "viewed"} ackPath={`/shared/call-sheets/${encodeURIComponent(token)}/acknowledge`} />
    </div>
  );
}

export default function Page({ params }: { params: Promise<{ token: string }> }) {
  return (
    <main className={styles.pub}>
      <div style={{ maxWidth: 880, margin: "0 auto var(--space-3)" }}>
        <Brand href="/" />
      </div>
      <Suspense>
        <Content params={params} />
      </Suspense>
    </main>
  );
}
