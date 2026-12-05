import Link from "next/link";
import { Banner } from "@/components/feedback/banner";
import { AuthCard } from "@/modules/auth/ui/auth-card";
import { VerifyEmailForm } from "@/modules/auth/ui/forms";

export const metadata = { title: "Confirm your email · StudioFrame", robots: { index: false } };

export default async function VerifyEmailPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  return (
    <AuthCard title="Confirm your email">
      {token ? (
        <VerifyEmailForm token={token} />
      ) : (
        <>
          <Banner tone="error">This confirmation link is incomplete.</Banner>
          <Link href="/home">Go to StudioFrame</Link>
        </>
      )}
    </AuthCard>
  );
}
