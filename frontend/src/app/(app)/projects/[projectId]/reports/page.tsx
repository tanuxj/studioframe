import { Suspense } from "react";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { requireActiveOrganization } from "@/lib/backend/session";
import { AppError } from "@/server/errors";
import { getReport } from "@/lib/backend/budgetpost";
import { ReportView } from "@/modules/reports/ui/report-view";

export const metadata = { title: "Reports · StudioFrame" };

async function Content({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  await requireActiveOrganization();
  let report;
  try {
    report = await getReport(projectId);
  } catch (e) {
    if (e instanceof AppError && (e.code === "not_found" || e.code === "forbidden")) notFound();
    throw e;
  }
  return (
    <>
      <PageHeader title="Reports" description={report.projectTitle} />
      <ReportView projectId={projectId} report={report} />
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
