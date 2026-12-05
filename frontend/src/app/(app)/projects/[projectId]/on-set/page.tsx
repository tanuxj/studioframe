import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { EmptyState } from "@/components/feedback/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { requireActiveOrganization } from "@/lib/backend/session";
import { AppError } from "@/server/errors";
import { getProject } from "@/lib/backend/projects";
import { getOnSet } from "@/lib/backend/callsheets";
import { OnSetBoard } from "@/modules/callsheets/ui/call-sheet-parts";
import styles from "@/modules/callsheets/ui/callsheet.module.css";

export const metadata = { title: "On-set · StudioFrame" };

async function Content({ params, searchParams }: { params: Promise<{ projectId: string }>; searchParams: Promise<{ sheet?: string }> }) {
  const { projectId } = await params;
  const { sheet } = await searchParams;
  await requireActiveOrganization();
  let project, data;
  try {
    [project, data] = await Promise.all([getProject(projectId), getOnSet(projectId, sheet)]);
  } catch (e) {
    if (e instanceof AppError && (e.code === "not_found" || e.code === "forbidden")) notFound();
    throw e;
  }
  const current = data.current;
  return (
    <>
      <PageHeader title="On-set" description={current ? `${project.title} · ${current.title}${current.shootDate ? ` · ${current.shootDate}` : ""}` : project.title} />
      {current === null ? (
        <EmptyState title="No published call sheet" description="Publish a call sheet and it shows up here for the crew, ready for the shoot day." action={<Link href={`/projects/${projectId}/call-sheets`}>Go to Call Sheets</Link>} />
      ) : (
        <>
          {data.sheets.length > 1 && (
            <nav aria-label="Shooting days" className={styles.noprint} style={{ display: "flex", gap: "var(--space-2)", flexWrap: "wrap", marginBottom: "var(--space-4)" }}>
              {data.sheets.map((s) => (
                <Link key={s.id} href={`/projects/${projectId}/on-set?sheet=${s.id}`} className={`${styles.pill} ${s.id === current.id ? "" : styles.grey}`} aria-current={s.id === current.id ? "page" : undefined}>
                  {s.dayNumber ? `Day ${s.dayNumber}` : s.title}
                  {s.shootDate ? ` · ${s.shootDate}` : ""}
                </Link>
              ))}
            </nav>
          )}
          <OnSetBoard key={current.id} projectId={projectId} data={data} archived={project.archived} />
        </>
      )}
    </>
  );
}

export default function Page({ params, searchParams }: { params: Promise<{ projectId: string }>; searchParams: Promise<{ sheet?: string }> }) {
  return (
    <Suspense>
      <Content params={params} searchParams={searchParams} />
    </Suspense>
  );
}
