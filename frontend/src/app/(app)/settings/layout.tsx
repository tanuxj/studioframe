import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { requireActiveOrganization } from "@/lib/backend/session";
import { roleHas } from "@/server/permissions/defaults";
import { SettingsTabs } from "@/modules/organizations/ui/settings-tabs";

async function Tabs() {
  const { org } = await requireActiveOrganization();
  // Tabs only offer what the role can open; the pages and the server enforce it regardless.
  const tabs = [{ href: "/settings", label: "General" }];
  if (roleHas(org.role, "members:view")) tabs.push({ href: "/settings/members", label: "Members" });
  if (roleHas(org.role, "audit:view")) tabs.push({ href: "/settings/activity", label: "Activity" });
  tabs.push({ href: "/settings/account", label: "Account" });
  return <SettingsTabs tabs={tabs} />;
}

export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <PageHeader title="Settings" description="Your organization and who can work in it." />
      <Suspense>
        <Tabs />
      </Suspense>
      {children}
    </>
  );
}
