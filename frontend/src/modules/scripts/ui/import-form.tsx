"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Banner } from "@/components/feedback/banner";
import { Button } from "@/components/ui/button";

const MAX_BYTES = 2_000_000;

/** Pick a .fountain, .txt or .fdx file; the text is read here and the server parses, validates and creates the screenplay. */
export function ImportScreenplayForm({ projectId }: { projectId: string }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    const name = file.name.toLowerCase();
    const format = name.endsWith(".fdx") ? "fdx" : name.endsWith(".fountain") || name.endsWith(".txt") || name.endsWith(".spmd") ? "fountain" : null;
    if (!format) return setError("Choose a .fountain, .txt or .fdx file.");
    if (file.size > MAX_BYTES) return setError("That file is too large to import (2 MB at most).");
    setBusy(true);
    try {
      const text = await file.text();
      const res = await fetch(`/api/projects/${projectId}/scripts/import`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ format, text }) });
      const body = (await res.json().catch(() => null)) as { data?: { id: string }; error?: { message?: string } } | null;
      if (!res.ok || !body?.data) throw new Error(body?.error?.message ?? "The import failed.");
      router.push(`/projects/${projectId}/screenplay/${body.data.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "The import failed.");
      setBusy(false);
    } finally {
      if (input.current) input.current.value = "";
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)", maxWidth: 420 }}>
      {error && <Banner tone="error">{error}</Banner>}
      <div>
        <input ref={input} type="file" accept=".fountain,.txt,.spmd,.fdx" hidden data-testid="import-file" onChange={(e) => void pick(e.target.files?.[0])} aria-label="Screenplay file to import" />
        <Button loading={busy} onClick={() => input.current?.click()} data-testid="import-button">
          Import a script
        </Button>
      </div>
      <span style={{ color: "var(--color-text-muted)", fontSize: "var(--text-meta)" }}>Fountain (.fountain, .txt) or Final Draft (.fdx). It becomes a new screenplay; nothing existing is changed.</span>
    </div>
  );
}
