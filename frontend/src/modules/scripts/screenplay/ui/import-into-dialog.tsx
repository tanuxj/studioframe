"use client";

import { useRef, useState } from "react";
import { Banner } from "@/components/feedback/banner";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/dialogs/dialog";

const MAX_BYTES = 2_000_000;
type Mode = "append" | "replace";

/**
 * Bring a Fountain or Final Draft file into the screenplay that is open: after the last scene, or replacing everything.
 * The server keeps the old text in the version history either way. The page reloads afterwards to show the result.
 */
export function ImportIntoDialog({ open, onClose, scriptId, saveFirst }: { open: boolean; onClose: () => void; scriptId: string; saveFirst: () => Promise<boolean> }) {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [mode, setMode] = useState<Mode>("append");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const close = () => {
    if (busy) return;
    setFile(null);
    setError(null);
    setMode("append");
    onClose();
  };

  const choose = (f: File | undefined) => {
    setError(null);
    if (!f) return setFile(null);
    const name = f.name.toLowerCase();
    if (!(name.endsWith(".fdx") || name.endsWith(".fountain") || name.endsWith(".txt") || name.endsWith(".spmd"))) {
      setFile(null);
      return setError("Choose a .fountain, .txt or .fdx file.");
    }
    if (f.size > MAX_BYTES) {
      setFile(null);
      return setError("That file is too large to import (2 MB at most).");
    }
    setFile(f);
  };

  const run = async () => {
    if (!file) return setError("Choose a file first.");
    setBusy(true);
    setError(null);
    try {
      if (!(await saveFirst())) throw new Error("Your latest changes could not be saved, so nothing was imported.");
      const format = file.name.toLowerCase().endsWith(".fdx") ? "fdx" : "fountain";
      const res = await fetch(`/api/scripts/${scriptId}/import`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ format, text: await file.text(), mode }) });
      const body = (await res.json().catch(() => null)) as { data?: unknown; error?: { message?: string } } | null;
      if (!res.ok || !body?.data) throw new Error(body?.error?.message ?? "The import failed.");
      window.location.reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : "The import failed.");
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={close}
      title="Import into this screenplay"
      actions={
        <>
          <Button onClick={close} disabled={busy}>
            Cancel
          </Button>
          <Button variant="primary" loading={busy} onClick={run} data-testid="import-into-confirm">
            Import
          </Button>
        </>
      }
    >
      {error && <Banner tone="error">{error}</Banner>}
      <p>Fountain (.fountain, .txt) or Final Draft (.fdx). The version you have now stays in the version history.</p>
      <div>
        <input ref={input} type="file" accept=".fountain,.txt,.spmd,.fdx" hidden data-testid="import-into-file" aria-label="Screenplay file to import" onChange={(e) => choose(e.target.files?.[0])} />
        <Button onClick={() => input.current?.click()}>{file ? "Choose another file" : "Choose a file"}</Button>
        {file && <span style={{ marginLeft: "var(--space-2)", color: "var(--color-text-muted)" }}>{file.name}</span>}
      </div>
      <fieldset style={{ border: 0, padding: 0, margin: "var(--space-3) 0 0", display: "grid", gap: "var(--space-2)" }}>
        <legend style={{ padding: 0, fontWeight: 600 }}>What should happen to the script?</legend>
        <label style={{ display: "flex", gap: "var(--space-2)", alignItems: "center" }}>
          <input type="radio" name="import-mode" checked={mode === "append"} onChange={() => setMode("append")} /> Add it after the last scene
        </label>
        <label style={{ display: "flex", gap: "var(--space-2)", alignItems: "center" }}>
          <input type="radio" name="import-mode" checked={mode === "replace"} onChange={() => setMode("replace")} /> Replace everything in this script
        </label>
      </fieldset>
    </Dialog>
  );
}
