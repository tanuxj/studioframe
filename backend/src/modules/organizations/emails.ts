import { appUrl, getMailer } from "@/server/email/mailer";
import { ROLE_LABELS, type Role } from "@/server/permissions/defaults";

export async function sendInvitationEmail(v: { to: string; inviterName: string; organizationName: string; role: Role; token: string }) {
  const link = `${appUrl()}/invite?token=${encodeURIComponent(v.token)}`;
  await getMailer().send({
    to: v.to,
    subject: `${v.inviterName} invited you to ${v.organizationName} on StudioFrame`,
    text: `${v.inviterName} invited you to join ${v.organizationName} as ${ROLE_LABELS[v.role]}.\n\nAccept the invitation:\n${link}\n\nSign in (or create an account) with this email address, ${v.to}. The link works once and expires in 7 days.`,
  });
}
