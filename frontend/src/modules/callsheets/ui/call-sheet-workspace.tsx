"use client";

import { useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Banner } from "@/components/feedback/banner";
import { Field, Input, Select, Textarea } from "@/components/forms/field";
import { Button } from "@/components/ui/button";
import { api, ApiError } from "@/lib/api-client";
import { formatDateTime } from "@/lib/formatters/date";
import { DEPARTMENTS } from "@/modules/breakdown/categories";
import type { CallSheetContent } from "@/modules/callsheets/model";
import type { CallSheetView } from "@/modules/callsheets/service";
import type { PersonView } from "@/modules/people/service";
import { CallSheetDocument } from "./call-sheet-document";
import styles from "./callsheet.module.css";

type Tab = "edit" | "preview" | "send" | "versions";
type Content = Omit<CallSheetContent, "castCalls"> & { castCalls: (CallSheetContent["castCalls"][number] & { phone?: string | null })[] };

const nul = (v: string) => (v.trim() === "" ? null : v);
const T = ({ label, value, onChange }: { label: string; value: string | null; onChange: (v: string | null) => void }) => (
  <Field label={label}>
    <Input type="time" value={value ?? ""} onChange={(e) => onChange(e.target.value || null)} />
  </Field>
);
const X = ({ label, value, onChange, max }: { label: string; value: string | null; onChange: (v: string | null) => void; max?: number }) => (
  <Field label={label}>
    <Input value={value ?? ""} maxLength={max} onChange={(e) => onChange(nul(e.target.value))} />
  </Field>
);
const Area = ({ label, value, onChange, max }: { label: string; value: string | null; onChange: (v: string | null) => void; max?: number }) => (
  <Field label={label}>
    <Textarea rows={3} value={value ?? ""} maxLength={max} onChange={(e) => onChange(nul(e.target.value))} />
  </Field>
);
const Section = ({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) => (
  <section className={styles.section}>
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
      <h3>{title}</h3>
      {action}
    </div>
    {children}
  </section>
);
const Remove = ({ onClick, label }: { onClick: () => void; label: string }) => (
  <button type="button" className={`${styles.link} ${styles.danger}`} onClick={onClick} aria-label={label}>
    Remove
  </button>
);

export function CallSheetWorkspace({ sheet, documents, people }: { sheet: CallSheetView; documents: { id: string; title: string }[]; people: PersonView[] }) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("edit");
  const [title, setTitle] = useState(sheet.title);
  const [shootDate, setShootDate] = useState<string | null>(sheet.shootDate);
  const [dayNumber, setDayNumber] = useState<number | null>(sheet.dayNumber);
  const [generalCall, setGeneralCall] = useState<string | null>(sheet.generalCall);
  const [c, setC] = useState<Content>(sheet.content);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const edit = <K extends keyof Content>(k: K, v: Content[K]) => {
    setC((s) => ({ ...s, [k]: v }));
    setDirty(true);
  };
  const base = `/projects/${sheet.projectId}/call-sheets/${sheet.id}`;

  async function run<T>(what: string, fn: () => Promise<T>, done?: string): Promise<T | undefined> {
    setBusy(what);
    setError(null);
    setNotice(null);
    try {
      const r = await fn();
      if (done) setNotice(done);
      return r;
    } catch (e) {
      setError(e instanceof ApiError || e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(null);
    }
  }
  // Phone numbers are display-only here; the server never takes them from the browser.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const body = () => ({ baseVersion: sheet.version, title, shootDate, dayNumber, generalCall, content: { ...c, castCalls: c.castCalls.map(({ phone, ...x }) => x) } });
  const save = () => run("save", async () => { await api("PATCH", base, body()); setDirty(false); router.refresh(); }, "Saved.");
  const live = useMemo<CallSheetView>(() => ({ ...sheet, title, shootDate, dayNumber, generalCall, content: { ...c, castCalls: c.castCalls.map((x) => ({ ...x, phone: x.phone ?? null })) } }), [sheet, title, shootDate, dayNumber, generalCall, c]);

  const phoneOf = (id: string | null) => people.find((p) => p.id === id)?.phone ?? null;

  return (
    <>
      <div className={`${styles.bar} ${styles.noprint}`}>
        <span className={`${styles.pill} ${sheet.status === "published" ? styles.ok : styles.grey}`}>{sheet.status === "published" ? "Published" : "Draft"}</span>
        <span className={styles.muted}>Version {sheet.version}</span>
        <span className={styles.grow} />
        <Button variant="primary" onClick={save} loading={busy === "save"} disabled={!dirty}>
          Save
        </Button>
        {sheet.canPublish && sheet.status === "draft" && (
          <Button loading={busy === "publish"} disabled={dirty} title={dirty ? "Save your changes first" : undefined} onClick={() => run("publish", async () => { await api("POST", `${base}/publish`, {}); router.refresh(); }, "Published. Now choose who receives it on the Send tab.")}>
            Publish
          </Button>
        )}
        {sheet.canPublish && sheet.status === "published" && (
          <Button loading={busy === "unpublish"} onClick={() => run("unpublish", async () => { await api("DELETE", `${base}/publish`); router.refresh(); }, "Back to draft. Private links stop working until you publish again.")}>
            Unpublish
          </Button>
        )}
        <a href={`/api/${base.slice(1)}/pdf`} className={styles.link}>
          Download PDF
        </a>
        <button className={styles.link} onClick={() => { setTab("preview"); setTimeout(() => window.print(), 100); }}>
          Print
        </button>
        <button
          className={`${styles.link} ${styles.danger}`}
          onClick={async () => {
            if (!confirm(`Delete “${sheet.title}”${sheet.status === "published" ? " (it has been published)" : ""}?`)) return;
            const r = await run("delete", () => api("DELETE", base).then(() => true));
            if (r) router.push(`/projects/${sheet.projectId}/call-sheets`);
          }}
        >
          Delete
        </button>
      </div>
      {error && <Banner tone="error">{error}</Banner>}
      {notice && !error && <Banner tone="success">{notice}</Banner>}
      {sheet.outdated.is && (
        <div className={styles.noprint}>
          <Banner
            tone="warning"
            action={
              sheet.outdated.reason?.includes("removed") ? undefined : (
                <Button loading={busy === "refresh"} disabled={dirty} onClick={() => run("refresh", async () => { await api("POST", `${base}/refresh`); router.refresh(); }, "Updated from the schedule. Your notes were kept.")}>
                  Update from schedule
                </Button>
              )
            }
          >
            {sheet.outdated.reason} {sheet.status === "published" && "People who already have it still hold the earlier version."}
          </Banner>
        </div>
      )}

      <div className={`${styles.tabs} ${styles.noprint}`} role="tablist">
        {([["edit", "Edit"], ["preview", "Preview"], ["send", "Send"], ["versions", `Versions (${sheet.versions.length})`]] as const).map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={styles.tab} onClick={() => setTab(k)}>
            {l}
          </button>
        ))}
      </div>

      {tab === "preview" && <CallSheetDocument sheet={live} />}

      {tab === "edit" && (
        <div className={styles.noprint}>
          <Section title="The day">
            <div className={styles.grid}>
              <Field label="Title">
                <Input value={title} maxLength={160} onChange={(e) => { setTitle(e.target.value); setDirty(true); }} />
              </Field>
              <Field label="Shooting date">
                <Input type="date" value={shootDate ?? ""} onChange={(e) => { setShootDate(e.target.value || null); setDirty(true); }} />
              </Field>
              <Field label="Day number">
                <Input type="number" min={1} value={dayNumber ?? ""} onChange={(e) => { setDayNumber(e.target.value ? Number(e.target.value) : null); setDirty(true); }} />
              </Field>
              <T label="General call" value={generalCall} onChange={(v) => { setGeneralCall(v); setDirty(true); }} />
              <T label="Shooting call" value={c.shootingCall} onChange={(v) => edit("shootingCall", v)} />
              <T label="Estimated wrap" value={c.wrapEstimate} onChange={(v) => edit("wrapEstimate", v)} />
              <X label="Weather" value={c.weather} max={300} onChange={(v) => edit("weather", v)} />
              <T label="Sunrise" value={c.sunrise} onChange={(v) => edit("sunrise", v)} />
              <T label="Sunset" value={c.sunset} onChange={(v) => edit("sunset", v)} />
            </div>
            <p className={styles.muted}>Weather and sun times are typed in: no weather service is connected.</p>
          </Section>

          <Section title="Scenes" action={<span className={styles.muted}>Order and times come from the schedule.</span>}>
            {c.scenes.length === 0 ? (
              <p className={styles.muted}>No scenes on this day.</p>
            ) : (
              <div className={styles.rows}>
                {c.scenes.map((s, i) => (
                  <div key={s.blockId ?? i} className={styles.row} style={{ gridTemplateColumns: "1fr 2fr auto" }}>
                    <div>
                      <strong>
                        {s.number ?? i + 1}. {s.heading}
                      </strong>
                      <div className={styles.muted}>{s.cast.join(", ") || "No cast"}</div>
                    </div>
                    <X label="Notes for this scene" value={s.notes} max={500} onChange={(v) => edit("scenes", c.scenes.map((x, j) => (j === i ? { ...x, notes: v } : x)))} />
                    <Remove label={`Remove scene ${s.number ?? i + 1}`} onClick={() => edit("scenes", c.scenes.filter((_, j) => j !== i))} />
                  </div>
                ))}
              </div>
            )}
          </Section>

          <Section title="Cast calls" action={<button className={styles.link} onClick={() => edit("castCalls", [...c.castCalls, { personId: null, name: "", character: null, call: generalCall, ready: null, notes: null }])}>Add a row</button>}>
            <div className={styles.rows}>
              {c.castCalls.map((x, i) => {
                const set = (patch: Partial<(typeof c.castCalls)[number]>) => edit("castCalls", c.castCalls.map((y, j) => (j === i ? { ...y, ...patch } : y)));
                return (
                  <div key={i} className={styles.row}>
                    <X label="Name" value={x.name} max={120} onChange={(v) => set({ name: v ?? "" })} />
                    <X label="Character" value={x.character} max={120} onChange={(v) => set({ character: v })} />
                    <T label="Call" value={x.call} onChange={(v) => set({ call: v })} />
                    <T label="On set" value={x.ready} onChange={(v) => set({ ready: v })} />
                    <X label="Notes" value={x.notes} max={300} onChange={(v) => set({ notes: v })} />
                    <Remove label={`Remove ${x.name || "row"}`} onClick={() => edit("castCalls", c.castCalls.filter((_, j) => j !== i))} />
                  </div>
                );
              })}
              {c.castCalls.length === 0 && <p className={styles.muted}>No cast calls yet.</p>}
            </div>
            <div style={{ marginTop: "var(--space-3)" }}>
              <Field label="Add someone from Cast & Crew">
                <Select
                  value=""
                  onChange={(e) => {
                    const p = people.find((x) => x.id === e.target.value);
                    if (p && !c.castCalls.some((x) => x.personId === p.id)) edit("castCalls", [...c.castCalls, { personId: p.id, name: p.name, character: p.title, call: generalCall, ready: null, notes: null, phone: phoneOf(p.id) }]);
                  }}
                >
                  <option value="">Choose a person…</option>
                  {people.filter((p) => p.kind === "cast" && p.status === "active").map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                      {p.title ? ` (${p.title})` : ""}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
          </Section>

          <Section title="Crew calls" action={<button className={styles.link} onClick={() => edit("crewCalls", [...c.crewCalls, { department: DEPARTMENTS[0], call: generalCall, notes: null }])}>Add a department</button>}>
            <div className={styles.rows}>
              {c.crewCalls.map((x, i) => {
                const set = (patch: Partial<(typeof c.crewCalls)[number]>) => edit("crewCalls", c.crewCalls.map((y, j) => (j === i ? { ...y, ...patch } : y)));
                return (
                  <div key={i} className={styles.row}>
                    <Field label="Department">
                      <Select value={x.department} onChange={(e) => set({ department: e.target.value })}>
                        {DEPARTMENTS.map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </Select>
                    </Field>
                    <T label="Call" value={x.call} onChange={(v) => set({ call: v })} />
                    <X label="Notes" value={x.notes} max={300} onChange={(v) => set({ notes: v })} />
                    <Remove label={`Remove ${x.department}`} onClick={() => edit("crewCalls", c.crewCalls.filter((_, j) => j !== i))} />
                  </div>
                );
              })}
              {c.crewCalls.length === 0 && <p className={styles.muted}>No crew calls. People are asked to arrive at the general call.</p>}
            </div>
          </Section>

          <Section title="Locations" action={<button className={styles.link} onClick={() => edit("locations", [...c.locations, { name: "", address: null, parking: null, notes: null }])}>Add a location</button>}>
            <div className={styles.rows}>
              {c.locations.map((x, i) => {
                const set = (patch: Partial<(typeof c.locations)[number]>) => edit("locations", c.locations.map((y, j) => (j === i ? { ...y, ...patch } : y)));
                return (
                  <div key={i} className={styles.row}>
                    <X label="Name" value={x.name} max={160} onChange={(v) => set({ name: v ?? "" })} />
                    <X label="Address" value={x.address} max={300} onChange={(v) => set({ address: v })} />
                    <X label="Parking and transport" value={x.parking} max={500} onChange={(v) => set({ parking: v })} />
                    <X label="Notes" value={x.notes} max={500} onChange={(v) => set({ notes: v })} />
                    <Remove label={`Remove ${x.name || "location"}`} onClick={() => edit("locations", c.locations.filter((_, j) => j !== i))} />
                  </div>
                );
              })}
              {c.locations.length === 0 && <p className={styles.muted}>No locations.</p>}
            </div>
          </Section>

          <Section title="Meals and moves" action={<button className={styles.link} onClick={() => edit("breaks", [...c.breaks, { label: "Meal break", kind: "meal", time: null, minutes: 30 }])}>Add a break</button>}>
            <div className={styles.rows}>
              {c.breaks.map((x, i) => {
                const set = (patch: Partial<(typeof c.breaks)[number]>) => edit("breaks", c.breaks.map((y, j) => (j === i ? { ...y, ...patch } : y)));
                return (
                  <div key={i} className={styles.row}>
                    <X label="What" value={x.label} max={120} onChange={(v) => set({ label: v ?? "" })} />
                    <T label="Time" value={x.time} onChange={(v) => set({ time: v })} />
                    <Field label="Minutes">
                      <Input type="number" min={0} max={1440} value={x.minutes ?? ""} onChange={(e) => set({ minutes: e.target.value ? Number(e.target.value) : null })} />
                    </Field>
                    <Remove label={`Remove ${x.label || "break"}`} onClick={() => edit("breaks", c.breaks.filter((_, j) => j !== i))} />
                  </div>
                );
              })}
              {c.breaks.length === 0 && <p className={styles.muted}>No meals or moves.</p>}
            </div>
          </Section>

          <Section title="Safety and emergency">
            <div className={styles.grid}>
              <X label="Nearest hospital" value={c.safety.hospital} max={500} onChange={(v) => edit("safety", { ...c.safety, hospital: v })} />
              <Area label="Emergency contacts" value={c.safety.emergencyContacts} max={1000} onChange={(v) => edit("safety", { ...c.safety, emergencyContacts: v })} />
              <Area label="Safety notes" value={c.safety.notes} max={1000} onChange={(v) => edit("safety", { ...c.safety, notes: v })} />
            </div>
            <p className={styles.muted}>Everything here is shown to everyone who receives the call sheet.</p>
          </Section>

          <Section title="Notes" action={<button className={styles.link} onClick={() => edit("departmentNotes", [...c.departmentNotes, { department: DEPARTMENTS[0], note: "" }])}>Add a department note</button>}>
            <Area label="Production notes" value={c.productionNotes} max={3000} onChange={(v) => edit("productionNotes", v)} />
            <Area label="Special instructions" value={c.specialInstructions} max={3000} onChange={(v) => edit("specialInstructions", v)} />
            <div className={styles.rows} style={{ marginTop: "var(--space-3)" }}>
              {c.departmentNotes.map((x, i) => {
                const set = (patch: Partial<(typeof c.departmentNotes)[number]>) => edit("departmentNotes", c.departmentNotes.map((y, j) => (j === i ? { ...y, ...patch } : y)));
                return (
                  <div key={i} className={styles.row} style={{ gridTemplateColumns: "1fr 3fr auto" }}>
                    <Field label="Department">
                      <Select value={x.department} onChange={(e) => set({ department: e.target.value })}>
                        {DEPARTMENTS.map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </Select>
                    </Field>
                    <X label="Note" value={x.note} max={1000} onChange={(v) => set({ note: v ?? "" })} />
                    <Remove label={`Remove note for ${x.department}`} onClick={() => edit("departmentNotes", c.departmentNotes.filter((_, j) => j !== i))} />
                  </div>
                );
              })}
            </div>
          </Section>

          <Section title="Attachments">
            {documents.length === 0 ? (
              <p className={styles.muted}>Upload documents on the project&apos;s Documents page to attach them here.</p>
            ) : (
              <div className={styles.rows}>
                {documents.map((d) => (
                  <label key={d.id} style={{ display: "flex", gap: "var(--space-2)", alignItems: "center" }}>
                    <input type="checkbox" checked={c.attachments.includes(d.id)} onChange={(e) => edit("attachments", e.target.checked ? [...c.attachments, d.id] : c.attachments.filter((x) => x !== d.id))} /> {d.title}
                  </label>
                ))}
              </div>
            )}
          </Section>
        </div>
      )}

      {tab === "send" && <SendTab sheet={sheet} people={people} base={base} dirty={dirty} />}
      {tab === "versions" && (
        <div className={styles.noprint}>
          {sheet.versions.length === 0 ? (
            <p className={styles.muted}>A version is saved each time the call sheet is published, and before one is restored.</p>
          ) : (
            <ul className={styles.list}>
              {sheet.versions.map((v) => (
                <li key={v.id}>
                  <span className={styles.grow}>
                    <strong>
                      Version {v.version}
                      {v.note ? `: ${v.note}` : ""}
                    </strong>
                    <span className={styles.muted}>
                      {formatDateTime(new Date(v.createdAt))}
                      {v.createdByName ? ` · ${v.createdByName}` : ""}
                    </span>
                  </span>
                  <Button loading={busy === `restore-${v.id}`} disabled={dirty} onClick={() => confirm("Restore this version? The current call sheet is saved as a version first.") && run(`restore-${v.id}`, async () => { await api("POST", `${base}/versions/${v.id}/restore`); router.refresh(); }, "Restored.")}>
                    Restore
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </>
  );
}

function SendTab({ sheet, people, base, dirty }: { sheet: CallSheetView; people: PersonView[]; base: string; dirty: boolean }) {
  const router = useRouter();
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [link, setLink] = useState<{ name: string; url: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const rec = new Map(sheet.recipients.map((r) => [r.personId, r]));
  const active = people.filter((p) => p.status === "active");
  const toggle = (id: string) => setPicked((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  if (!sheet.canPublish) return <p className={styles.muted}>You can edit this call sheet, but sending it needs the right to publish.</p>;
  if (sheet.status !== "published") return <Banner tone="info">Publish the call sheet first. Then choose who receives it here.</Banner>;

  async function send() {
    setBusy("send");
    setError(null);
    setNotice(null);
    try {
      const r = await api<{ sent: number; members: number; needLink: number }>("POST", `${base}/distribute`, { personIds: [...picked] });
      setNotice(`Sent to ${r.sent} ${r.sent === 1 ? "person" : "people"}. ${r.members} notified in the app.${r.needLink ? ` ${r.needLink} ${r.needLink === 1 ? "is" : "are"} not in the organization: get each a private link below.` : ""}`);
      setPicked(new Set());
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not send.");
    } finally {
      setBusy(null);
    }
  }
  async function makeLink(personId: string, name: string) {
    setBusy(`link-${personId}`);
    setError(null);
    try {
      const r = await api<{ token: string }>("POST", `${base}/recipients/${personId}/link`);
      setLink({ name, url: `${window.location.origin}/c/${r.token}` });
      setCopied(false);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not make a link.");
    } finally {
      setBusy(null);
    }
  }
  const tone = (s: string) => (s === "acknowledged" ? styles.ok : s === "viewed" ? "" : styles.warn);
  const label = (s: string) => (s === "acknowledged" ? "Confirmed" : s === "viewed" ? "Opened" : "Sent");

  return (
    <div className={styles.noprint}>
      {dirty && <Banner tone="warning">You have unsaved changes. People receive the saved call sheet, so save first.</Banner>}
      {error && <Banner tone="error">{error}</Banner>}
      {notice && <Banner tone="success">{notice}</Banner>}
      {link && (
        <Banner tone="info">
          <strong>Private link for {link.name}.</strong> Copy it now. For safety it is not shown again, and making another one replaces it.
          <div className={styles.shareUrl}>
            <Input readOnly value={link.url} aria-label="Private link" onFocus={(e) => e.currentTarget.select()} />
            <Button onClick={async () => { await navigator.clipboard?.writeText(link.url).catch(() => {}); setCopied(true); }}>{copied ? "Copied" : "Copy"}</Button>
          </div>
        </Banner>
      )}
      <div className={styles.bar} style={{ marginTop: "var(--space-3)" }}>
        <span className={styles.muted}>
          {sheet.recipients.filter((r) => r.status === "acknowledged").length} of {sheet.recipients.length} confirmed
        </span>
        <span className={styles.grow} />
        <Button variant="primary" loading={busy === "send"} disabled={picked.size === 0 || dirty} onClick={send}>
          Send to {picked.size || "selected"}
        </Button>
      </div>
      {active.length === 0 ? (
        <p className={styles.muted}>Add cast and crew on the Cast &amp; Crew page first.</p>
      ) : (
        <ul className={styles.list}>
          {active.map((p) => {
            const r = rec.get(p.id);
            return (
              <li key={p.id}>
                <input type="checkbox" aria-label={`Select ${p.name}`} checked={picked.has(p.id)} onChange={() => toggle(p.id)} />
                <span className={styles.grow}>
                  <strong>{p.name}</strong>
                  <span className={styles.muted}>
                    {p.kind === "cast" ? "Cast" : "Crew"}
                    {p.title ? ` · ${p.title}` : ""} · {p.userId ? "Notified in the app" : "Not in the organization: needs a private link"}
                  </span>
                </span>
                {r && (
                  <span className={`${styles.pill} ${tone(r.status)}`} title={r.acknowledgedAt ? formatDateTime(new Date(r.acknowledgedAt)) : undefined}>
                    {label(r.status)}
                    {r.behind ? " · older version" : ""}
                  </span>
                )}
                {r && !r.isMember && (
                  <button className={styles.link} disabled={busy === `link-${p.id}`} onClick={() => makeLink(p.id, p.name)}>
                    {r.hasLink ? "New link" : "Get link"}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
