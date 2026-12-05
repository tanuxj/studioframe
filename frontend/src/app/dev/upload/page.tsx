import { notFound } from "next/navigation";
import { UploadDemo } from "./demo";

// Development-only harness for the browser-direct upload path. Not available in production builds.
export default function UploadPreview() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <main style={{ maxWidth: 640, margin: "0 auto", padding: "var(--space-6) var(--space-5)" }}>
      <h1>Upload check (dev)</h1>
      <p>Sign in first, then upload an image. It goes browser to storage with a signed URL, then the server verifies it.</p>
      <UploadDemo />
    </main>
  );
}
