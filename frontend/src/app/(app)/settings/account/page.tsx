import { Suspense } from "react";
import { requireUser } from "@/lib/backend/session";
import { listSessions } from "@/lib/backend/account";
import { ChangePasswordForm, SignOutDeviceButton, SignOutOthersButton } from "@/modules/auth/ui/account-forms";
import styles from "@/modules/organizations/ui/organizations.module.css";

export const metadata = { title: "Account · StudioFrame" };

const when = (d: Date) => d.toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }) + " UTC";

async function Account() {
  const user = await requireUser();
  const sessions = await listSessions();
  return (
    <div className={styles.page}>
      <section className={styles.section} aria-labelledby="acct-details">
        <h2 id="acct-details">Your account</h2>
        <p className={styles.muted}>
          {user.name} · {user.email}
        </p>
      </section>
      <section className={styles.section} aria-labelledby="acct-password">
        <h2 id="acct-password">Change password</h2>
        <p className={styles.muted}>Changing it signs out every other device.</p>
        <ChangePasswordForm />
      </section>
      <section className={styles.section} aria-labelledby="acct-devices">
        <h2 id="acct-devices">Where you are signed in</h2>
        <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: "var(--space-3)" }} data-testid="sessions">
          {sessions.map((s) => (
            <li key={s.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "var(--space-3)", flexWrap: "wrap" }}>
              <span>
                <strong>{s.device}</strong>
                {s.current && " (this device)"}
                <br />
                <span className={styles.muted}>
                  {s.ip ? `${s.ip} · ` : ""}last active {when(s.lastSeenAt)}
                </span>
              </span>
              {!s.current && <SignOutDeviceButton sessionId={s.id} device={s.device} />}
            </li>
          ))}
        </ul>
        {sessions.length > 1 && (
          <div>
            <SignOutOthersButton />
          </div>
        )}
      </section>
    </div>
  );
}

export default function AccountPage() {
  return (
    <Suspense>
      <Account />
    </Suspense>
  );
}
