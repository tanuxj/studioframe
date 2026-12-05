import type { MediaView } from "@/modules/media/service";
import type { UploadPurpose } from "@/modules/media/validation";

type Envelope<T> = { data: T } | { error: { message: string } };

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, { ...init, headers: { "Content-Type": "application/json", ...init?.headers } });
  const body = (await res.json().catch(() => null)) as Envelope<T> | null;
  if (!res.ok || !body || "error" in body) throw new Error(body && "error" in body ? body.error.message : "The request failed.");
  return body.data;
}

/**
 * Browser upload: ask the server for a signed URL, PUT the bytes straight to object storage, then have the
 * server verify the stored object. Storage credentials never reach the browser.
 */
export async function uploadFile(file: File, purpose: UploadPurpose, onProgress?: (fraction: number) => void): Promise<MediaView> {
  const ticket = await api<{ intentId: string; url: string; headers: Record<string, string> }>("/api/media/uploads", {
    method: "POST",
    body: JSON.stringify({ purpose, fileName: file.name, contentType: file.type, size: file.size }),
  });

  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", ticket.url);
    for (const [k, v] of Object.entries(ticket.headers)) xhr.setRequestHeader(k, v);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(e.loaded / e.total);
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error("The upload was refused by storage.")));
    xhr.onerror = () => reject(new Error("The upload could not reach storage. Check your connection and try again."));
    xhr.send(file);
  });

  return api<MediaView>(`/api/media/uploads/${ticket.intentId}/confirm`, { method: "POST" });
}
