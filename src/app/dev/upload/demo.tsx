"use client";

import { useState } from "react";
import { UploadField } from "@/modules/media/ui/upload-field";
import type { MediaView } from "@/modules/media/service";

export function UploadDemo() {
  const [asset, setAsset] = useState<MediaView | null>(null);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
      <UploadField purpose="project_cover" label="Choose a cover image" onUploaded={setAsset} />
      {asset && (
        <div data-testid="uploaded">
          <p>
            Uploaded <strong>{asset.fileName}</strong> ({asset.size} bytes)
          </p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/api/media/${asset.id}/download`} alt="Uploaded file" style={{ maxWidth: 240, borderRadius: 8 }} />
        </div>
      )}
    </div>
  );
}
