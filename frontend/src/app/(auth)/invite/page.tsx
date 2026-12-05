import Link from "next/link";
import { redirect } from "next/navigation";
import { Banner } from "@/components/feedback/banner";
import { getCurrentUser } from "@/lib/backend/session";
import { ROLE_LABELS, type Role } from "@/server/permissions/defaults";
import { AuthCard } from "@/modules/auth/ui/auth-card";
import { previewInvitation } from "@/lib/backend/organizations";
import { AcceptInvitationForm } from "@/modules/organizations/ui/forms";

export const metadata = { title: "Invitation · StudioFrame", robots: { index: false } };

export default async function InvitePage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  const invalid = (
    <AuthCard title="Invitation not available">
      <Banner tone="error">This invitation link is invalid, has expired, or was withdrawn. Ask the person who invited you to send a new one.</Banner>
      <Link href="/home">Go to StudioFrame</Link>
    </AuthCard>
  );
  if (!token) return invalid;

  const user = await getCurrentUser();
  // Signed out: sign in (or sign up) first, then come straight back here.
  if (!user) redirect(`/sign-in?next=${encodeURIComponent(`/invite?token=${token}`)}`);

  const invite = await previewInvitation(token);
  if (!invite) return invalid;

  return (
    <AuthCard title={`Join ${invite.organizationName}`} subtitle={`You were invited as ${ROLE_LABELS[invite.role as Role]}.`}>
      {invite.email.toLowerCase() !== user.email.toLowerCase() ? (
        <Banner tone="warning">
          This invitation was sent to {invite.email}, but you are signed in as {user.email}. Sign in with {invite.email} to accept it.
        </Banner>
      ) : !user.emailVerified ? (
        <Banner tone="warning">Confirm your email address first (we sent you a link), then open this invitation again.</Banner>
      ) : (
        <AcceptInvitationForm token={token} organizationName={invite.organizationName} />
      )}
    </AuthCard>
  );
}
