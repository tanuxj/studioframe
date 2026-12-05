import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { requireActiveOrganization } from "@/server/auth/active-org";
import { AppError } from "@/server/errors";
import { getProject } from "@/modules/projects/service";
import { getBreakdown } from "@/modules/breakdown/service";
import { REPORTS, departmentSections, elementRows, isReport, sceneSheets } from "@/modules/breakdown/reports";
import { PrintButton } from "@/modules/storyboards/ui/print-button";
import styles from "@/modules/breakdown/ui/breakdown.module.css";

export const metadata = { title: "Breakdown reports · StudioFrame" };

type Params = Promise<{ projectId: string; scriptId: string }>;
type Search = Promise<{ report?: string }>;

async function Reports({ params, searchParams }: { params: Params; searchParams: Search }) {
  const { projectId, scriptId } = await params;
  const { report: raw } = await searchParams;
  const report = isReport(raw) ? raw : "scenes";
  const { user, org } = await requireActiveOrganization();
  let project, view;
  try {
    [project, view] = await Promise.all([getProject(user.id, org.id, projectId), getBreakdown(user.id, org.id, projectId, scriptId)]);
  } catch (e) {
    if (e instanceof AppError && (e.code === "not_found" || e.code === "forbidden")) notFound();
    throw e;
  }
  const base = `/projects/${projectId}/breakdown/${scriptId}`;
  const info = REPORTS.find((r) => r.key === report)!;

  return (
    <div className={styles.reportPage}>
      <div className={styles.noPrint}>
        <PageHeader title="Breakdown reports" description={`${project.title} · ${view.scriptTitle}`} />
        <nav className={styles.tabs} aria-label="Reports">
          {REPORTS.map((r) => (
            <Link key={r.key} href={`${base}/reports?report=${r.key}`} className={styles.tab} aria-current={r.key === report ? "page" : undefined} aria-selected={r.key === report}>
              {r.label}
            </Link>
          ))}
        </nav>
        <div className={styles.row} style={{ marginBottom: "var(--space-4)" }}>
          <PrintButton />
          <a className={styles.csvLink} href={`/api/projects/${projectId}/scripts/${scriptId}/breakdown/export?report=${report}`} download>
            Download CSV
          </a>
          <Link href={base}>Back to the breakdown</Link>
          <span className={styles.muted}>Choose “Save as PDF” as the printer to get a PDF file.</span>
        </div>
      </div>

      <h2 className={styles.reportTitle}>{info.label}</h2>
      <p className={styles.muted}>
        {project.title} · {view.scriptTitle} · {info.description}
      </p>

      {report === "scenes" && <SceneSheets view={view} />}
      {report === "elements" && <ElementReport view={view} />}
      {report === "departments" && <DepartmentReport view={view} />}
      {report === "changes" && <Changes view={view} />}
    </div>
  );
}

type View = Awaited<ReturnType<typeof getBreakdown>>;

function SceneSheets({ view }: { view: View }) {
  const sheets = sceneSheets(view);
  if (sheets.length === 0) return <p className={styles.muted}>This screenplay has no scenes yet.</p>;
  return (
    <>
      {sheets.map((s) => (
        <section key={s.blockId} className={styles.sheet} data-testid="scene-sheet">
          <h2>
            {s.number}. {s.heading}
          </h2>
          <p className={styles.muted}>Status: {s.status}</p>
          {s.groups.length === 0 ? (
            <p className={styles.muted}>Nothing broken down for this scene.</p>
          ) : (
            <table className={styles.table}>
              <tbody>
                {s.groups.map((g) => (
                  <tr key={g.category}>
                    <th scope="row" className={styles.sheetCat}>
                      <span className={styles.swatch} style={{ background: g.color }} aria-hidden="true" /> {g.label}
                    </th>
                    <td>
                      {g.items.map((i) => (
                        <span key={i.name} className={styles.sheetItem}>
                          {i.name}
                          {i.quantity > 1 ? ` ×${i.quantity}` : ""}
                          {i.notes ? ` (${i.notes})` : ""}
                        </span>
                      ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {s.notes && <p className={styles.sheetNotes}>Notes: {s.notes}</p>}
        </section>
      ))}
    </>
  );
}

function ElementTable({ rows }: { rows: ReturnType<typeof elementRows> }) {
  return (
    <table className={styles.table}>
      <thead>
        <tr>
          <th scope="col">Element</th>
          <th scope="col">Category</th>
          <th scope="col">Department</th>
          <th scope="col">Status</th>
          <th scope="col">Scenes</th>
          <th scope="col">Qty</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.id} data-testid="report-row">
            <th scope="row">
              {r.name}
              {r.notes && <div className={styles.muted}>{r.notes}</div>}
            </th>
            <td>{r.categoryLabel}</td>
            <td>{r.department}</td>
            <td>{r.status}</td>
            <td>{r.scenes.length ? r.scenes.join(", ") : "—"}</td>
            <td>{r.quantity}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function ElementReport({ view }: { view: View }) {
  const rows = elementRows(view);
  if (rows.length === 0) return <p className={styles.muted}>No elements yet.</p>;
  return <ElementTable rows={[...rows].sort((a, b) => a.categoryLabel.localeCompare(b.categoryLabel) || a.name.localeCompare(b.name))} />;
}

function DepartmentReport({ view }: { view: View }) {
  const sections = departmentSections(view);
  if (sections.length === 0) return <p className={styles.muted}>No elements yet.</p>;
  return (
    <>
      {sections.map((d) => (
        <section key={d.department} className={styles.sheet} data-testid="dept-section">
          <h2>
            {d.department} <span className={styles.muted}>· {d.confirmed} of {d.total} confirmed</span>
          </h2>
          <ElementTable rows={d.rows} />
        </section>
      ))}
    </>
  );
}

function Changes({ view }: { view: View }) {
  const { changed, orphaned } = view.impact;
  if (changed.length + orphaned.length === 0) return <p className={styles.muted}>The script and the breakdown agree: no scene headings changed and no scenes were removed.</p>;
  return (
    <table className={styles.table}>
      <thead>
        <tr>
          <th scope="col">Change</th>
          <th scope="col">Scene</th>
          <th scope="col">Now reads</th>
          <th scope="col">Items</th>
        </tr>
      </thead>
      <tbody>
        {changed.map((c) => (
          <tr key={c.sceneBlockId}>
            <td>Heading changed</td>
            <td>{c.was}</td>
            <td>{c.now}</td>
            <td>{c.itemCount}</td>
          </tr>
        ))}
        {orphaned.map((o) => (
          <tr key={o.sceneBlockId}>
            <td>Scene removed</td>
            <td>{o.sceneHeading}</td>
            <td>—</td>
            <td>{o.itemCount}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default function ReportsPage({ params, searchParams }: { params: Params; searchParams: Search }) {
  return (
    <Suspense>
      <Reports params={params} searchParams={searchParams} />
    </Suspense>
  );
}
