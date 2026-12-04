import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth/current-user";
import { safeNext } from "@/server/auth/redirect";
import { AuthCard } from "@/modules/auth/ui/auth-card";
import { SignUpForm } from "@/modules/auth/ui/forms";

export const metadata = { title: "Create account · StudioFrame" };

export default async function SignUpPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const target = safeNext(next);
  if (await getCurrentUser()) redirect(target);
  return (
    <AuthCard title="Create your account" subtitle="Start planning your next production.">
      <SignUpForm next={next ? target : undefined} />
    </AuthCard>
  );
}
