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

export async function sendEmailChangeLink(to: string, name: string, token: string) {
  const link = `${appUrl()}/verify-email?token=${encodeURIComponent(token)}`;
  await getMailer().send({
    to,
    subject: "Confirm your new StudioFrame email",
    text: `Hi ${name},\n\nConfirm that this is your new email address for StudioFrame:\n${link}\n\nThis link works once and expires in 1 hour. Until you confirm, your account keeps using the old address. If you did not ask for this, ignore this message.`,
  });
}

export async function sendEmailChangedNotice(to: string, name: string, newEmail: string) {
  await getMailer().send({
    to,
    subject: "Your StudioFrame email was changed",
    text: `Hi ${name},\n\nThe email address on your StudioFrame account was changed to ${newEmail}. If this was not you, reset your password right away and contact your workspace owner.`,
  });
}
