import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth/current-user";
import { AuthCard } from "@/modules/auth/ui/auth-card";
import { SignInForm } from "@/modules/auth/ui/forms";

export const metadata = { title: "Sign in · StudioFrame" };

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ reset?: string }> }) {
  if (await getCurrentUser()) redirect("/home");
  const { reset } = await searchParams;
  return (
    <AuthCard title="Sign in" subtitle="Welcome back.">
      <SignInForm resetDone={reset === "1"} />
    </AuthCard>
  );
}
