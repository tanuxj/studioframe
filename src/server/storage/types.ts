export type UploadAuthorization = { url: string; headers: Record<string, string>; objectKey: string; expiresAt: Date };
export type ObjectHead = { size: number; contentType: string | null };

/** The only storage surface the rest of the app sees. Implemented by src/server/storage/r2. */
export interface StorageAdapter {
  createUploadAuthorization(input: { objectKey: string; contentType: string; size: number; ttlSeconds?: number }): Promise<UploadAuthorization>;
  headObject(objectKey: string): Promise<ObjectHead | null>;
  createDownloadUrl(objectKey: string, opts?: { ttlSeconds?: number; fileName?: string; contentType?: string }): Promise<string>;
  deleteObject(objectKey: string): Promise<void>;
  ensureBucket(): Promise<void>;
  /** Allow the browser (at `origin`) to PUT/GET directly. */
  configureCors(origin: string): Promise<void>;
}
