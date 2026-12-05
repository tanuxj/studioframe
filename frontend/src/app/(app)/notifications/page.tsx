import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { Skeleton } from "@/components/feedback/skeleton";
import { requireActiveOrganization } from "@/lib/backend/session";
import { listNotifications } from "@/lib/backend/notifications";
import { NotificationList } from "@/modules/notifications/ui/notification-list";

export const metadata = { title: "Notifications · StudioFrame" };

async function Content() {
  await requireActiveOrganization();
  const { items, unread } = await listNotifications();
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
