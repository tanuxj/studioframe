"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { EmptyState } from "@/components/feedback/empty-state";
import { Banner } from "@/components/feedback/banner";
import { Dialog } from "@/components/dialogs/dialog";
import { Field, Input, Select } from "@/components/forms/field";
import { Table, THead, TBody, TR, TH, TD } from "@/components/tables/table";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api-client";
import { formatDate } from "@/lib/formatters/date";
import { UploadField } from "@/modules/media/ui/upload-field";
import type { FileView, ShareView } from "@/modules/files/service";
import { EntityDialog, type FieldDef, type Values } from "./entity-dialog";
import styles from "./production.module.css";

type Kind = "document" | "media";
const DOC_CATEGORIES = ["contract", "release", "permit", "insurance", "script", "budget", "other"];
const MEDIA_CATEGORIES = ["reference", "location", "cast", "wardrobe", "set", "other"];
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const size = (n: number) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const href = (f: FileView) => `/api/projects/${f.projectId}/files/${f.id}/download`;

function fieldsFor(kind: Kind, canRestrict: boolean): FieldDef[] {
  return [
    { name: "title", label: "Title", required: true, maxLength: 160 },
    { name: "category", label: "Category", type: "select", options: (kind === "document" ? DOC_CATEGORIES : MEDIA_CATEGORIES).map((c) => ({ value: c, label: cap(c) })), pair: true },
    ...(canRestrict ? [{ name: "visibility", label: "Who can see it", type: "select" as const, options: [{ value: "team", label: "Everyone on the team" }, { value: "managers", label: "Managers only" }], pair: true }] : []),
    { name: "tags", label: "Tags", hint: "Separate with commas. Up to 10.", maxLength: 300 },
  ];
}

/** Read-only grid or table of files, shared by the project pages and the organization library. */
export function FileList({ files, kind, showProject, onEdit, onRemove, onShare }: { files: FileView[]; kind: Kind | "all"; showProject?: boolean; onEdit?: (f: FileView) => void; onRemove?: (f: FileView) => void; onShare?: (f: FileView) => void }) {
  const media = files.filter((f) => f.kind === "media");
  const docs = files.filter((f) => f.kind === "document");
  const actions = (f: FileView) =>
    f.canManage && (onEdit || onRemove || onShare) ? (
      <div className={styles.actions}>
        {onShare && f.visibility === "team" && (
          <button className={styles.link} onClick={() => onShare(f)}>
            Share
          </button>
        )}
        {onEdit && (
          <button className={styles.link} onClick={() => onEdit(f)}>
            Edit
          </button>
        )}
        {onRemove && (
          <button className={`${styles.link} ${styles.danger}`} onClick={() => onRemove(f)}>
            Remove
          </button>
        )}
      </div>
    ) : null;
  return (
    <>
      {(kind === "media" || kind === "all") && media.length > 0 && (
        <>
          {kind === "all" && <h2 className={styles.group}>Media</h2>}
          <ul className={styles.thumbs}>
            {media.map((f) => (
              <li key={f.id} className={styles.thumb}>
                <a className={styles.pic} href={href(f)} target="_blank" rel="noreferrer" aria-label={`Open ${f.title}`}>
                  {f.contentType.startsWith("image/") ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={href(f)} alt="" loading="lazy" />
                  ) : (
                    <span>{f.contentType.startsWith("video/") ? "VIDEO" : "AUDIO"}</span>
                  )}
                </a>
                <div className={styles.body}>
                  <strong>{f.title}</strong>
                  <span className={styles.muted}>
                    {cap(f.category)} · {size(f.size)}
                    {f.visibility === "managers" ? " · Managers only" : ""}
                  </span>
                  {showProject && f.projectTitle && <span className={styles.muted}>{f.projectTitle}</span>}
                  {f.tags.length > 0 && <span className={styles.muted}>{f.tags.map((t) => `#${t}`).join(" ")}</span>}
                  {actions(f)}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
      {(kind === "document" || kind === "all") && docs.length > 0 && (
        <>
          {kind === "all" && <h2 className={styles.group}>Documents</h2>}
          <Table caption="Documents">
            <THead>
              <TR>
                <TH>Title</TH>
                <TH>Category</TH>
                {showProject && <TH>Project</TH>}
                <TH>Added</TH>
                <TH />
              </TR>
            </THead>
            <TBody>
              {docs.map((f) => (
                <TR key={f.id}>
                  <TD>
                    <a href={href(f)} target="_blank" rel="noreferrer">
                      <strong>{f.title}</strong>
                    </a>
                    <div className={styles.muted}>
                      {f.fileName} · {size(f.size)}
                      {f.visibility === "managers" ? " · Managers only" : ""}
                    </div>
                    {f.tags.length > 0 && <div className={styles.muted}>{f.tags.map((t) => `#${t}`).join(" ")}</div>}
                  </TD>
                  <TD>{cap(f.category)}</TD>
                  {showProject && <TD>{f.projectTitle}</TD>}
                  <TD>
                    {formatDate(f.createdAt)}
                    {f.uploadedByName && <div className={styles.muted}>{f.uploadedByName}</div>}
                  </TD>
                  <TD>{actions(f)}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </>
      )}
    </>
  );
}

function ShareDialog({ file, onClose }: { file: FileView; onClose: () => void }) {
  const [links, setLinks] = useState<ShareView[] | null>(null);
  const [days, setDays] = useState("7");
  const [url, setUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const base = `/projects/${file.projectId}/files/${file.id}/shares`;

  const load = () => api<ShareView[]>("GET", base).then(setLinks).catch((e) => setError(e.message));
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function create() {
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ token: string }>("POST", base, { days: Number(days) });
      setUrl(`${window.location.origin}/api/shared/files/${r.token}`);
      setCopied(false);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not make a link.");
    } finally {
      setBusy(false);
    }
  }
  async function revoke(id: string) {
    setError(null);
    try {
      await api("DELETE", `${base}/${id}`);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not revoke it.");
    }
  }

  return (
    <Dialog open onClose={onClose} title={`Share ${file.title}`} actions={<Button onClick={onClose}>Done</Button>}>
      <div className={styles.form}>
        <p className={styles.muted}>Anyone with the link can download this file until it expires. You can revoke a link at any time.</p>
        {error && <Banner tone="error">{error}</Banner>}
        <Field label="Link works for">
          <Select value={days} onChange={(e) => setDays(e.target.value)}>
            {[["1", "1 day"], ["7", "7 days"], ["14", "14 days"], ["30", "30 days"]].map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </Select>
        </Field>
        <div>
          <Button variant="primary" loading={busy} onClick={create}>
            Create link
          </Button>
        </div>
        {url && (
          <div>
            <p className={styles.muted}>Copy it now. For safety it is not shown again.</p>
            <div className={styles.shareUrl}>
              <Input readOnly value={url} aria-label="Share link" onFocus={(e) => e.currentTarget.select()} />
              <Button
                onClick={async () => {
                  await navigator.clipboard?.writeText(url).catch(() => {});
                  setCopied(true);
                }}
              >
                {copied ? "Copied" : "Copy"}
              </Button>
            </div>
          </div>
        )}
        {links && links.length > 0 && (
          <div>
            <h3>Active links</h3>
            <ul className={styles.list}>
              {links.map((l) => (
                <li key={l.id}>
                  <span className={styles.grow}>
                    Expires {formatDate(new Date(l.expiresAt))}
                    <span className={styles.muted}>Made {formatDate(new Date(l.createdAt))}{l.createdByName ? ` by ${l.createdByName}` : ""}</span>
                  </span>
                  <button className={`${styles.link} ${styles.danger}`} onClick={() => revoke(l.id)}>
                    Revoke
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </Dialog>
  );
}

export function FilesManager({ projectId, kind, files, canUpload, canRestrict, archived }: { projectId: string; kind: Kind; files: FileView[]; canUpload: boolean; canRestrict: boolean; archived: boolean }) {
  const router = useRouter();
  const [adding, setAdding] = useState<{ assetId: string; name: string; n: number } | null>(null);
  const [editing, setEditing] = useState<{ file: FileView; n: number } | null>(null);
  const [sharing, setSharing] = useState<FileView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState("");
  const editable = canUpload && !archived;
  const shown = files.filter((f) => !filter || f.category === filter);
  const noun = kind === "document" ? "document" : "media file";

  async function add(v: Values) {
    await api("POST", `/projects/${projectId}/files`, { assetId: adding!.assetId, kind, title: v.title, category: v.category, tags: String(v.tags ?? "").split(",").map((t) => t.trim()).filter(Boolean), visibility: v.visibility ?? "team" });
    setAdding(null);
    router.refresh();
  }
  async function edit(v: Values) {
    await api("PATCH", `/projects/${projectId}/files/${editing!.file.id}`, { title: v.title, category: v.category, tags: String(v.tags ?? "").split(",").map((t) => t.trim()).filter(Boolean), ...(canRestrict ? { visibility: v.visibility } : {}) });
    setEditing(null);
    router.refresh();
  }
  async function remove(f: FileView) {
    if (!confirm(`Remove ${f.title}? The file is deleted for good.`)) return;
    setError(null);
    try {
      await api("DELETE", `/projects/${projectId}/files/${f.id}`);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not remove it.");
    }
  }

  return (
    <>
      <div className={styles.toolbar}>
        <select aria-label="Filter by category" value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="">All categories</option>
          {(kind === "document" ? DOC_CATEGORIES : MEDIA_CATEGORIES).map((c) => (
            <option key={c} value={c}>
              {cap(c)}
            </option>
          ))}
        </select>
        <span className={styles.grow} />
        {editable && <UploadField purpose={kind} label={`Upload ${noun}`} onUploaded={(a) => setAdding({ assetId: a.id, name: a.fileName, n: Date.now() })} />}
      </div>
      {error && <Banner tone="error">{error}</Banner>}
      {shown.length === 0 ? (
        <EmptyState title={files.length ? "Nothing in that category" : kind === "document" ? "No documents yet" : "No media yet"} description={editable ? `Upload a ${noun} to share it with the team.` : "Nothing has been added yet."} />
      ) : (
        <FileList files={shown} kind={kind} onEdit={editable ? (f) => setEditing({ file: f, n: Date.now() }) : undefined} onRemove={editable ? remove : undefined} onShare={editable && canRestrict ? setSharing : undefined} />
      )}
      {adding && (
        <EntityDialog key={adding.n} open title={`Add ${adding.name}`} fields={fieldsFor(kind, canRestrict)} initial={{ title: adding.name.replace(/\.[^.]+$/, ""), category: "other", visibility: "team", tags: "" }} submitLabel="Add to project" onClose={() => setAdding(null)} onSubmit={add} />
      )}
      {editing && (
        <EntityDialog key={editing.n} open title={`Edit ${editing.file.title}`} fields={fieldsFor(kind, canRestrict)} initial={{ title: editing.file.title, category: editing.file.category, visibility: editing.file.visibility, tags: editing.file.tags.join(", ") }} onClose={() => setEditing(null)} onSubmit={edit} />
      )}
      {sharing && <ShareDialog file={sharing} onClose={() => setSharing(null)} />}
    </>
  );
}
