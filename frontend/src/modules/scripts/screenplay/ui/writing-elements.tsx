"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Check,
  ChevronDown,
  ListTree,
  LoaderCircle,
  Plus,
  RefreshCw,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Field, Input, Select } from "@/components/forms/field";
import { breakdownApi } from "@/modules/breakdown/ui/breakdown-api";
import {
  CATEGORIES,
  elementKey,
  type CategoryKey,
} from "@/modules/breakdown/categories";
import type { BreakdownView } from "@/modules/breakdown/service";
import { suggestBreakdown } from "@/modules/breakdown/suggest";
import type { ScreenplayDoc } from "@/modules/scripts/screenplay/model";
import styles from "./story-tools.module.css";

export function WritingElements({
  doc,
  sceneId,
  projectId,
  scriptId,
  editable,
  saveFirst,
}: {
  doc: ScreenplayDoc;
  sceneId: string | null;
  projectId: string;
  scriptId: string;
  editable: boolean;
  saveFirst: () => Promise<boolean>;
}) {
  const api = useMemo(
    () => breakdownApi(projectId, scriptId),
    [projectId, scriptId],
  );
  const [data, setData] = useState<BreakdownView | null>(null);
  const [attempt, setAttempt] = useState(0),
    [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false),
    [notice, setNotice] = useState("");
  const [category, setCategory] = useState<CategoryKey>("props"),
    [name, setName] = useState("");
  useEffect(() => {
    let live = true;
    void api
      .get()
      .then((value) => {
        if (live) setData(value);
      })
      .catch((reason) => {
        if (live)
          setError(
            reason instanceof Error
              ? reason.message
              : "Scene elements could not be loaded.",
          );
      });
    return () => {
      live = false;
    };
  }, [api, attempt]);
  const elements = new Map(
    data?.elements.map((element) => [element.id, element]),
  );
  const items =
    data?.items.filter((item) => item.sceneBlockId === sceneId) ?? [];
  const existing = new Set(
    data?.items.flatMap((item) => {
      const element = elements.get(item.elementId);
      return element
        ? [
            `${item.sceneBlockId}|${element.category}|${elementKey(element.name)}`,
          ]
        : [];
    }),
  );
  const suggestions = suggestBreakdown(doc, existing).filter(
    (s) => s.sceneBlockId === sceneId,
  );
  const run = async (action: () => Promise<unknown>, done: string) => {
    if (busy || !editable) return;
    setBusy(true);
    setError(null);
    setNotice("");
    try {
      if (!(await saveFirst()))
        throw Error(
          "Save your latest script changes before updating scene elements.",
        );
      await action();
      setData(await api.get());
      setNotice(done);
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "The element could not be updated. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  };
  if (!sceneId)
    return (
      <div className={styles.empty}>
        <ListTree size={24} />
        <h3>From story to set</h3>
        <p>
          Click inside a scene to see its elements and add production details.
        </p>
      </div>
    );
  return (
    <div className={styles.fields}>
      <div className={styles.intro}>
        <h3>What this scene needs</h3>
        <p>
          Keep props, cast, locations, and other essentials connected to the
          page.
        </p>
      </div>
      {error && (
        <div className={styles.error} role="alert">
          <p>{error}</p>
          <button
            type="button"
            onClick={() => {
              setError(null);
              setAttempt((n) => n + 1);
            }}
          >
            <RefreshCw size={12} />
            Try again
          </button>
        </div>
      )}
      {notice && (
        <p className={styles.notice} role="status">
          <Check size={12} />
          {notice}
        </p>
      )}
      {!data && !error ? (
        <div className={styles.loading} role="status">
          <LoaderCircle size={16} />
          Loading scene elements…
        </div>
      ) : (
        data && (
          <>
            <section className={styles.section}>
              <h4>
                Added to this scene<span>{items.length}</span>
              </h4>
              <ul className={styles.elementList}>
                {items.map((item) => {
                  const element = elements.get(item.elementId);
                  if (!element) return null;
                  const info = CATEGORIES.find(
                    (c) => c.key === element.category,
                  );
                  return (
                    <li key={item.id}>
                      <span
                        className={styles.categoryDot}
                        style={{ background: info?.color ?? "#7d8590" }}
                      />
                      <div>
                        <strong>{element.name}</strong>
                        <small>{info?.label ?? element.category}</small>
                      </div>
                      <input
                        key={`${item.id}-${item.quantity}`}
                        aria-label={`Quantity of ${element.name}`}
                        type="number"
                        min={1}
                        max={999}
                        defaultValue={item.quantity}
                        disabled={!editable || busy}
                        onBlur={(event) => {
                          const quantity = Math.max(
                            1,
                            Math.min(
                              999,
                              Math.round(Number(event.target.value) || 1),
                            ),
                          );
                          event.target.value = String(quantity);
                          if (quantity !== item.quantity)
                            void run(
                              () => api.updateItem(item.id, { quantity }),
                              "Quantity updated.",
                            );
                        }}
                      />
                      {editable && (
                        <IconButton
                          label={`Remove ${element.name} from this scene`}
                          disabled={busy}
                          onClick={() =>
                            void run(
                              () => api.removeItem(item.id),
                              "Element removed from this scene.",
                            )
                          }
                        >
                          <X size={13} />
                        </IconButton>
                      )}
                    </li>
                  );
                })}
              </ul>
              {!items.length && (
                <p className={styles.emptyCard}>
                  No elements added yet. Add one below or review a suggestion.
                </p>
              )}
            </section>
            {editable && (
              <form
                className={styles.addElement}
                onSubmit={(event) => {
                  event.preventDefault();
                  const clean = name.trim();
                  if (!clean) return;
                  const targetScene = sceneId;
                  void run(async () => {
                    await api.accept([
                      { sceneBlockId: targetScene, category, name: clean },
                    ]);
                    setName("");
                  }, "Element added to this scene.");
                }}
              >
                <h4>
                  <Plus size={13} />
                  Add an element
                </h4>
                <Field label="Element category">
                  <Select
                    disabled={busy}
                    value={category}
                    onChange={(event) =>
                      setCategory(event.target.value as CategoryKey)
                    }
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c.key} value={c.key}>
                        {c.label}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Element name">
                  <Input
                    disabled={busy}
                    required
                    maxLength={120}
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    placeholder="A folded map, a blue car…"
                    list={`scene-elements-${scriptId}`}
                  />
                </Field>
                <datalist id={`scene-elements-${scriptId}`}>
                  {data.elements
                    .filter((element) => element.category === category)
                    .map((element) => (
                      <option key={element.id} value={element.name} />
                    ))}
                </datalist>
                <Button type="submit" disabled={!name.trim() || busy}>
                  {busy ? (
                    <LoaderCircle size={13} className={styles.spin} />
                  ) : (
                    <Plus size={13} />
                  )}
                  Add to scene
                </Button>
              </form>
            )}
            {suggestions.length > 0 && (
              <details className={styles.details} open>
                <summary>
                  Suggested from the script<span>{suggestions.length}</span>
                  <ChevronDown size={13} />
                </summary>
                <p className={styles.muted}>
                  Review these before adding them to production.
                </p>
                <ul className={styles.suggestions}>
                  {suggestions.map((suggestion) => (
                    <li
                      key={`${suggestion.category}-${elementKey(suggestion.name)}`}
                    >
                      <span
                        className={styles.categoryDot}
                        style={{
                          background: CATEGORIES.find(
                            (c) => c.key === suggestion.category,
                          )?.color,
                        }}
                      />
                      <div>
                        <strong>{suggestion.name}</strong>
                        <small>
                          {
                            CATEGORIES.find(
                              (c) => c.key === suggestion.category,
                            )?.label
                          }{" "}
                          · {suggestion.reason}
                        </small>
                      </div>
                      {editable && (
                        <IconButton
                          label={`Add ${suggestion.name} to this scene`}
                          disabled={busy}
                          onClick={() =>
                            void run(
                              () => api.accept([suggestion]),
                              "Suggested element added.",
                            )
                          }
                        >
                          <Plus size={14} />
                        </IconButton>
                      )}
                    </li>
                  ))}
                </ul>
              </details>
            )}
            {!editable && (
              <p className={styles.muted}>
                You have view access to this production breakdown.
              </p>
            )}
          </>
        )
      )}
    </div>
  );
}
