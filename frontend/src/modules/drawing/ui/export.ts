import { drawingToSvg, imageAssetIds, type DrawingDoc } from "@/modules/drawing/model";

export const mediaHref = (assetId: string): string => `/api/media/${encodeURIComponent(assetId)}/download`;

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new Error("Could not read an image."));
    r.readAsDataURL(blob);
  });
}

/** SVG with its reference images embedded, so the file stands alone. Images that cannot be fetched are left out. */
export async function drawingToStandaloneSvg(doc: DrawingDoc): Promise<string> {
  const urls = new Map<string, string>();
  await Promise.all(
    imageAssetIds(doc).map(async (id) => {
      try {
        const res = await fetch(mediaHref(id));
        if (res.ok) urls.set(id, await blobToDataUrl(await res.blob()));
      } catch {
        /* skipped: exports what it can */
      }
    }),
  );
  return drawingToSvg(doc, (id) => urls.get(id) ?? null);
}

/** Render a drawing to a PNG at the canvas's own resolution. */
export async function drawingToPng(doc: DrawingDoc): Promise<Blob> {
  const svg = await drawingToStandaloneSvg(doc);
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("Could not render the frame."));
      img.src = url;
    });
    const canvas = document.createElement("canvas");
    canvas.width = doc.width;
    canvas.height = doc.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Could not render the frame.");
    ctx.drawImage(img, 0, 0, doc.width, doc.height);
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not render the frame."))), "image/png"));
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function download(blob: Blob, fileName: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export const safeFileName = (s: string) => s.replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "-").slice(0, 60) || "frame";
