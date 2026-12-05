"use client";

import { useId, useRef, useState } from "react";
import { Banner } from "@/components/feedback/banner";
import { Button } from "@/components/ui/button";
import { UPLOAD_RULES, type UploadPurpose } from "@/modules/media/validation";
import { uploadFile } from "./upload-client";
import type { MediaView } from "@/modules/media/service";

/** Pick a file, upload it, report the resulting asset. Validates type and size before any network call. */
export function UploadField({ purpose, label, onUploaded }: { purpose: UploadPurpose; label: string; onUploaded: (asset: MediaView) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const rule = UPLOAD_RULES[purpose];

  async function onPick(file: File | undefined) {
    if (!file) return;
    setError(null);
    if (!(rule.types as readonly string[]).includes(file.type)) return setError("This file type is not allowed here.");
    if (file.size > rule.maxBytes) return setError(`The file is too large (limit ${Math.round(rule.maxBytes / 1048576)} MB).`);
    setBusy(true);
    setProgress(0);
    try {
      onUploaded(await uploadFile(file, purpose, setProgress));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed.");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)", alignItems: "flex-start" }}>
      <input id={id} ref={input} type="file" hidden accept={rule.types.join(",")} onChange={(e) => onPick(e.target.files?.[0])} />
      <Button loading={busy} onClick={() => input.current?.click()}>
        {busy ? `Uploading ${Math.round(progress * 100)}%` : label}
      </Button>
      {error && <Banner tone="error">{error}</Banner>}
    </div>
  );
}
