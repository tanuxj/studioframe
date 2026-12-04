import { Suspense } from "react";
import Link from "next/link";
import { EmptyState } from "@/components/feedback/empty-state";
import { Table, TBody, TD, TH, THead, TR } from "@/components/tables/table";
import { requireActiveOrganization } from "@/server/auth/active-org";
import { roleHas } from "@/server/permissions/defaults";
import { formatDateTime } from "@/lib/formatters/date";
import { listAudit } from "@/modules/organizations/service";
import { describeAudit } from "@/modules/organizations/audit-format";
import styles from "@/modules/organizations/ui/organizations.module.css";

export const metadata = { title: "Activity · StudioFrame" };

async function Activity({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const { page: raw } = await searchParams;
  const page = Math.max(1, Number.parseInt(raw ?? "1", 10) || 1);
  const { user, org } = await requireActiveOrganization();
  if (!roleHas(org.role, "audit:view")) {
    return <EmptyState title="You do not have access to the activity log" description="Owners and administrators can see it." />;
  }
  const { events, hasMore } = await listAudit(user.id, org.id, page);
  if (events.length === 0) return <EmptyState title="No activity yet" description="Changes to members and settings will appear here." />;
  return (
    <div className={styles.page}>
      <Table caption="Organization activity">
        <THead>
          <TR>
            <TH>When</TH>
            <TH>What happened</TH>
          </TR>
        </THead>
        <TBody>
          {events.map((e) => (
            <TR key={e.id}>
              <TD>{formatDateTime(e.createdAt)}</TD>
              <TD>
                <strong>{e.actorName ?? "Someone"}</strong> {describeAudit(e)}
              </TD>
            </TR>
          ))}
        </TBody>
      </Table>
      {(page > 1 || hasMore) && (
        <nav className={styles.pager} aria-label="Pagination">
          {page > 1 && <Link href={`/settings/activity?page=${page - 1}`}>Newer</Link>}
          {hasMore && <Link href={`/settings/activity?page=${page + 1}`}>Older</Link>}
        </nav>
      )}
    </div>
  );
}

export default function ActivityPage(props: { searchParams: Promise<{ page?: string }> }) {
  return (
    <Suspense>
      <Activity searchParams={props.searchParams} />
    </Suspense>
  );
}
