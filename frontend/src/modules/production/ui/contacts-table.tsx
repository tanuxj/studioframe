"use client";

import { useState } from "react";
import Link from "next/link";
import { EmptyState } from "@/components/feedback/empty-state";
import { Banner } from "@/components/feedback/banner";
import { Input } from "@/components/forms/field";
import { Table, THead, TBody, TR, TH, TD } from "@/components/tables/table";
import type { PersonView } from "@/modules/people/service";
import styles from "./production.module.css";

type Contact = PersonView & { projectId: string; projectTitle: string };

/** Everyone on the organization's projects, with a search box over name, role and project. */
export function ContactsTable({ contacts }: { contacts: Contact[] }) {
  const [q, setQ] = useState("");
  const [kind, setKind] = useState("");
  const needle = q.trim().toLowerCase();
  const shown = contacts.filter((c) => (!kind || c.kind === kind) && (!needle || [c.name, c.title, c.department, c.projectTitle].some((x) => x?.toLowerCase().includes(needle))));
  const hidden = contacts.some((c) => c.sensitiveHidden);
  return (
    <>
      <div className={styles.toolbar}>
        <Input type="search" aria-label="Search contacts" placeholder="Search by name, role or project" value={q} onChange={(e) => setQ(e.target.value)} style={{ maxWidth: 320 }} />
        <select aria-label="Filter by type" value={kind} onChange={(e) => setKind(e.target.value)}>
          <option value="">Cast and crew</option>
          <option value="cast">Cast</option>
          <option value="crew">Crew</option>
        </select>
      </div>
      {hidden && <Banner tone="info">Contact details are hidden for your role.</Banner>}
      {shown.length === 0 ? (
        <EmptyState title={contacts.length ? "No one matches" : "No contacts yet"} description={contacts.length ? "Try a different search." : "Add cast and crew inside a project and they appear here."} />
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
    </>
  );
}
