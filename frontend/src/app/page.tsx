import { redirect } from "next/navigation";

// The marketing landing page comes later; for now the app starts at Home.
export default function RootPage() {
  redirect("/home");
}
