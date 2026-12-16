"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Textarea } from "@/components/forms/field";
import { Banner } from "@/components/feedback/banner";

/** Existing project-wide notes remain accessible alongside the draft's character profile. */
export function SharedCharacterNote({
  projectId,
  name,
  editable,
  standalone = false,
}: {
  projectId: string;
  name: string;
  editable: boolean;
  standalone?: boolean;
}) {
  const [note, setNote] = useState<string | null>(null),
    [message, setMessage] = useState<string | null>(null),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    fetch(`/api/projects/${projectId}/character-notes`, {
      headers: { accept: "application/json" },
    })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok)
          throw Error(body.error?.message ?? "Could not load shared notes.");
        if (live) setNote(body.data?.[name] ?? "");
      })
      .catch((error) => {
        if (live)
          setMessage(
            error instanceof Error
              ? error.message
              : "Could not load shared notes.",
          );
      });
    return () => {
      live = false;
    };
  }, [projectId, name]);
  const save = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch(
        `/api/projects/${projectId}/character-notes`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name, notes: note ?? "" }),
        },
      );
      const body = await response.json();
      if (!response.ok)
        throw Error(
          body.error?.message ?? "The shared note could not be saved.",
        );
      setNote(body.data.notes);
      setMessage("Shared note saved.");
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "The shared note could not be saved.",
      );
    } finally {
      setBusy(false);
    }
  };
  const content = (
    <>
      {!standalone && (
        <summary
          style={{
            fontSize: 11,
            color: "var(--color-text-muted)",
            cursor: "pointer",
          }}
        >
          Shared project note
        </summary>
      )}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 12,
          paddingTop: 14,
        }}
      >
        <Field
          label={`Shared note for ${name}`}
          hint="Available across the project's scripts. Excluded from screenplay exports."
        >
          <Textarea
            rows={4}
            disabled={!editable || note === null}
            value={note ?? ""}
            maxLength={4000}
            onChange={(e) => setNote(e.target.value)}
          />
        </Field>
        {editable && (
          <Button loading={busy} disabled={note === null} onClick={save}>
            Save shared note
          </Button>
        )}
        {message && <Banner>{message}</Banner>}
      </div>
    </>
  );
  return standalone ? <div>{content}</div> : <details>{content}</details>;
}
