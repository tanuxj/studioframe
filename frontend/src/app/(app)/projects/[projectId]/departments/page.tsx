import { Suspense } from "react";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { requireActiveOrganization } from "@/lib/backend/session";
import { AppError } from "@/server/errors";
import { getProject } from "@/lib/backend/projects";
import { EmptyState } from "@/components/feedback/empty-state";
import { Banner } from "@/components/feedback/banner";
import Link from "next/link";
import { listDepartments } from "@/lib/backend/production";
import styles from "@/modules/production/ui/production.module.css";

export const metadata = { title: "Departments · StudioFrame" };

async function Content({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  await requireActiveOrganization();
  let project, depts;
  try {
    [project, depts] = await Promise.all([getProject(projectId), listDepartments(projectId)]);
  } catch (e) {
    if (e instanceof AppError && (e.code === "not_found" || e.code === "forbidden")) notFound();
    throw e;
  }
  return (
    <>
      <PageHeader title="Departments" description={project.title} />
      {depts.length === 0 ? (
        <EmptyState title="No departments yet" description="Give crew members a department on the Cast & Crew page and they are grouped here." action={<Link href={`/projects/${projectId}/cast-crew`}>Go to Cast & Crew</Link>} />
      ) : (
        <>
          {depts.some((d) => !d.head) && <Banner tone="info">Some departments have no head yet. Mark one crew member as the head on the Cast & Crew page.</Banner>}
          <div style={{ marginTop: "var(--space-4)" }}>
            {depts.map((d) => (
              <section key={d.department} className={styles.dept}>
                <h2>{d.department}</h2>
                <ul className={styles.cards}>
                  {d.head && (
                    <li className={styles.card}>
                      <h3>{d.head.name}</h3>
                      <span className={styles.pill}>Department head</span>
                      <span className={styles.muted}>{d.head.title ?? "—"}</span>
                      {d.head.email && <span>{d.head.email}</span>}
                      {d.head.phone && <span>{d.head.phone}</span>}
                    </li>
                  )}
                  {d.crew.map((p) => (
                    <li key={p.id} className={styles.card}>
                      <h3>{p.name}</h3>
                      <span className={styles.muted}>{p.title ?? "—"}</span>
                      {p.email && <span>{p.email}</span>}
                      {p.phone && <span>{p.phone}</span>}
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </>
      )}
    </>
  );
}

export default function Page({ params }: { params: Promise<{ projectId: string }> }) {
  return (
    <Suspense>
      <Content params={params} />
    </Suspense>
  );
}
