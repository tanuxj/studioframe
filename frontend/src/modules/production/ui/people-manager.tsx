"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { EmptyState } from "@/components/feedback/empty-state";
import { Banner } from "@/components/feedback/banner";
import { Table, THead, TBody, TR, TH, TD } from "@/components/tables/table";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api-client";
import { DEPARTMENTS } from "@/modules/breakdown/categories";
import type { PersonView, CastElementOption, Member } from "@/modules/people/service";
import { EntityDialog, type FieldDef, type Values } from "./entity-dialog";
import styles from "./production.module.css";

type Kind = "cast" | "crew";
const blank = (v: string | boolean | undefined) => (typeof v === "string" && v.trim() === "" ? null : v);

function fieldsFor(kind: Kind, elements: CastElementOption[], members: Member[], currentElementId: string | null): FieldDef[] {
  const link: FieldDef[] = [
    { name: "userId", label: "Organization member", type: "select", options: [{ value: "", label: "Not a member" }, ...members.map((m) => ({ value: m.userId, label: m.name }))], hint: "Link them so tasks and call sheets can reach them." },
  ];
  const contact: FieldDef[] = [
    { name: "email", label: "Email", maxLength: 200, pair: true },
    { name: "phone", label: "Phone", maxLength: 40, pair: true },
    { name: "emergencyContact", label: "Emergency contact", maxLength: 300 },
    { name: "notes", label: "Notes", type: "textarea", maxLength: 2000 },
    { name: "status", label: "Status", type: "select", options: [{ value: "active", label: "Active" }, { value: "inactive", label: "Inactive" }] },
  ];
  if (kind === "cast")
    return [
      { name: "name", label: "Actor name", required: true, maxLength: 120 },
      { name: "title", label: "Character", maxLength: 120 },
      {
        name: "elementId",
        label: "Breakdown character",
        type: "select",
        options: [{ value: "", label: "Not linked" }, ...elements.map((e) => ({ value: e.id, label: e.taken && e.id !== currentElementId ? `${e.name} (has a cast member)` : e.name, disabled: e.taken && e.id !== currentElementId }))],
        hint: "Links this actor to the character's scenes and to the availability on the schedule.",
      },
      ...link,
      ...contact,
    ];
  return [
    { name: "name", label: "Name", required: true, maxLength: 120 },
    { name: "title", label: "Position", maxLength: 120, pair: true },
    { name: "department", label: "Department", type: "select", options: [{ value: "", label: "None" }, ...DEPARTMENTS.map((d) => ({ value: d, label: d }))], pair: true },
    { name: "isHead", label: "Department head", type: "checkbox" },
    ...link,
    ...contact,
  ];
}

function initialOf(kind: Kind, p?: PersonView): Values {
  return {
    name: p?.name ?? "",
    title: p?.title ?? "",
    department: p?.department ?? "",
    isHead: p?.isHead ?? false,
    elementId: p?.elementId ?? "",
    userId: p?.userId ?? "",
    email: p?.email ?? "",
    phone: p?.phone ?? "",
    emergencyContact: p?.emergencyContact ?? "",
    notes: p?.notes ?? "",
    status: p?.status ?? "active",
  };
}

export function PeopleManager({ projectId, people, canEdit, elements, members, archived }: { projectId: string; people: PersonView[]; canEdit: boolean; elements: CastElementOption[]; members: Member[]; archived: boolean }) {
  const router = useRouter();
  const [kind, setKind] = useState<Kind>("cast");
  const [dialog, setDialog] = useState<{ person?: PersonView; n: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const editable = canEdit && !archived;
  const shown = people.filter((p) => p.kind === kind);
  const hidden = people.some((p) => p.sensitiveHidden);

  async function save(values: Values) {
    const body: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(values)) body[k] = blank(v);
    if (kind === "cast") {
      delete body.department;
      delete body.isHead;
    }
    if (dialog?.person) await api("PATCH", `/projects/${projectId}/people/${dialog.person.id}`, body);
    else await api("POST", `/projects/${projectId}/people`, { kind, ...body });
    setDialog(null);
    router.refresh();
  }
  async function remove(p: PersonView) {
    if (!confirm(`Remove ${p.name} from the list?`)) return;
    setError(null);
    try {
      await api("DELETE", `/projects/${projectId}/people/${p.id}`);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not remove them.");
    }
  }

  return (
    <>
      <div className={styles.tabs} role="tablist">
        {(["cast", "crew"] as const).map((k) => (
          <button key={k} role="tab" aria-selected={kind === k} className={styles.tab} onClick={() => setKind(k)}>
            {k === "cast" ? "Cast" : "Crew"} ({people.filter((p) => p.kind === k).length})
          </button>
        ))}
      </div>
      <div className={styles.toolbar}>
        <span className={styles.grow} />
        {editable && (
          <Button variant="primary" onClick={() => setDialog({ n: Date.now() })}>
            Add {kind === "cast" ? "cast member" : "crew member"}
          </Button>
        )}
      </div>
      {error && <Banner tone="error">{error}</Banner>}
      {hidden && <Banner tone="info">Contact details are hidden for your role.</Banner>}
      {shown.length === 0 ? (
        <EmptyState title={kind === "cast" ? "No cast yet" : "No crew yet"} description={editable ? "Add people to build your contact list." : "Nobody has been added yet."} />
      ) : (
        <Table caption={kind === "cast" ? "Cast" : "Crew"}>
          <THead>
            <TR>
              <TH>Name</TH>
              <TH>{kind === "cast" ? "Character" : "Position"}</TH>
              <TH>{kind === "cast" ? "Availability" : "Department"}</TH>
              <TH>Contact</TH>
              <TH />
            </TR>
          </THead>
          <TBody>
            {shown.map((p) => (
              <TR key={p.id}>
                <TD>
                  <strong>{p.name}</strong>
                  {p.status === "inactive" && <> <span className={`${styles.pill} ${styles.grey}`}>Inactive</span></>}
                  {p.userName && <div className={styles.muted}>Member: {p.userName}</div>}
                </TD>
                <TD>{p.title ?? "—"}</TD>
                <TD>
                  {kind === "cast" ? (
                    p.elementId ? (
                      p.unavailable.length ? (
                        p.unavailable.map((u) => (
                          <div key={u.id} className={styles.muted}>
                            Away {u.from}{u.to !== u.from ? ` to ${u.to}` : ""}
                            {u.note ? ` · ${u.note}` : ""}
                          </div>
                        ))
                      ) : (
                        <span className={styles.muted}>Available</span>
                      )
                    ) : (
                      <span className={styles.muted}>Not linked to a character</span>
                    )
                  ) : (
                    <>
                      {p.department ?? "—"} {p.isHead && <span className={styles.pill}>Head</span>}
                    </>
                  )}
                </TD>
                <TD>
                  {p.email && <div>{p.email}</div>}
                  {p.phone && <div>{p.phone}</div>}
                  {!p.email && !p.phone && <span className={styles.muted}>{p.sensitiveHidden ? "Hidden" : "—"}</span>}
                </TD>
                <TD>
                  {editable && (
                    <div className={styles.actions}>
                      <button className={styles.link} onClick={() => setDialog({ person: p, n: Date.now() })}>
                        Edit
                      </button>
                      <button className={`${styles.link} ${styles.danger}`} onClick={() => remove(p)}>
                        Remove
                      </button>
                    </div>
                  )}
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      )}
      {dialog && (
        <EntityDialog
          key={dialog.n}
          open
          title={dialog.person ? `Edit ${dialog.person.name}` : kind === "cast" ? "Add cast member" : "Add crew member"}
          fields={fieldsFor(kind, elements, members, dialog.person?.elementId ?? null)}
          initial={initialOf(kind, dialog.person)}
          onClose={() => setDialog(null)}
          onSubmit={save}
        />
      )}
    </>
  );
}
