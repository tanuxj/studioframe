import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { EmptyState } from "@/components/feedback/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { Table, THead, TBody, TR, TH, TD } from "@/components/tables/table";
import { requireActiveOrganization } from "@/lib/backend/session";
import { AppError } from "@/server/errors";
import { getProject } from "@/lib/backend/projects";
import { listCallSheets } from "@/lib/backend/callsheets";
import { listSchedules, getSchedule } from "@/lib/backend/schedule";
import { clock } from "@/modules/callsheets/model";
import { GenerateForm, type DayOption } from "@/modules/callsheets/ui/call-sheet-parts";
import styles from "@/modules/callsheets/ui/callsheet.module.css";

export const metadata = { title: "Call Sheets · StudioFrame" };

async function Content({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  await requireActiveOrganization();
  let project, data;
  const options: DayOption[] = [];
  try {
    [project, data] = await Promise.all([getProject(projectId), listCallSheets(projectId)]);
    if (data.canEdit && !project.archived) {
      const used = new Set(data.sheets.map((s) => s.dayId).filter((x): x is string => !!x));
      for (const s of (await listSchedules(projectId)).slice(0, 5)) {
        const full = await getSchedule(projectId, s.id);
        for (const d of full.days.filter((x) => x.kind === "shoot")) options.push({ scheduleId: s.id, scheduleTitle: s.title, dayId: d.id, label: `${d.label}${d.date ? ` · ${d.date}` : ""}`, hasSheet: used.has(d.id) });
      }
    }
  } catch (e) {
    if (e instanceof AppError && (e.code === "not_found" || e.code === "forbidden")) notFound();
    throw e;
  }
  return (
    <>
      <PageHeader title="Call Sheets" description={project.title} />
      {data.canEdit && !project.archived && (
        <div style={{ marginBottom: "var(--space-5)" }}>
          <GenerateForm projectId={projectId} options={options} />
        </div>
      )}
      {data.sheets.length === 0 ? (
        <EmptyState title="No call sheets yet" description={data.canEdit ? "Generate one from a shooting day. It fills in the scenes, times, cast and locations for you." : "Nothing has been published yet."} />
      ) : (
        <Table caption="Call sheets">
          <THead>
            <TR>
              <TH>Day</TH>
              <TH>Date</TH>
              <TH>General call</TH>
              <TH>Status</TH>
              <TH>Confirmed</TH>
            </TR>
          </THead>
          <TBody>
            {data.sheets.map((s) => {
              const total = s.counts.sent + s.counts.viewed + s.counts.acknowledged;
              return (
                <TR key={s.id}>
                  <TD>
                    <Link href={`/projects/${projectId}/call-sheets/${s.id}`}>
                      <strong>{s.title}</strong>
                    </Link>
                  </TD>
                  <TD>{s.shootDate ?? "—"}</TD>
                  <TD>{clock(s.generalCall)}</TD>
                  <TD>
                    <span className={`${styles.pill} ${s.status === "published" ? styles.ok : styles.grey}`}>{s.status === "published" ? "Published" : "Draft"}</span>{" "}
                    {s.outdated && <span className={`${styles.pill} ${styles.warn}`}>Schedule changed</span>}
                  </TD>
                  <TD>{total ? `${s.counts.acknowledged} of ${total}` : "—"}</TD>
                </TR>
              );
            })}
          </TBody>
        </Table>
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
