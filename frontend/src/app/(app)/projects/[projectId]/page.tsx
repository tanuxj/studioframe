import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BarChart3, BookOpen, PenLine, Settings } from "lucide-react";
import { Banner } from "@/components/feedback/banner";
import { requireActiveOrganization } from "@/lib/backend/session";
import { AppError } from "@/server/errors";
import { formatDate } from "@/lib/formatters/date";
import { getProject, listProjectActivity } from "@/lib/backend/projects";
import { getReport } from "@/lib/backend/budgetpost";
import { listCallSheets } from "@/lib/backend/callsheets";
import { listMyTasks } from "@/lib/backend/production";
import { defaultWorkspace, projectStatusLabel, projectTypeLabel } from "@/modules/projects/types";
import { ArchiveButton } from "@/modules/projects/ui/forms";
import { ActionMenu } from "@/modules/projects/ui/action-menu";
import { ActivityTimeline, MyTasks, ProgressStrip, ProjectDetails, UpcomingShootDays } from "@/modules/projects/ui/overview";
import { ProductionWorkflow } from "@/modules/projects/ui/production-workflow";
import styles from "@/modules/projects/ui/overview.module.css";

export const metadata = { title: "Project · StudioFrame" };

const WORKSPACE = {
  screenplay: { label: "Screenplay", path: "/screenplay" },
  "av-scripts": { label: "AV scripts", path: "/av-scripts" },
  "short-form": { label: "Short-form scripts", path: "/short-form" },
} as const;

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
  const workspace = WORKSPACE[defaultWorkspace(project.type)];
  const base = `/projects/${project.id}`;
  const dates = project.startDate || project.endDate ? [project.startDate, project.endDate].filter(Boolean).map((d) => formatDate(new Date(d + "T00:00:00Z"))).join(" to ") : null;

  return (
    <>
      <header className={styles.head}>
        <div>
          <h1>{project.title}</h1>
          <div className={styles.meta}>
            <span className={styles.status}>{projectStatusLabel(project.status)}</span>
            <span>{projectTypeLabel(project.type)}</span>
            {dates && <span>{dates}</span>}
          </div>
        </div>
        <div className={styles.headActions}>
          <Link href={base + workspace.path} className={styles.primary}>
            <PenLine size={16} strokeWidth={1.75} aria-hidden="true" />
            Open {workspace.label.toLowerCase()}
          </Link>
          <ActionMenu
            items={[
              { label: "Reports", href: `${base}/reports`, icon: <BarChart3 size={16} strokeWidth={1.75} aria-hidden="true" /> },
              { label: "Development", href: `${base}/development`, icon: <BookOpen size={16} strokeWidth={1.75} aria-hidden="true" /> },
              { label: "Project settings", href: `${base}/settings`, icon: <Settings size={16} strokeWidth={1.75} aria-hidden="true" /> },
            ]}
          />
        </div>
      </header>

      {project.archived && (
        <div style={{ marginBottom: "var(--space-5)" }}>
          <Banner tone="warning" action={<ArchiveButton projectId={project.id} archived />}>
            This project is archived and read-only.
          </Banner>
        </div>
      )}

      <ProductionWorkflow projectId={project.id} writingPath={workspace.path} />
      <ProgressStrip projectId={project.id} report={report} />

      <div className={styles.body}>
        <div className={styles.col}>
          <UpcomingShootDays projectId={project.id} sheets={sheets} startDate={project.startDate} endDate={project.endDate} />
          <MyTasks projectId={project.id} tasks={myTasks} />
        </div>
        <div className={styles.col}>
          <ProjectDetails project={project} workspaceLabel={workspace.label} />
          <ActivityTimeline activity={activity} />
        </div>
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
