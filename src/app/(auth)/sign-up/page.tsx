import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth/current-user";
import { AuthCard } from "@/modules/auth/ui/auth-card";
import { SignUpForm } from "@/modules/auth/ui/forms";

export const metadata = { title: "Create account · StudioFrame" };

export default async function SignUpPage() {
  if (await getCurrentUser()) redirect("/home");
  return (
    <AuthCard title="Create your account" subtitle="Start planning your next production.">
      <SignUpForm />
    </AuthCard>
  );
}
