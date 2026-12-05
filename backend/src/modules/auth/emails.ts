import { appUrl, getMailer } from "@/server/email/mailer";

export async function sendVerificationEmail(to: string, name: string, token: string) {
  const link = `${appUrl()}/verify-email?token=${encodeURIComponent(token)}`;
  await getMailer().send({
    to,
    subject: "Confirm your StudioFrame email",
    text: `Hi ${name},\n\nConfirm your email address to finish setting up your account:\n${link}\n\nThis link works once and expires in 24 hours. If you did not create an account, you can ignore this message.`,
  });
}

export async function sendPasswordResetEmail(to: string, name: string, token: string) {
  const link = `${appUrl()}/reset-password?token=${encodeURIComponent(token)}`;
  await getMailer().send({
    to,
    subject: "Reset your StudioFrame password",
    text: `Hi ${name},\n\nUse this link to choose a new password:\n${link}\n\nThis link works once and expires in 1 hour. If you did not ask for this, you can ignore this message; your password has not changed.`,
  });
}
