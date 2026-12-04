import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth/current-user";
import { safeNext } from "@/server/auth/redirect";
import { AuthCard } from "@/modules/auth/ui/auth-card";
import { SignInForm } from "@/modules/auth/ui/forms";

export const metadata = { title: "Sign in · StudioFrame" };

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ reset?: string; next?: string }> }) {
  const { reset, next } = await searchParams;
  const target = safeNext(next);
  if (await getCurrentUser()) redirect(target);
  return (
    <AuthCard title="Sign in" subtitle="Welcome back.">
      <SignInForm resetDone={reset === "1"} next={next ? target : undefined} />
    </AuthCard>
  );
}
