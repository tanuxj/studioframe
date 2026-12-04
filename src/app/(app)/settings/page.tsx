import { Suspense } from "react";
import { requireActiveOrganization } from "@/server/auth/active-org";
import { roleHas, ROLE_LABELS } from "@/server/permissions/defaults";
import { LeaveOrganizationButton, RenameOrganizationForm } from "@/modules/organizations/ui/forms";
import styles from "@/modules/organizations/ui/organizations.module.css";

export const metadata = { title: "Settings · StudioFrame" };

async function General() {
  const { org } = await requireActiveOrganization();
  return (
    <div className={styles.page}>
      <section className={styles.section} aria-labelledby="org-details">
        <h2 id="org-details">Organization</h2>
        <RenameOrganizationForm name={org.name} canEdit={roleHas(org.role, "org:update")} />
        <p className={styles.muted}>Your role: {ROLE_LABELS[org.role]}</p>
      </section>
      <section className={styles.section} aria-labelledby="leave">
        <h2 id="leave">Leave organization</h2>
        <p className={styles.muted}>You will lose access to its projects. The last owner cannot leave until another owner is named.</p>
        <div>
          <LeaveOrganizationButton organizationName={org.name} />
        </div>
      </section>
    </div>
  );
}

export default function SettingsPage() {
  return (
    <Suspense>
      <General />
    </Suspense>
  );
}
