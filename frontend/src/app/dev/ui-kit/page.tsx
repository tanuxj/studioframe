import { notFound } from "next/navigation";
import { UiKitDemo } from "./demo";

// Development-only style guide for the shared UI kit. Not available in production builds.
export default function UiKitPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <UiKitDemo />;
}
