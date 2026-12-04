export type Mail = { to: string; subject: string; text: string };

export interface Mailer {
  send(mail: Mail): Promise<void>;
}

/** Development transport: prints the message so links can be copied from the server log. */
export const consoleMailer: Mailer = {
  async send(mail) {
    console.log(`\n--- email to ${mail.to} ---\nSubject: ${mail.subject}\n\n${mail.text}\n--- end email ---\n`);
  },
};

let current: Mailer = consoleMailer;

export function getMailer(): Mailer {
  return current;
}

/** Swap the transport (tests, or a real provider once one is chosen). */
export function setMailer(mailer: Mailer): void {
  current = mailer;
}

export function appUrl(): string {
  return (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
}
