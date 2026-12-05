import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireActiveOrganization } from "@/server/auth/active-org";
import { AppError } from "@/server/errors";
import { getProject } from "@/modules/projects/service";
import { getScript } from "@/modules/scripts/service";
import { formatDuration, rowSeconds, totalSeconds, validateAv } from "@/modules/scripts/av/model";
import { PrintButton } from "@/modules/storyboards/ui/print-button";
import styles from "@/modules/scripts/short-form/ui/short-form.module.css";

export const metadata = { title: "Print AV script · StudioFrame" };

type Params = Promise<{ projectId: string; scriptId: string }>;
type Search = Promise<{ view?: string }>;
const VIEWS = { full: "Full script", vo: "Voice-over only", video: "Video only" } as const;
type View = keyof typeof VIEWS;

/** The two-column script for clients and crew. "vo" is the talent view: only what is heard, with the timings. */
async function Sheet({ params, searchParams }: { params: Params; searchParams: Search }) {
  const { projectId, scriptId } = await params;
  const { view: raw } = await searchParams;
  const view: View = raw === "vo" || raw === "video" ? raw : "full";
  const { user, org } = await requireActiveOrganization();
  let project, script;
  try {
    [project, script] = await Promise.all([getProject(user.id, org.id, projectId), getScript(user.id, org.id, scriptId)]);
  } catch (e) {
    if (e instanceof AppError && (e.code === "not_found" || e.code === "forbidden")) notFound();
    throw e;
  }
  if (script.projectId !== project.id || script.kind !== "av") notFound();
  const parsed = validateAv(script.content);
  if (!parsed.ok) notFound();
  const { meta, rows } = parsed.doc;
  const total = totalSeconds(rows);
  const base = `/projects/${projectId}/av-scripts/${scriptId}`;
  const starts = rows.map((_, i) => rows.slice(0, i).reduce((n, r) => n + rowSeconds(r).seconds, 0));
  const shown = view === "vo" ? rows.filter((r) => r.audio.trim()) : rows;

  return (
    <div className={styles.sheet} data-view={view}>
      <div className={styles.noPrint}>
        <PrintButton />
        {(Object.keys(VIEWS) as View[])
          .filter((v) => v !== view)
          .map((v) => (
            <Link key={v} href={`${base}/print?view=${v}`}>
              {VIEWS[v]}
            </Link>
          ))}
        <Link href={base}>Back to the script</Link>
        <span style={{ color: "var(--color-text-muted)" }}>Choose “Save as PDF” as the printer to get a PDF file.</span>
      </div>
      <h1 style={{ marginBottom: 0 }}>{script.title}</h1>
      <p style={{ color: "var(--color-text-muted)", marginTop: 4 }}>
        {project.title} · {VIEWS[view]}
      </p>
      <dl className={styles.sheetMeta}>
        {meta.client && (
          <div style={{ display: "contents" }}>
            <dt>Client</dt>
            <dd>{meta.client}</dd>
          </div>
        )}
        <div style={{ display: "contents" }}>
          <dt>Length</dt>
          <dd>
            {formatDuration(total)}
            {meta.targetSeconds ? ` (target ${formatDuration(meta.targetSeconds)})` : ""}
          </dd>
        </div>
      </dl>
      <table className={styles.sheetTable} data-testid="sheet-table">
        <thead>
          <tr>
            <th scope="col">Time</th>
            {view !== "vo" && <th scope="col">Video</th>}
            {view !== "video" && <th scope="col">Audio</th>}
          </tr>
        </thead>
        <tbody>
          {shown.map((r) => {
            const i = rows.indexOf(r);
            const d = rowSeconds(r).seconds;
            return (
              <tr key={r.id}>
                <td>
                  {formatDuration(starts[i])}
                  {d ? `–${formatDuration(starts[i] + d)}` : ""}
                </td>
                {view !== "vo" && <td>{r.video}</td>}
                {view !== "video" && <td>{r.audio}</td>}
              </tr>
            );
          })}
        </tbody>
      </table>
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
