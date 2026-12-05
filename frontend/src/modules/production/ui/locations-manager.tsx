"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { EmptyState } from "@/components/feedback/empty-state";
import { Banner } from "@/components/feedback/banner";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api-client";
import type { LocationView } from "@/modules/locations/service";
import { EntityDialog, type FieldDef, type Values } from "./entity-dialog";
import styles from "./production.module.css";

const KINDS = [["practical", "Practical location"], ["studio", "Studio / stage"], ["exterior", "Exterior"], ["virtual", "Virtual"], ["other", "Other"]] as const;
const STATUSES = [["scouting", "Scouting"], ["shortlisted", "Shortlisted"], ["approved", "Approved"], ["booked", "Booked"], ["rejected", "Rejected"]] as const;
const PERMITS = [["not_needed", "No permit needed"], ["needed", "Permit needed"], ["applied", "Permit applied for"], ["approved", "Permit approved"]] as const;
const opts = (l: readonly (readonly [string, string])[]) => l.map(([value, label]) => ({ value, label }));
const label = (l: readonly (readonly [string, string])[], v: string) => l.find(([k]) => k === v)?.[1] ?? v;
const tone = (s: string) => (s === "booked" || s === "approved" ? styles.ok : s === "rejected" ? styles.bad : s === "shortlisted" ? "" : styles.grey);

const FIELDS: FieldDef[] = [
  { name: "name", label: "Name", required: true, maxLength: 160 },
  { name: "address", label: "Address", maxLength: 300 },
  { name: "kind", label: "Type", type: "select", options: opts(KINDS), pair: true },
  { name: "status", label: "Status", type: "select", options: opts(STATUSES), pair: true },
  { name: "permitStatus", label: "Permit", type: "select", options: opts(PERMITS) },
  { name: "scenes", label: "Scenes shot here", maxLength: 300, hint: "For example: Sc 3, 7, 12" },
  { name: "contactName", label: "Owner or contact", maxLength: 120, pair: true },
  { name: "contactPhone", label: "Contact phone", maxLength: 40, pair: true },
  { name: "parkingNotes", label: "Parking and access", type: "textarea", maxLength: 1000 },
  { name: "notes", label: "Notes", type: "textarea", maxLength: 2000 },
];

const initialOf = (l?: LocationView): Values => ({
  name: l?.name ?? "",
  address: l?.address ?? "",
  kind: l?.kind ?? "practical",
  status: l?.status ?? "scouting",
  permitStatus: l?.permitStatus ?? "not_needed",
  scenes: l?.scenes ?? "",
  contactName: l?.contactName ?? "",
  contactPhone: l?.contactPhone ?? "",
  parkingNotes: l?.parkingNotes ?? "",
  notes: l?.notes ?? "",
});

export function LocationsManager({ projectId, locations, canEdit, archived }: { projectId: string; locations: LocationView[]; canEdit: boolean; archived: boolean }) {
  const router = useRouter();
  const [dialog, setDialog] = useState<{ loc?: LocationView; n: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState("");
  const editable = canEdit && !archived;
  const shown = locations.filter((l) => !filter || l.status === filter);

  async function save(values: Values) {
    const body: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(values)) body[k] = typeof v === "string" && v.trim() === "" && k !== "name" ? null : v;
    if (dialog?.loc) await api("PATCH", `/projects/${projectId}/locations/${dialog.loc.id}`, body);
    else await api("POST", `/projects/${projectId}/locations`, body);
    setDialog(null);
    router.refresh();
  }
  async function remove(l: LocationView) {
    if (!confirm(`Delete ${l.name}?`)) return;
    setError(null);
    try {
      await api("DELETE", `/projects/${projectId}/locations/${l.id}`);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not delete it.");
    }
  }

  return (
    <>
      <div className={styles.toolbar}>
        <select aria-label="Filter by status" value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="">All statuses</option>
          {STATUSES.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
        <span className={styles.grow} />
        {editable && (
          <Button variant="primary" onClick={() => setDialog({ n: Date.now() })}>
            Add location
          </Button>
        )}
      </div>
      {error && <Banner tone="error">{error}</Banner>}
      {shown.length === 0 ? (
        <EmptyState title={locations.length ? "No locations with that status" : "No locations yet"} description={editable ? "Add the places you are scouting or have booked." : "Nothing has been added yet."} />
      ) : (
        <ul className={styles.cards}>
          {shown.map((l) => (
            <li key={l.id} className={styles.card}>
              <h3>{l.name}</h3>
              <div>
                <span className={`${styles.pill} ${tone(l.status)}`}>{label(STATUSES, l.status)}</span> <span className={`${styles.pill} ${l.permitStatus === "needed" ? styles.warn : l.permitStatus === "approved" ? styles.ok : styles.grey}`}>{label(PERMITS, l.permitStatus)}</span>
              </div>
              {l.address && <div>{l.address}</div>}
              <div className={styles.muted}>{label(KINDS, l.kind)}{l.scenes ? ` · ${l.scenes}` : ""}</div>
              {l.contactName || l.contactPhone ? (
                <div className={styles.muted}>
                  {l.contactName} {l.contactPhone}
                </div>
              ) : (
                l.sensitiveHidden && <div className={styles.muted}>Contact hidden for your role</div>
              )}
              {l.parkingNotes && <div className={styles.muted}>Parking: {l.parkingNotes}</div>}
              {l.notes && <div className={styles.muted}>{l.notes}</div>}
              {editable && (
                <div className={styles.actions}>
                  <button className={styles.link} onClick={() => setDialog({ loc: l, n: Date.now() })}>
                    Edit
                  </button>
                  <button className={`${styles.link} ${styles.danger}`} onClick={() => remove(l)}>
                    Delete
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {dialog && <EntityDialog key={dialog.n} open title={dialog.loc ? `Edit ${dialog.loc.name}` : "Add location"} fields={FIELDS} initial={initialOf(dialog.loc)} onClose={() => setDialog(null)} onSubmit={save} />}
    </>
  );
}
