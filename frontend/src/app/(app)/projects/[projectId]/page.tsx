import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/feedback/empty-state";
import { Banner } from "@/components/feedback/banner";
import { requireActiveOrganization } from "@/lib/backend/session";
import { AppError } from "@/server/errors";
import { formatDate, formatDateTime } from "@/lib/formatters/date";
import { describeAudit } from "@/modules/organizations/audit-format";
import { getProject, listProjectActivity } from "@/lib/backend/projects";
import { getReport } from "@/lib/backend/budgetpost";
import { listCallSheets } from "@/lib/backend/callsheets";
import { listMyTasks } from "@/lib/backend/production";
import { OverviewPanels } from "@/modules/projects/ui/overview-panels";
import { defaultWorkspace, projectStatusLabel, projectTypeLabel } from "@/modules/projects/types";
import { ArchiveButton } from "@/modules/projects/ui/forms";
import styles from "@/modules/projects/ui/projects.module.css";

export const metadata = { title: "Project · StudioFrame" };

const WORKSPACE_LABEL = { screenplay: "Screenplay", "av-scripts": "AV scripts", "short-form": "Short-form scripts" } as const;
const day = (s: string) => formatDate(new Date(s + "T00:00:00Z"));

async function Overview({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  await requireActiveOrganization();
  let project, activity;
  try {
    [project, activity] = await Promise.all([getProject(projectId), listProjectActivity(projectId)]);
  } catch (e) {
    if (e instanceof AppError && e.code === "not_found") notFound();
    throw e;
  }
  // Each panel is optional: a role that cannot see a part of the project simply gets no data for it.
  const [report, sheets, myTasks] = await Promise.all([
    getReport(projectId).catch(() => null),
    listCallSheets(projectId).then((r) => r.sheets).catch(() => null),
    listMyTasks().then((all) => all.filter((t) => t.projectId === projectId)).catch(() => null),
  ]);
  const dates = project.startDate || project.endDate ? [project.startDate && day(project.startDate), project.endDate && day(project.endDate)].filter(Boolean).join(" to ") : null;
  const facts: [string, string | null][] = [
    ["Type", projectTypeLabel(project.type)],
    ["Genre", project.genre],
    ["Format", project.format],
    ["Platform", project.platform],
    ["Production company", project.productionCompany],
    ["Client or brand", project.clientBrand],
    ["Dates", dates],
  ];

  return (
    <>
      <PageHeader title={project.title} description={project.logline ?? undefined} />
      <p>
        <span className={styles.status}>{projectStatusLabel(project.status)}</span>
      </p>
      {project.archived && (
        <Banner tone="warning" action={<ArchiveButton projectId={project.id} archived />}>
          This project is archived and read-only.
        </Banner>
      )}
      <OverviewPanels projectId={projectId} report={report} sheets={sheets} tasks={myTasks} />
      <div className={styles.overview}>
        <div className={styles.page}>
          {project.coverAssetId && (
            // eslint-disable-next-line @next/next/no-img-element
            <img className={styles.coverPreview} src={`/api/media/${project.coverAssetId}/download`} alt={`${project.title} cover`} />
          )}
          <section aria-labelledby="details">
            <h2 id="details">Details</h2>
            <dl className={styles.facts}>
              {facts.filter(([, val]) => val).map(([k, val]) => (
                <div key={k} style={{ display: "contents" }}>
                  <dt>{k}</dt>
                  <dd>{val}</dd>
                </div>
              ))}
            </dl>
          </section>
          {project.synopsis && (
            <section aria-labelledby="synopsis">
              <h2 id="synopsis">Synopsis</h2>
              <p style={{ whiteSpace: "pre-wrap" }}>{project.synopsis}</p>
            </section>
          )}
          <p className={styles.muted}>
            Default writing workspace: {WORKSPACE_LABEL[defaultWorkspace(project.type)]}.{" "}
            {defaultWorkspace(project.type) === "screenplay" && <Link href={`/projects/${project.id}/screenplay`}>Open the screenplay</Link>}
            {defaultWorkspace(project.type) === "av-scripts" && (
              <>
                <Link href={`/projects/${project.id}/av-scripts`}>Open the AV script</Link> or <Link href={`/projects/${project.id}/screenplay`}>write a screenplay instead</Link>.
              </>
            )}
            {defaultWorkspace(project.type) === "short-form" && (
              <>
                <Link href={`/projects/${project.id}/short-form`}>Open the short-form scripts</Link> or <Link href={`/projects/${project.id}/screenplay`}>write a screenplay instead</Link>.
              </>
            )}
          </p>
          <p className={styles.muted}>
            Logline, treatment, pitch and research live in <Link href={`/projects/${project.id}/development`}>Development</Link>.
          </p>
        </div>
        <aside aria-labelledby="activity">
          <h2 id="activity">Recent activity</h2>
          {activity.length === 0 ? (
            <EmptyState title="No activity yet" />
          ) : (
            <ul className={styles.activity}>
              {activity.map((a) => (
                <li key={a.id}>
                  <strong>{a.actorName ?? "Someone"}</strong> {describeAudit(a)}
                  <div className={styles.muted}>{formatDateTime(a.createdAt)}</div>
                </li>
              ))}
            </ul>
          )}
        </aside>
      </div>
    </>
  );
}

export default function ProjectOverviewPage({ params }: { params: Promise<{ projectId: string }> }) {
  return (
    <Suspense>
      <Overview params={params} />
    </Suspense>
  );
}
