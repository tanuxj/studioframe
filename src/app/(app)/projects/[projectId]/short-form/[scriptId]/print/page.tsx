import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireActiveOrganization } from "@/server/auth/active-org";
import { AppError } from "@/server/errors";
import { getProject } from "@/modules/projects/service";
import { getScript } from "@/modules/scripts/service";
import { beatSeconds, formatDuration, platformLabel, sectionLabel, startTimes, timing, validateShortForm } from "@/modules/scripts/short-form/model";
import { PrintButton } from "@/modules/storyboards/ui/print-button";
import styles from "@/modules/scripts/short-form/ui/short-form.module.css";

export const metadata = { title: "Print short-form script · StudioFrame" };

type Params = Promise<{ projectId: string; scriptId: string }>;
type Search = Promise<{ view?: string }>;

/**
 * Two printable sheets of one script. "creator" is the one-pager for the person on camera: what to say, what to show, how long.
 * "production" adds everything the team needs: notes, music, disclosure and the post details.
 */
async function Sheet({ params, searchParams }: { params: Params; searchParams: Search }) {
  const { projectId, scriptId } = await params;
  const { view: raw } = await searchParams;
  const view = raw === "production" ? "production" : "creator";
  const { user, org } = await requireActiveOrganization();
  let project, script;
  try {
    [project, script] = await Promise.all([getProject(user.id, org.id, projectId), getScript(user.id, org.id, scriptId)]);
  } catch (e) {
    if (e instanceof AppError && (e.code === "not_found" || e.code === "forbidden")) notFound();
    throw e;
  }
  if (script.projectId !== project.id || script.kind !== "short_form") notFound();
  const parsed = validateShortForm(script.content);
  if (!parsed.ok) notFound();
  const { meta, beats } = parsed.doc;
  const t = timing(beats);
  const starts = startTimes(beats);
  const base = `/projects/${projectId}/short-form/${scriptId}`;
  const production = view === "production";
  const facts: [string, string | undefined][] = [
    ["Platform", `${platformLabel(meta.platform)} · ${meta.aspect}`],
    ["Length", `${formatDuration(t.total)}${meta.targetSeconds ? ` (target ${formatDuration(meta.targetSeconds)})` : ""}`],
    ["On camera", meta.creator],
    ["Product and offer", meta.product],
    ["Disclosure", meta.disclosure],
    ...(production ? ([["Music and audio", meta.music], ["Caption", meta.caption], ["Hashtags", meta.hashtags], ["Posting notes", meta.postingNotes]] as [string, string | undefined][]) : []),
  ];

  return (
    <div className={styles.sheet} data-view={view}>
      <div className={styles.noPrint}>
        <PrintButton />
        <Link href={`${base}/print?view=${production ? "creator" : "production"}`}>{production ? "Creator one-pager" : "Production sheet"}</Link>
        <Link href={base}>Back to the script</Link>
        <span style={{ color: "var(--color-text-muted)" }}>Choose “Save as PDF” as the printer to get a PDF file.</span>
      </div>
      <h1 style={{ marginBottom: 0 }}>{script.title}</h1>
      <p style={{ color: "var(--color-text-muted)", marginTop: 4 }}>
        {project.title} · {production ? "Production sheet" : "Creator one-pager"}
      </p>
      <dl className={styles.sheetMeta}>
        {facts
          .filter(([, v]) => v)
          .map(([k, v]) => (
            <div key={k} style={{ display: "contents" }}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
      </dl>
      <table className={styles.sheetTable} data-testid="sheet-table">
        <thead>
          <tr>
            <th scope="col">Time</th>
            <th scope="col">Say</th>
            <th scope="col">Show</th>
            <th scope="col">On-screen text</th>
            {production && <th scope="col">Notes</th>}
          </tr>
        </thead>
        <tbody>
          {beats.map((b, i) => {
            const d = beatSeconds(b).seconds;
            return (
              <tr key={b.id}>
                <td>
                  {formatDuration(starts[i])}
                  {d ? `–${formatDuration(starts[i] + d)}` : ""}
                  <br />
                  <span className={styles.tag}>{sectionLabel(b.section)}</span>
                </td>
                <td>{b.spoken}</td>
                <td>{b.visual}</td>
                <td>{b.onScreen}</td>
                {production && <td>{b.notes}</td>}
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
