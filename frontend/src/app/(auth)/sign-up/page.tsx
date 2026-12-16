import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Skeleton } from "@/components/feedback/skeleton";
import { getCurrentUser } from "@/lib/backend/session";
import { safeNext } from "@/server/auth/redirect";
import { AuthCard } from "@/modules/auth/ui/auth-card";
import { SignUpForm } from "@/modules/auth/ui/forms";

export const metadata = { title: "Create account · StudioFrame" };

async function SignUpContent({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;
  const target = safeNext(next);
  if (await getCurrentUser()) redirect(target);
  return (
    <AuthCard
      title="Create your account"
      subtitle="Start planning your next production."
    >
      <SignUpForm next={next ? target : undefined} />
    </AuthCard>
  );
}

export default function SignUpPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <Skeleton width="100%" height={420} style={{ maxWidth: 355 }} />
      }
    >
      <SignUpContent searchParams={searchParams} />
    </Suspense>
  );
}
