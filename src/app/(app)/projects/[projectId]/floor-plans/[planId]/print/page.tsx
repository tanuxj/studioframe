import { Suspense } from "react";
import { notFound } from "next/navigation";
import { requireActiveOrganization } from "@/server/auth/active-org";
import { AppError } from "@/server/errors";
import { getProject } from "@/modules/projects/service";
import { getFloorPlan } from "@/modules/floorplans/service";
import { planToSvg } from "@/modules/floorplans/model";
import { PrintButton } from "@/modules/storyboards/ui/print-button";
import styles from "@/modules/floorplans/ui/floorplan.module.css";

export const metadata = { title: "Print floor plan · StudioFrame" };

async function Print({ params }: { params: Promise<{ projectId: string; planId: string }> }) {
  const { projectId, planId } = await params;
  const { user, org } = await requireActiveOrganization();
  let project, plan;
  try {
    [project, plan] = await Promise.all([getProject(user.id, org.id, projectId), getFloorPlan(user.id, org.id, projectId, planId)]);
  } catch (e) {
    if (e instanceof AppError && (e.code === "not_found" || e.code === "forbidden")) notFound();
    throw e;
  }
  const cameras = plan.doc.elements.filter((e) => e.type === "camera");
  const lights = plan.doc.elements.filter((e) => e.type === "light");
  return (
    <div className={styles.printPage}>
      <div className={styles.noPrint}>
        <PrintButton />
        <span className={styles.muted}>Choose “Save as PDF” as the printer to get a PDF file.</span>
      </div>
      <h1>{plan.title}</h1>
      <p className={styles.muted}>
        {project.title} · 1 square = 1 metre · {cameras.length} camera{cameras.length === 1 ? "" : "s"} · {lights.length} light{lights.length === 1 ? "" : "s"}
      </p>
      {/* The markup comes from our own serializer: validated numbers, palette colours and escaped text only. */}
      <div dangerouslySetInnerHTML={{ __html: planToSvg(plan.doc) }} />
    </div>
  );
}

export default function PrintPage({ params }: { params: Promise<{ projectId: string; planId: string }> }) {
  return (
    <Suspense>
      <Print params={params} />
    </Suspense>
  );
}
