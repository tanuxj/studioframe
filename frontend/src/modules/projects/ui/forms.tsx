"use client";

import { useActionState, useState } from "react";
import { Banner } from "@/components/feedback/banner";
import { Dialog } from "@/components/dialogs/dialog";
import { Field, Input, Select, Textarea } from "@/components/forms/field";
import { Button } from "@/components/ui/button";
import type { FormState } from "@/modules/auth/actions";
import { UploadField } from "@/modules/media/ui/upload-field";
import { archiveProjectAction, createProjectAction, deleteProjectAction, restoreProjectAction, setCoverAction, updateProjectAction } from "../actions";
import { PROJECT_STATUSES, PROJECT_TYPES } from "@/modules/projects/types";
import type { ProjectView } from "@/modules/projects/service";
import styles from "./projects.module.css";

type Action = (prev: FormState, form: FormData) => Promise<FormState>;
const useForm = (action: Action) => useActionState(action, undefined as FormState);

function Message({ state }: { state: FormState }) {
  if (state?.notice) return <Banner tone="success">{state.notice}</Banner>;
  if (state?.error && !Object.keys(state.fields ?? {}).length) return <Banner tone="error">{state.error}</Banner>;
  return null;
}

const v = (state: FormState, project: ProjectView | undefined, key: keyof ProjectView, fallback = "") => state?.values?.[key] ?? ((project?.[key] as string | null | undefined) ?? fallback);

/** Create and edit share one form so the two can never drift apart. */
export function ProjectForm({ project }: { project?: ProjectView }) {
  const [state, action, pending] = useForm(project ? updateProjectAction : createProjectAction);
  const f = state?.fields ?? {};
  return (
    <form action={action} className={styles.form} noValidate>
      {project && <input type="hidden" name="projectId" value={project.id} />}
      <Message state={state} />
      <Field label="Title" error={f.title}>
        <Input name="title" defaultValue={v(state, project, "title")} placeholder="Midnight Run" required autoFocus={!project} />
      </Field>
      <div className={styles.grid2}>
        <Field label="Type" error={f.type} hint={project ? undefined : "Sets the default writing workspace. You can add any script format later."}>
          <Select name="type" defaultValue={v(state, project, "type", "short_film")}>
            {PROJECT_TYPES.map((t) => (
              <option key={t.key} value={t.key}>
                {t.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Status" error={f.status}>
          <Select name="status" defaultValue={v(state, project, "status", "development")}>
            {PROJECT_STATUSES.map((s) => (
              <option key={s.key} value={s.key}>
                {s.label}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <Field label="Logline" error={f.logline} hint="One or two sentences. Up to 280 characters.">
        <Textarea name="logline" rows={2} defaultValue={v(state, project, "logline")} />
      </Field>
      <Field label="Synopsis" error={f.synopsis}>
        <Textarea name="synopsis" rows={5} defaultValue={v(state, project, "synopsis")} />
      </Field>
      <div className={styles.grid2}>
        <Field label="Genre" error={f.genre}>
          <Input name="genre" defaultValue={v(state, project, "genre")} />
        </Field>
        <Field label="Format" error={f.format} hint="For example 35mm, 4K digital, 9:16 vertical.">
          <Input name="format" defaultValue={v(state, project, "format")} />
        </Field>
        <Field label="Production company" error={f.productionCompany}>
          <Input name="productionCompany" defaultValue={v(state, project, "productionCompany")} />
        </Field>
        <Field label="Client or brand" error={f.clientBrand}>
          <Input name="clientBrand" defaultValue={v(state, project, "clientBrand")} />
        </Field>
        <Field label="Platform" error={f.platform} hint="Where it will run: cinema, broadcast, YouTube, TikTok.">
          <Input name="platform" defaultValue={v(state, project, "platform")} />
        </Field>
        <span />
        <Field label="Start date" error={f.startDate}>
          <Input name="startDate" type="date" defaultValue={v(state, project, "startDate")} />
        </Field>
        <Field label="End date" error={f.endDate}>
          <Input name="endDate" type="date" defaultValue={v(state, project, "endDate")} />
        </Field>
      </div>
      <div className={styles.actions}>
        <Button type="submit" variant="primary" loading={pending}>
          {project ? "Save changes" : "Create project"}
        </Button>
      </div>
    </form>
  );
}

export function CoverEditor({ projectId, coverAssetId, canEdit }: { projectId: string; coverAssetId: string | null; canEdit: boolean }) {
  const [cover, setCover] = useState(coverAssetId);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function apply(assetId: string | null) {
    setBusy(true);
    setError(null);
    const r = await setCoverAction(projectId, assetId);
    setBusy(false);
    if (r.error) setError(r.error);
    else setCover(assetId);
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)", alignItems: "flex-start" }}>
      {cover ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img className={styles.coverPreview} src={`/api/media/${cover}/download`} alt="Project cover" />
      ) : (
        <p className={styles.muted}>No cover image yet.</p>
      )}
      {error && <Banner tone="error">{error}</Banner>}
      {canEdit && (
        <div className={styles.actions}>
          <UploadField purpose="project_cover" label={cover ? "Replace cover" : "Upload cover"} onUploaded={(a) => apply(a.id)} />
          {cover && (
            <Button variant="ghost" loading={busy} onClick={() => apply(null)}>
              Remove cover
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

export function ArchiveButton({ projectId, archived }: { projectId: string; archived: boolean }) {
  const [state, action, pending] = useForm(archived ? restoreProjectAction : archiveProjectAction);
  return (
    <form action={action} className={styles.actions}>
      <input type="hidden" name="projectId" value={projectId} />
      <Button type="submit" loading={pending}>
        {archived ? "Restore project" : "Archive project"}
      </Button>
      {state?.error && <Banner tone="error">{state.error}</Banner>}
    </form>
  );
}

export function DeleteProjectButton({ projectId, title }: { projectId: string; title: string }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useForm(deleteProjectAction);
  return (
    <>
      <Button variant="danger" onClick={() => setOpen(true)}>
        Delete project
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={`Delete ${title}?`}
        actions={
          <form id="delete-project-form" action={action} className={styles.actions}>
            <input type="hidden" name="projectId" value={projectId} />
            <Button onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" variant="danger" loading={pending}>
              Delete forever
            </Button>
          </form>
        }
      >
        <p>This permanently removes the project and its cover. It cannot be undone. Type the project title to confirm.</p>
        <Field label="Project title" error={state?.fields?.confirm}>
          <Input name="confirm" form="delete-project-form" autoComplete="off" />
        </Field>
        {state?.error && !state.fields && <Banner tone="error">{state.error}</Banner>}
      </Dialog>
    </>
  );
}
