import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Skeleton } from "@/components/feedback/skeleton";
import { getCurrentUser } from "@/lib/backend/session";
import { safeNext } from "@/server/auth/redirect";
import { AuthCard } from "@/modules/auth/ui/auth-card";
import { SignInForm } from "@/modules/auth/ui/forms";

export const metadata = { title: "Sign in · StudioFrame" };

async function SignInContent({
  searchParams,
}: {
  searchParams: Promise<{ reset?: string; next?: string }>;
}) {
  const { reset, next } = await searchParams;
  const target = safeNext(next);
  if (await getCurrentUser()) redirect(target);
  return (
    <AuthCard title="Sign in" subtitle="Welcome back.">
      <SignInForm resetDone={reset === "1"} next={next ? target : undefined} />
    </AuthCard>
  );
}

export default function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ reset?: string; next?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <Skeleton width="100%" height={340} style={{ maxWidth: 355 }} />
      }
    >
      <SignInContent searchParams={searchParams} />
    </Suspense>
  );
}
