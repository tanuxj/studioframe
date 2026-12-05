import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireActiveOrganization } from "@/server/auth/active-org";
import { AppError } from "@/server/errors";
import { getProject } from "@/modules/projects/service";
import { getScript } from "@/modules/scripts/service";
import { validateScreenplay } from "@/modules/scripts/screenplay/model";
import { PageView, TitlePageView } from "@/modules/scripts/screenplay/ui/page-view";
import { PrintButton } from "@/modules/storyboards/ui/print-button";
import styles from "@/modules/scripts/screenplay/ui/print.module.css";

export const metadata = { title: "Print screenplay · StudioFrame" };

type Params = Promise<{ projectId: string; scriptId: string }>;
type Search = Promise<{ part?: string }>;

/**
 * The screenplay as it prints: US Letter, 1.5in left and 1in elsewhere, Courier Prime 12pt on 12pt lines (the same
 * classes as the editor, so the type matches). Page breaks come from the browser, so they match the editor's page
 * count only approximately. The title page prints on its own (?part=title) because a browser cannot restart its page
 * numbers after it, and a script's numbering starts at its first page of text.
 */
async function Sheet({ params, searchParams }: { params: Params; searchParams: Search }) {
  const { projectId, scriptId } = await params;
  const { part } = await searchParams;
  const { user, org } = await requireActiveOrganization();
  let project, script;
  try {
    [project, script] = await Promise.all([getProject(user.id, org.id, projectId), getScript(user.id, org.id, scriptId)]);
  } catch (e) {
    if (e instanceof AppError && (e.code === "not_found" || e.code === "forbidden")) notFound();
    throw e;
  }
  if (script.projectId !== project.id || script.kind !== "screenplay") notFound();
  const parsed = validateScreenplay(script.content);
  if (!parsed.ok) notFound();
  const doc = parsed.doc;
  const hasTitle = Object.values(doc.titlePage).some(Boolean);
  const titlePart = part === "title" && hasTitle;
  const base = `/projects/${projectId}/screenplay/${scriptId}`;

  return (
    <div className={styles.root}>
      {/* The page geometry and the running page number (the first script page is unnumbered, as is conventional). */}
      <style>{titlePart ? "@media print { @page { size: letter; margin: 1in 1in 1in 1.5in; } }" : `@media print { @page { size: letter; margin: 1in 1in 1in 1.5in; } @page :first { @top-right { content: none; } } @page { @top-right { content: counter(page) "."; font: 12pt "Courier Prime", "Courier New", monospace; } } }`}</style>
      <div className={styles.toolbar}>
        <PrintButton />
        {hasTitle && (titlePart ? <Link href={`${base}/print`}>Print the script</Link> : <Link href={`${base}/print?part=title`}>Print the title page</Link>)}
        <Link href={base}>Back to the script</Link>
        <span className={styles.note}>Choose “Save as PDF” as the printer to get a PDF file. Turn off headers and footers in the print dialog.</span>
      </div>
      {titlePart ? <TitlePageView doc={doc} className={`${styles.printSheet} ${styles.printTitle}`} /> : <PageView doc={doc} className={styles.printSheet} />}
    </div>
  );
}

export default function PrintPage({ params, searchParams }: { params: Params; searchParams: Search }) {
  return (
    <Suspense>
      <Sheet params={params} searchParams={searchParams} />
    </Suspense>
  );
}
