import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { Skeleton } from "@/components/feedback/skeleton";
import { requireActiveOrganization } from "@/server/auth/active-org";
import { listNotifications } from "@/modules/notifications/service";
import { NotificationList } from "@/modules/notifications/ui/notification-list";

export const metadata = { title: "Notifications · StudioFrame" };

async function Content() {
  const { user, org } = await requireActiveOrganization();
  const { items, unread } = await listNotifications(user.id, org.id);
  // Dates cross to the browser as strings.
  const plain = items.map((n) => ({ ...n, createdAt: n.createdAt.toISOString() }));
  return <NotificationList items={plain} unread={unread} />;
}

export default function NotificationsPage() {
  return (
    <>
      <PageHeader title="Notifications" description="Mentions, replies and tasks that need you." />
      <Suspense fallback={<Skeleton height={120} />}>
        <Content />
      </Suspense>
    </>
  );
}
