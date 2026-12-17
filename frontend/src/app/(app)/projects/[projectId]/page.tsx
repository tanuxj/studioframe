import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BarChart3, BookOpen, PenLine, Settings } from "lucide-react";
import { Banner } from "@/components/feedback/banner";
import { Skeleton } from "@/components/feedback/skeleton";
import { requireActiveOrganization } from "@/lib/backend/session";
import { AppError } from "@/server/errors";
import { getProject, listProjectActivity } from "@/lib/backend/projects";
import { getReport } from "@/lib/backend/budgetpost";
import { listCallSheets } from "@/lib/backend/callsheets";
import { listMyTasks } from "@/lib/backend/production";
import {
  defaultWorkspace,
  projectStatusLabel,
  projectTypeLabel,
} from "@/modules/projects/types";
import { ArchiveButton } from "@/modules/projects/ui/forms";
import { ActionMenu, OverviewReload } from "@/modules/projects/ui/action-menu";
import {
  MyTasks,
  ProgressStrip,
  ProjectDetails,
  UpcomingShootDays,
} from "@/modules/projects/ui/overview";
import { ActivityTimeline } from "@/modules/projects/ui/project-activity";
import { ProductionWorkflow } from "@/modules/projects/ui/production-workflow";
import styles from "@/modules/projects/ui/overview.module.css";

export const metadata = { title: "Project · StudioFrame" };

const WORKSPACE = {
  screenplay: { label: "Screenplay", path: "/screenplay" },
  "av-scripts": { label: "AV scripts", path: "/av-scripts" },
  "short-form": { label: "Short-form scripts", path: "/short-form" },
} as const;

async function optional<T>(request: Promise<T>) {
  try {
    return { data: await request, failed: false };
  } catch (error) {
    return {
      data: null,
      failed: !(error instanceof AppError && error.code === "forbidden"),
    };
  }
}

async function Overview({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = await params;
  await requireActiveOrganization();
  let project, activity;
  try {
    [project, activity] = await Promise.all([
      getProject(projectId),
      listProjectActivity(projectId),
    ]);
  } catch (e) {
    if (e instanceof AppError && e.code === "not_found") notFound();
    throw e;
  }
  // Each panel is optional: a role that cannot see a part of the project simply gets no data for it.
  const [report, sheets, myTasks] = await Promise.all([
    optional(getReport(projectId)),
    optional(listCallSheets(projectId).then((r) => r.sheets)),
    optional(
      listMyTasks().then((all) => all.filter((t) => t.projectId === projectId)),
    ),
  ]);
  const workspace = WORKSPACE[defaultWorkspace(project.type)];
  const base = `/projects/${project.id}`;

  return (
    <div className={styles.dashboard} data-testid="project-overview">
      <header className={styles.head}>
        <div className={styles.heading}>
          <div className={styles.headingLine}>
            <h1>{project.title}</h1>
            <span className={styles.status} data-status={project.status}>
              {projectStatusLabel(project.status)}
            </span>
            <span className={styles.projectType}>
              {projectTypeLabel(project.type)}
            </span>
          </div>
          {project.logline && (
            <p className={styles.logline} title={project.logline}>
              {project.logline}
            </p>
          )}
        </div>
        <div className={styles.headActions}>
          <Link href={base + workspace.path} className={styles.primary}>
            <PenLine size={16} strokeWidth={1.75} aria-hidden="true" />
            Open {workspace.label.toLowerCase()}
          </Link>
          <ActionMenu
            items={[
              {
                label: "Reports",
                href: `${base}/reports`,
                icon: (
                  <BarChart3 size={16} strokeWidth={1.75} aria-hidden="true" />
                ),
              },
              {
                label: "Development",
                href: `${base}/development`,
                icon: (
                  <BookOpen size={16} strokeWidth={1.75} aria-hidden="true" />
                ),
              },
              {
                label: "Project settings",
                href: `${base}/settings`,
                icon: (
                  <Settings size={16} strokeWidth={1.75} aria-hidden="true" />
                ),
              },
            ]}
          />
        </div>
      </header>

      {project.archived && (
        <div className={styles.archive}>
          <Banner
            tone="warning"
            action={<ArchiveButton projectId={project.id} archived />}
          >
            This project is archived and read-only.
          </Banner>
        </div>
      )}

      <ProductionWorkflow
        projectId={project.id}
        writingPath={workspace.path}
        status={project.status}
      />
      {(report.failed || sheets.failed || myTasks.failed) && (
        <div className={styles.unavailable} role="status">
          Some project updates could not be loaded.
          <OverviewReload />
        </div>
      )}
      <ProgressStrip projectId={project.id} report={report.data} />

      <div
        className={styles.body}
        data-main-empty={sheets.data === null && myTasks.data === null}
      >
        <div className={styles.col}>
          <UpcomingShootDays
            projectId={project.id}
            sheets={sheets.data}
            startDate={project.startDate}
            endDate={project.endDate}
            scheduledDays={report.data?.schedule?.shootDays}
            archived={project.archived}
          />
          <MyTasks projectId={project.id} tasks={myTasks.data} />
        </div>
        <aside className={styles.context} aria-label="Project context">
          <ProjectDetails project={project} workspaceLabel={workspace.label} />
          <ActivityTimeline
            activity={activity}
            now={new Date().toISOString()}
          />
        </aside>
      </div>
    </div>
  );
}

export default function ProjectOverviewPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  return (
    <Suspense fallback={<OverviewLoading />}>
      <Overview params={params} />
    </Suspense>
  );
}

function OverviewLoading() {
  return (
    <div
      className={`${styles.dashboard} ${styles.loading}`}
      role="status"
      aria-label="Loading project overview"
    >
      <div className={styles.loadingRow}>
        <Skeleton width="34%" height={32} />
        <Skeleton width={150} height={36} />
      </div>
      <Skeleton height={46} />
      <Skeleton height={98} />
      <div className={styles.loadingColumns}>
        <div>
          <Skeleton width="35%" />
          <Skeleton height={72} />
          <Skeleton width="25%" />
          <Skeleton height={90} />
        </div>
        <div>
          <Skeleton height={150} />
          <Skeleton height={180} />
        </div>
      </div>
    </div>
  );
}
