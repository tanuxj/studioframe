"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ChevronDown,
  Clapperboard,
  FileText,
  SlidersHorizontal,
} from "lucide-react";
import layout from "./project-form.module.css";
import { Banner } from "@/components/feedback/banner";
import { Dialog } from "@/components/dialogs/dialog";
import { Field, Input, Select, Textarea } from "@/components/forms/field";
import { Button } from "@/components/ui/button";
import type { FormState } from "@/modules/auth/actions";
import { UploadField } from "@/modules/media/ui/upload-field";
import {
  archiveProjectAction,
  createProjectAction,
  deleteProjectAction,
  restoreProjectAction,
  setCoverAction,
  updateProjectAction,
} from "../actions";
import {
  PROJECT_STATUSES,
  PROJECT_TYPES,
  defaultWorkspace,
} from "@/modules/projects/types";
import type { ProjectView } from "@/modules/projects/service";
import styles from "./projects.module.css";

type Action = (prev: FormState, form: FormData) => Promise<FormState>;
const useForm = (action: Action) =>
  useActionState(action, undefined as FormState);

function Message({ state }: { state: FormState }) {
  if (state?.notice) return <Banner tone="success">{state.notice}</Banner>;
  if (state?.error && !Object.keys(state.fields ?? {}).length)
    return <Banner tone="error">{state.error}</Banner>;
  return null;
}

const v = (
  state: FormState,
  project: ProjectView | undefined,
  key: keyof ProjectView,
  fallback = "",
) =>
  state?.values?.[key] ??
  (project?.[key] as string | null | undefined) ??
  fallback;

/** Both layouts use the same fields, actions and validation. */
export function ProjectForm({ project }: { project?: ProjectView }) {
  const [state, action, pending] = useForm(
    project ? updateProjectAction : createProjectAction,
  );
  const [selectedType, setSelectedType] = useState<string>(
    project?.type ?? "short_film",
  );
  const [selectedStatus, setSelectedStatus] = useState<string>(
    project?.status ?? "development",
  );
  const [showProduction, setShowProduction] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const f = state?.fields ?? {};
  const creating = !project;
  const productionExpanded =
    showProduction ||
    [
      "genre",
      "format",
      "productionCompany",
      "clientBrand",
      "platform",
      "startDate",
      "endDate",
    ].some((key) => !!f[key]);
  useEffect(() => {
    if (state?.fields && Object.keys(state.fields).length)
      form.current
        ?.querySelector<HTMLElement>('[aria-invalid="true"]')
        ?.focus();
  }, [state]);
  const workspace = {
    screenplay: "Screenplay",
    "av-scripts": "AV scripts",
    "short-form": "Short-form scripts",
  }[defaultWorkspace(selectedType)];
  const title = (
    <Field label="Title" error={f.title}>
      <Input
        name="title"
        defaultValue={v(state, project, "title")}
        placeholder="e.g. Midnight Run"
        required
        maxLength={120}
        autoFocus={creating}
      />
    </Field>
  );
  const typeAndStatus = (
    <>
      <Field
        label="Type"
        error={f.type}
        hint={creating ? `Writing workspace: ${workspace}` : undefined}
      >
        <Select
          name="type"
          value={selectedType}
          onChange={(e) => setSelectedType(e.target.value)}
        >
          {PROJECT_TYPES.map((type) => (
            <option key={type.key} value={type.key}>
              {type.label}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Status" error={f.status}>
        <Select
          name="status"
          value={selectedStatus}
          onChange={(e) => setSelectedStatus(e.target.value)}
        >
          {PROJECT_STATUSES.map((status) => (
            <option key={status.key} value={status.key}>
              {status.label}
            </option>
          ))}
        </Select>
      </Field>
    </>
  );
  const logline = (
    <Field
      label="Logline"
      error={f.logline}
      hint="The story in a sentence or two. Optional."
    >
      <Textarea
        name="logline"
        rows={3}
        maxLength={280}
        placeholder="What is your story about?"
        defaultValue={v(state, project, "logline")}
      />
    </Field>
  );
  const synopsis = (
    <Field label="Synopsis" error={f.synopsis}>
      <Textarea
        name="synopsis"
        rows={5}
        maxLength={4000}
        placeholder="A little more about the story..."
        defaultValue={v(state, project, "synopsis")}
      />
    </Field>
  );
  const metadata = (
    <>
      <Field label="Genre" error={f.genre}>
        <Input
          name="genre"
          maxLength={80}
          defaultValue={v(state, project, "genre")}
          placeholder={creating ? "Drama, documentary..." : undefined}
        />
      </Field>
      <Field label="Format" error={f.format}>
        <Input
          name="format"
          maxLength={80}
          defaultValue={v(state, project, "format")}
          placeholder={creating ? "4K digital, 35mm..." : undefined}
        />
      </Field>
      <Field label="Production company" error={f.productionCompany}>
        <Input
          name="productionCompany"
          maxLength={120}
          defaultValue={v(state, project, "productionCompany")}
        />
      </Field>
      <Field label="Client or brand" error={f.clientBrand}>
        <Input
          name="clientBrand"
          maxLength={120}
          defaultValue={v(state, project, "clientBrand")}
        />
      </Field>
      <div className={creating ? layout.wide : undefined}>
        <Field label="Platform" error={f.platform}>
          <Input
            name="platform"
            maxLength={120}
            defaultValue={v(state, project, "platform")}
            placeholder={creating ? "Cinema, YouTube, TikTok..." : undefined}
          />
        </Field>
      </div>
      {!creating && <span />}
      <Field label="Start date" error={f.startDate}>
        <Input
          name="startDate"
          type="date"
          defaultValue={v(state, project, "startDate")}
        />
      </Field>
      <Field label="End date" error={f.endDate}>
        <Input
          name="endDate"
          type="date"
          defaultValue={v(state, project, "endDate")}
        />
      </Field>
    </>
  );
  // Keep the draft when a server action returns validation errors.
  return (
    <form
      ref={form}
      action={action}
      onReset={(event) => event.preventDefault()}
      className={creating ? layout.form : styles.form}
      noValidate
      data-testid={creating ? "create-project-form" : "edit-project-form"}
    >
      {project && <input type="hidden" name="projectId" value={project.id} />}
      <Message state={state} />
      {creating ? (
        <>
          <fieldset disabled={pending} className={layout.fields}>
            <legend className={layout.srOnly}>New project details</legend>
            <div className={layout.columns}>
              <section
                className={layout.basics}
                aria-labelledby="project-basics"
              >
                <h2 id="project-basics">
                  <Clapperboard size={16} strokeWidth={1.6} />
                  Project basics
                </h2>
                {title}
                <div className={layout.pair}>{typeAndStatus}</div>
                {logline}
                <details
                  className={layout.synopsis}
                  open={!!f.synopsis || !!v(state, project, "synopsis")}
                >
                  <summary>
                    <FileText size={14} />
                    Add a synopsis<span>Optional</span>
                  </summary>
                  <div>{synopsis}</div>
                </details>
              </section>
              <section
                className={layout.production}
                aria-labelledby="project-production"
              >
                <h2 id="project-production">
                  <SlidersHorizontal size={15} strokeWidth={1.6} />
                  Production details<span>Optional</span>
                  <button
                    type="button"
                    className={layout.productionToggle}
                    aria-expanded={productionExpanded}
                    aria-controls="production-fields"
                    aria-label={`${productionExpanded ? "Hide" : "Show"} production details`}
                    onClick={() => setShowProduction((shown) => !shown)}
                  >
                    <ChevronDown size={15} />
                  </button>
                </h2>
                <div
                  id="production-fields"
                  className={`${layout.pair} ${layout.productionFields}`}
                  data-expanded={productionExpanded}
                >
                  {metadata}
                </div>
              </section>
            </div>
          </fieldset>
          <footer className={layout.footer}>
            <p
              role={state?.error && Object.keys(f).length ? "alert" : undefined}
              className={
                state?.error && Object.keys(f).length ? layout.error : undefined
              }
            >
              {state?.error && Object.keys(f).length
                ? "Check the highlighted fields."
                : "Only a title is required. You can add the rest later."}
            </p>
            <div>
              <Link
                href="/projects"
                className={layout.cancel}
                aria-disabled={pending || undefined}
                tabIndex={pending ? -1 : undefined}
                onClick={(e) => {
                  if (pending) e.preventDefault();
                }}
              >
                Cancel
              </Link>
              <Button type="submit" variant="primary" loading={pending}>
                Create project
                <ArrowRight size={14} aria-hidden="true" />
              </Button>
            </div>
          </footer>
        </>
      ) : (
        <>
          {title}
          <div className={styles.grid2}>{typeAndStatus}</div>
          {logline}
          {synopsis}
          <div className={styles.grid2}>{metadata}</div>
          <div className={styles.actions}>
            <Button type="submit" variant="primary" loading={pending}>
              Save changes
            </Button>
          </div>
        </>
      )}
    </form>
  );
}

export function CoverEditor({
  projectId,
  coverAssetId,
  canEdit,
}: {
  projectId: string;
  coverAssetId: string | null;
  canEdit: boolean;
}) {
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
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "var(--space-3)",
        alignItems: "flex-start",
      }}
    >
      {cover ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          className={styles.coverPreview}
          src={`/api/media/${cover}/download`}
          alt="Project cover"
        />
      ) : (
        <p className={styles.muted}>No cover image yet.</p>
      )}
      {error && <Banner tone="error">{error}</Banner>}
      {canEdit && (
        <div className={styles.actions}>
          <UploadField
            purpose="project_cover"
            label={cover ? "Replace cover" : "Upload cover"}
            onUploaded={(a) => apply(a.id)}
          />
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

export function ArchiveButton({
  projectId,
  archived,
}: {
  projectId: string;
  archived: boolean;
}) {
  const [state, action, pending] = useForm(
    archived ? restoreProjectAction : archiveProjectAction,
  );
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

export function DeleteProjectButton({
  projectId,
  title,
}: {
  projectId: string;
  title: string;
}) {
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
          <form
            id="delete-project-form"
            action={action}
            className={styles.actions}
          >
            <input type="hidden" name="projectId" value={projectId} />
            <Button onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" variant="danger" loading={pending}>
              Delete forever
            </Button>
          </form>
        }
      >
        <p>
          This permanently removes the project and its cover. It cannot be
          undone. Type the project title to confirm.
        </p>
        <Field label="Project title" error={state?.fields?.confirm}>
          <Input name="confirm" form="delete-project-form" autoComplete="off" />
        </Field>
        {state?.error && !state.fields && (
          <Banner tone="error">{state.error}</Banner>
        )}
      </Dialog>
    </>
  );
}
