"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Banner } from "@/components/feedback/banner";
import { EmptyState } from "@/components/feedback/empty-state";
import { Table, THead, TBody, TR, TH, TD } from "@/components/tables/table";
import { Button } from "@/components/ui/button";
import { ApiError, api } from "@/lib/api-client";
import { UploadField } from "@/modules/media/ui/upload-field";
import { EntityDialog, type FieldDef, type Values } from "@/modules/production/ui/entity-dialog";
import { centsToInput, formatMoney, parseMoney, percentSpent } from "@/modules/budget/model";
import type { BudgetView, CategoryView, ExpenseView } from "@/modules/budget/service";
import styles from "./budget.module.css";

const DEPARTMENTS = ["", "Production", "Cast", "Locations", "Art", "Wardrobe", "Camera", "Lighting", "Sound", "Post-production", "Other"];
type Tab = "summary" | "expenses";

export function BudgetManager({ projectId, budget, archived }: { projectId: string; budget: BudgetView; archived: boolean }) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("summary");
  const [cat, setCat] = useState<{ c?: CategoryView; n: number } | null>(null);
  const [exp, setExp] = useState<{ e?: ExpenseView; n: number } | null>(null);
  const [filter, setFilter] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [currencyOpen, setCurrencyOpen] = useState(false);
  const editable = budget.canEdit && !archived;
  const money = (c: number) => formatMoney(c, budget.currency);
  const t = budget.totals;
  const shown = budget.expenses.filter((e) => !filter || e.categoryId === filter);

  async function guard(fn: () => Promise<void>) {
    setError(null);
    try {
      await fn();
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    }
  }

  return (
    <div>
      <div className={styles.cards}>
        <div className={styles.stat}>
          <span>Planned</span>
          <strong>{money(t.plannedCents)}</strong>
        </div>
        <div className={styles.stat}>
          <span>Spent so far</span>
          <strong>{money(t.actualCents)}</strong>
        </div>
        <div className={`${styles.stat} ${t.remainingCents < 0 ? styles.over : ""}`}>
          <span>{t.remainingCents < 0 ? "Over budget by" : "Remaining"}</span>
          <strong>{money(Math.abs(t.remainingCents))}</strong>
        </div>
      </div>
      <p className={styles.note}>This is a planning tool for tracking what you spend against what you planned. It is not accounting software and does not handle tax.</p>
      {error && <Banner tone="error">{error}</Banner>}

      <div className={styles.toolbar}>
        <div className={styles.tabs} role="tablist">
          {(["summary", "expenses"] as const).map((x) => (
            <button key={x} role="tab" aria-selected={tab === x} className={styles.tab} onClick={() => setTab(x)}>
              {x === "summary" ? "Budget vs actual" : `Expenses (${budget.expenses.length})`}
            </button>
          ))}
        </div>
        <span className={styles.grow} />
        {editable && (
          <>
            <Button onClick={() => setCurrencyOpen(true)}>Currency: {budget.currency}</Button>
            <Button onClick={() => setCat({ n: Date.now() })}>Add category</Button>
            <Button variant="primary" disabled={budget.categories.length === 0} onClick={() => setExp({ n: Date.now() })}>
              Add expense
            </Button>
          </>
        )}
        {budget.expenses.length > 0 && (
          <a className={styles.linkBtn} href={`/api/projects/${projectId}/budget/export`}>
            Download CSV
          </a>
        )}
      </div>

      {tab === "summary" &&
        (budget.categories.length === 0 ? (
          <EmptyState title="No budget yet" description={editable ? "Add a category, such as Camera or Catering, with the amount you plan to spend." : "No budget has been set up yet."} />
        ) : (
          <>
            <Table caption="Budget by category">
              <THead>
                <TR>
                  <TH>Category</TH>
                  <TH>Department</TH>
                  <TH className={styles.num}>Planned</TH>
                  <TH className={styles.num}>Spent</TH>
                  <TH className={styles.num}>Remaining</TH>
                  <TH>Progress</TH>
                  {editable && <TH>
                    <span className="sr-only">Actions</span>
                  </TH>}
                </TR>
              </THead>
              <TBody>
                {budget.categories.map((c) => (
                  <TR key={c.id}>
                    <TD>
                      <button className={styles.link} onClick={() => { setFilter(c.id); setTab("expenses"); }}>
                        <strong>{c.name}</strong>
                      </button>
                      {c.notes && <div className={styles.muted}>{c.notes}</div>}
                    </TD>
                    <TD>{c.department ?? "General"}</TD>
                    <TD className={styles.num}>{money(c.plannedCents)}</TD>
                    <TD className={styles.num}>{money(c.actualCents)}</TD>
                    <TD className={`${styles.num} ${c.remainingCents < 0 ? styles.badText : ""}`}>{c.remainingCents < 0 ? `−${money(-c.remainingCents)}` : money(c.remainingCents)}</TD>
                    <TD>
                      <div className={styles.bar} role="img" aria-label={`${percentSpent(c.plannedCents, c.actualCents)} percent spent`}>
                        <i className={c.actualCents > c.plannedCents ? styles.overBar : ""} style={{ width: `${percentSpent(c.plannedCents, c.actualCents)}%` }} />
                      </div>
                    </TD>
                    {editable && (
                      <TD>
                        <span className={styles.actions}>
                          <button className={styles.link} onClick={() => setCat({ c, n: Date.now() })}>
                            Edit
                          </button>
                          <button
                            className={`${styles.link} ${styles.badText}`}
                            onClick={() => {
                              if (confirm(`Delete the category "${c.name}"?`)) guard(() => api("DELETE", `/projects/${projectId}/budget/categories/${c.id}`));
                            }}
                          >
                            Delete
                          </button>
                        </span>
                      </TD>
                    )}
                  </TR>
                ))}
              </TBody>
            </Table>

            <h2 className={styles.h2}>By department</h2>
            <Table caption="Budget by department">
              <THead>
                <TR>
                  <TH>Department</TH>
                  <TH className={styles.num}>Planned</TH>
                  <TH className={styles.num}>Spent</TH>
                  <TH className={styles.num}>Remaining</TH>
                </TR>
              </THead>
              <TBody>
                {budget.departments.map((d) => (
                  <TR key={d.department}>
                    <TD>{d.department}</TD>
                    <TD className={styles.num}>{money(d.plannedCents)}</TD>
                    <TD className={styles.num}>{money(d.actualCents)}</TD>
                    <TD className={`${styles.num} ${d.remainingCents < 0 ? styles.badText : ""}`}>{d.remainingCents < 0 ? `−${money(-d.remainingCents)}` : money(d.remainingCents)}</TD>
                  </TR>
                ))}
              </TBody>
            </Table>

            {budget.vendors.length > 0 && (
              <>
                <h2 className={styles.h2}>By vendor</h2>
                <Table caption="Spending by vendor">
                  <THead>
                    <TR>
                      <TH>Vendor</TH>
                      <TH className={styles.num}>Expenses</TH>
                      <TH className={styles.num}>Spent</TH>
                    </TR>
                  </THead>
                  <TBody>
                    {budget.vendors.map((v) => (
                      <TR key={v.vendor}>
                        <TD>{v.vendor}</TD>
                        <TD className={styles.num}>{v.count}</TD>
                        <TD className={styles.num}>{money(v.actualCents)}</TD>
                      </TR>
                    ))}
                  </TBody>
                </Table>
              </>
            )}
          </>
        ))}

      {tab === "expenses" && (
        <>
          <div className={styles.toolbar}>
            <label className={styles.muted} htmlFor="exp-filter">
              Category
            </label>
            <select id="exp-filter" value={filter} onChange={(e) => setFilter(e.target.value)}>
              <option value="">All categories</option>
              {budget.categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <span className={styles.muted}>
              {shown.length} expense{shown.length === 1 ? "" : "s"} · {money(shown.reduce((s, e) => s + e.amountCents, 0))}
            </span>
          </div>
          {shown.length === 0 ? (
            <EmptyState title="No expenses yet" description={editable ? "Add an expense when you spend money, and attach the receipt." : "Nothing has been recorded yet."} />
          ) : (
            <Table caption="Expenses">
              <THead>
                <TR>
                  <TH>Date</TH>
                  <TH>Description</TH>
                  <TH>Category</TH>
                  <TH>Vendor</TH>
                  <TH className={styles.num}>Amount</TH>
                  <TH>Receipt</TH>
                  {editable && <TH>
                    <span className="sr-only">Actions</span>
                  </TH>}
                </TR>
              </THead>
              <TBody>
                {shown.map((e) => (
                  <TR key={e.id}>
                    <TD>{e.spentOn}</TD>
                    <TD>
                      {e.description}
                      {e.notes && <div className={styles.muted}>{e.notes}</div>}
                    </TD>
                    <TD>{e.categoryName}</TD>
                    <TD>{e.vendor ?? "—"}</TD>
                    <TD className={styles.num}>{money(e.amountCents)}</TD>
                    <TD>{e.receipt ? <a href={`/api/projects/${projectId}/budget/expenses/${e.id}/receipt`}>{e.receipt.fileName}</a> : "—"}</TD>
                    {editable && (
                      <TD>
                        <span className={styles.actions}>
                          <button className={styles.link} onClick={() => setExp({ e, n: Date.now() })}>
                            Edit
                          </button>
                          <button
                            className={`${styles.link} ${styles.badText}`}
                            onClick={() => {
                              if (confirm("Delete this expense and its receipt?")) guard(() => api("DELETE", `/projects/${projectId}/budget/expenses/${e.id}`));
                            }}
                          >
                            Delete
                          </button>
                        </span>
                      </TD>
                    )}
                  </TR>
                ))}
              </TBody>
            </Table>
          )}
        </>
      )}

      {cat && <CategoryDialog key={cat.n} projectId={projectId} category={cat.c} currency={budget.currency} onClose={() => setCat(null)} onDone={() => { setCat(null); router.refresh(); }} />}
      {exp && <ExpenseDialog key={exp.n} projectId={projectId} expense={exp.e} budget={budget} onClose={() => setExp(null)} onDone={() => { setExp(null); router.refresh(); }} />}
      {currencyOpen && (
        <EntityDialog
          key="cur"
          open
          title="Budget currency"
          fields={[{ name: "currency", label: "Currency code", hint: "For example USD, EUR, GBP, INR. Existing amounts are not converted.", maxLength: 3, required: true }]}
          initial={{ currency: budget.currency }}
          onClose={() => setCurrencyOpen(false)}
          onSubmit={async (v) => {
            await api("PUT", `/projects/${projectId}/budget`, { currency: String(v.currency) });
            setCurrencyOpen(false);
            router.refresh();
          }}
        />
      )}
    </div>
  );
}

function CategoryDialog({ projectId, category, currency, onClose, onDone }: { projectId: string; category?: CategoryView; currency: string; onClose: () => void; onDone: () => void }) {
  const fields: FieldDef[] = [
    { name: "name", label: "Category name", required: true, maxLength: 80 },
    { name: "department", label: "Department", type: "select", options: DEPARTMENTS.map((d) => ({ value: d, label: d || "General" })), pair: true },
    { name: "planned", label: `Planned amount (${currency})`, hint: "For example 5000 or 5,000.50", pair: true },
    { name: "notes", label: "Notes", type: "textarea", maxLength: 1000 },
  ];
  return (
    <EntityDialog
      open
      title={category ? "Edit category" : "Add category"}
      fields={fields}
      initial={{ name: category?.name ?? "", department: category?.department ?? "", planned: category ? centsToInput(category.plannedCents) : "", notes: category?.notes ?? "" }}
      onClose={onClose}
      onSubmit={async (v) => {
        const planned = String(v.planned).trim() === "" ? 0 : parseMoney(String(v.planned));
        if (planned === null) throw new ApiError("Enter a valid amount.", 400, { planned: "Enter an amount like 5000 or 5,000.50." });
        const body = { name: v.name, department: String(v.department) || null, notes: String(v.notes).trim() || null, plannedCents: planned };
        if (category) await api("PATCH", `/projects/${projectId}/budget/categories/${category.id}`, body);
        else await api("POST", `/projects/${projectId}/budget/categories`, body);
        onDone();
      }}
    />
  );
}

function ExpenseDialog({ projectId, expense, budget, onClose, onDone }: { projectId: string; expense?: ExpenseView; budget: BudgetView; onClose: () => void; onDone: () => void }) {
  // undefined = leave the receipt alone, null = remove it, string = a newly uploaded file
  const [receipt, setReceipt] = useState<string | null | undefined>(undefined);
  const [receiptName, setReceiptName] = useState<string | null>(expense?.receipt?.fileName ?? null);
  const fields: FieldDef[] = [
    { name: "categoryId", label: "Category", type: "select", options: budget.categories.map((c) => ({ value: c.id, label: c.name })) },
    { name: "description", label: "Description", required: true, maxLength: 200 },
    { name: "amount", label: `Amount (${budget.currency})`, pair: true, required: true },
    { name: "spentOn", label: "Date", type: "date", pair: true },
    { name: "vendor", label: "Vendor", maxLength: 120 },
    { name: "notes", label: "Notes", type: "textarea", maxLength: 1000 },
  ];
  const receiptUi = (
    <div className={styles.receipt}>
      <strong>Receipt</strong>
      {receiptName ? (
        <div>
          {receiptName}{" "}
          <button type="button" className={styles.link} onClick={() => { setReceipt(null); setReceiptName(null); }}>
            Remove
          </button>
        </div>
      ) : (
        <span className={styles.muted}>No receipt attached.</span>
      )}
      <div className={styles.uploads}>
        <UploadField purpose="document" label="Attach PDF" onUploaded={(a) => { setReceipt(a.id); setReceiptName(a.fileName); }} />
        <UploadField purpose="media" label="Attach photo" onUploaded={(a) => { setReceipt(a.id); setReceiptName(a.fileName); }} />
      </div>
    </div>
  );
  return (
    <EntityDialog
      open
      title={expense ? "Edit expense" : "Add expense"}
      fields={fields}
      initial={{
        categoryId: expense?.categoryId ?? budget.categories[0]?.id ?? "",
        description: expense?.description ?? "",
        amount: expense ? centsToInput(expense.amountCents) : "",
        spentOn: expense?.spentOn ?? new Date().toISOString().slice(0, 10),
        vendor: expense?.vendor ?? "",
        notes: expense?.notes ?? "",
      }}
      extra={receiptUi}
      onClose={onClose}
      onSubmit={async (v: Values) => {
        const cents = parseMoney(String(v.amount));
        if (cents === null) throw new ApiError("Enter a valid amount.", 400, { amount: "Enter an amount like 120 or 1,200.50." });
        const body: Record<string, unknown> = { categoryId: v.categoryId, description: v.description, amountCents: cents, spentOn: v.spentOn, vendor: String(v.vendor).trim() || null, notes: String(v.notes).trim() || null };
        if (receipt !== undefined) body.receiptAssetId = receipt;
        if (expense) await api("PATCH", `/projects/${projectId}/budget/expenses/${expense.id}`, body);
        else await api("POST", `/projects/${projectId}/budget/expenses`, body);
        onDone();
      }}
    />
  );
}
