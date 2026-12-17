"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/layout/page-header";
import { Select } from "@/components/forms/field";
import { api } from "@/lib/api-client";
import { EntityDialog, type Values } from "./entity-dialog";
import { EmptyState } from "@/components/feedback/empty-state";
import { Banner } from "@/components/feedback/banner";
import { Input } from "@/components/forms/field";
import { Table, THead, TBody, TR, TH, TD } from "@/components/tables/table";
import type { PersonView } from "@/modules/people/service";
import styles from "./production.module.css";

type Contact = PersonView & { projectId: string; projectTitle: string };

/** Everyone on the organization's projects, with a search box over name, role and project. */
export function ContactsTable({ contacts, projects, canEdit }: { contacts: Contact[]; projects: { id: string; title: string }[]; canEdit: boolean }) {
  const router = useRouter();
  const [adding, setAdding] = useState<"cast" | "crew" | null>(null);
  const [notice, setNotice] = useState("");
  const addButtons = canEdit && projects.length > 0 ? <div className={styles.actions}><Button onClick={() => setAdding("cast")}><Plus size={14} />Add cast</Button><Button variant="primary" onClick={() => setAdding("crew")}><Plus size={14} />Add crew</Button></div> : undefined;
  async function save(values: Values) {
    const { projectId, ...details } = values;
    await api("POST", `/projects/${projectId}/people`, { kind: adding, ...Object.fromEntries(Object.entries(details).map(([key, value]) => [key, typeof value === "string" && !value.trim() ? null : value])) });
    setAdding(null);
    setNotice(`${values.name} added to ${projects.find(p => p.id === projectId)?.title ?? "the project"}.`);
    router.refresh();
  }
  const [q, setQ] = useState("");
  const [kind, setKind] = useState("");
  const needle = q.trim().toLowerCase();
  const shown = contacts.filter((c) => (!kind || c.kind === kind) && (!needle || [c.name, c.title, c.department, c.projectTitle].some((x) => x?.toLowerCase().includes(needle))));
  const hidden = contacts.some((c) => c.sensitiveHidden);
  return (
    <>
      <PageHeader title="Contacts" description="Your cast and crew, connected to their projects." action={addButtons} />
      {notice && <Banner tone="success">{notice}</Banner>}
      <div className={styles.toolbar}>
        <Input type="search" aria-label="Search contacts" placeholder="Search by name, role or project" value={q} onChange={(e) => setQ(e.target.value)} style={{ maxWidth: 320 }} />
        <Select style={{ width: 170 }} aria-label="Filter by type" value={kind} onChange={(e) => setKind(e.target.value)}>
          <option value="">Cast and crew</option>
          <option value="cast">Cast</option>
          <option value="crew">Crew</option>
        </Select>
      </div>
      {hidden && <Banner tone="info">Contact details are hidden for your role.</Banner>}
      {shown.length === 0 ? (
        <EmptyState title={contacts.length ? "No one matches" : "No contacts yet"} icon={<Users size={24} />} description={contacts.length ? "Try a different search." : canEdit ? projects.length ? "Add a cast or crew member and choose their project. No invitation needed." : "Create a project to start building your cast and crew." : "Cast and crew added to your projects appear here."} action={!contacts.length ? projects.length ? addButtons : canEdit ? <Link href="/projects/new">Create a project</Link> : undefined : undefined} />
      ) : (
        <Table caption="Contacts">
          <THead>
            <TR>
              <TH>Name</TH>
              <TH>Role</TH>
              <TH>Project</TH>
              <TH>Contact</TH>
            </TR>
          </THead>
          <TBody>
            {shown.map((c) => (
              <TR key={c.id}>
                <TD>
                  <strong>{c.name}</strong> <span className={`${styles.pill} ${styles.grey}`}>{c.kind === "cast" ? "Cast" : "Crew"}</span>
                </TD>
                <TD>
                  {c.title ?? "—"}
                  {c.department && <div className={styles.muted}>{c.department}</div>}
                </TD>
                <TD>
                  <Link href={`/projects/${c.projectId}/cast-crew`}>{c.projectTitle}</Link>
                </TD>
                <TD>
                  {c.email && <div>{c.email}</div>}
                  {c.phone && <div>{c.phone}</div>}
                  {!c.email && !c.phone && <span className={styles.muted}>{c.sensitiveHidden ? "Hidden" : "—"}</span>}
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      )}
      {adding && <EntityDialog open title={adding === "cast" ? "Add cast member" : "Add crew member"} submitLabel="Add to project" onClose={() => setAdding(null)} onSubmit={save}
        initial={{ projectId: projects[0]?.id ?? "", name: "", title: "", email: "", phone: "", notes: "" }}
        fields={[
          { name: "projectId", label: "Project", type: "select", required: true, options: projects.map(p => ({ value: p.id, label: p.title })), hint: "They will appear in this project's Cast & Crew." },
          { name: "name", label: adding === "cast" ? "Actor name" : "Name", required: true, maxLength: 120 },
          { name: "title", label: adding === "cast" ? "Character / role" : "Position", maxLength: 120 },
          { name: "email", label: "Email", maxLength: 200 },
          { name: "phone", label: "Phone", maxLength: 40, pair: true },
          { name: "notes", label: "Notes", type: "textarea", maxLength: 2000 },
        ]} />}
    </>
  );
}
