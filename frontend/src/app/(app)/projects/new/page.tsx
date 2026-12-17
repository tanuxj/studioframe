import { Suspense } from "react";
import { EmptyState } from "@/components/feedback/empty-state";
import { requireActiveOrganization } from "@/lib/backend/session";
import { roleHas } from "@/server/permissions/defaults";
import { ProjectForm } from "@/modules/projects/ui/forms";
import styles from "@/modules/projects/ui/project-form.module.css";

export const metadata = { title: "New project · StudioFrame" };

async function Content() {
  const { org } = await requireActiveOrganization();
  if (!roleHas(org.role, "project:create")) {
    return (
      <EmptyState
        title="You cannot create projects"
        description="Ask an owner, administrator or producer."
      />
    );
  }
  return (
    <div className={styles.page}>
      <header className={styles.heading}>
        <h1>New project</h1>
        <p>Set up the essentials. Everything can be edited later.</p>
      </header>
      <ProjectForm />
    </div>
  );
}

export default function NewProjectPage() {
  return (
    <Suspense>
      <Content />
    </Suspense>
  );
}
