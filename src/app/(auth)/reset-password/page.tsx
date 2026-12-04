import Link from "next/link";
import { Banner } from "@/components/feedback/banner";
import { AuthCard } from "@/modules/auth/ui/auth-card";
import { ResetPasswordForm } from "@/modules/auth/ui/forms";

export const metadata = { title: "Choose a new password · StudioFrame", robots: { index: false } };

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  return (
    <AuthCard title="Choose a new password">
      {token ? (
        <ResetPasswordForm token={token} />
      ) : (
        <>
          <Banner tone="error">This reset link is incomplete.</Banner>
          <Link href="/forgot-password">Request a new link</Link>
        </>
      )}
    </AuthCard>
  );
}
