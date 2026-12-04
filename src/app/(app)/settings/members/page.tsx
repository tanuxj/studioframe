import { Suspense } from "react";
import { EmptyState } from "@/components/feedback/empty-state";
import { Table, TBody, TD, TH, THead, TR } from "@/components/tables/table";
import { requireActiveOrganization } from "@/server/auth/active-org";
import { ROLES, ROLE_LABELS, roleHas, type Role } from "@/server/permissions/defaults";
import { formatDate } from "@/lib/formatters/date";
import { listInvitations, listMembers } from "@/modules/organizations/service";
import { InviteForm, RemoveMemberButton, RevokeInvitationButton, RoleSelect } from "@/modules/organizations/ui/forms";
import styles from "@/modules/organizations/ui/organizations.module.css";

export const metadata = { title: "Members · StudioFrame" };

async function Members() {
  const { user, org } = await requireActiveOrganization();
  const me = org.role;
  if (!roleHas(me, "members:view")) {
    return <EmptyState title="You do not have access to the team list" description="Ask an owner or administrator if you need it." />;
  }

  const canInvite = roleHas(me, "members:invite");
  const canChangeRole = roleHas(me, "members:update_role");
  const canRemove = roleHas(me, "members:remove");
  const [members, invitations] = await Promise.all([listMembers(user.id, org.id), canInvite ? listInvitations(user.id, org.id) : Promise.resolve([])]);

  // Only owners can hand out or change ownership; the server enforces this too.
  const assignable = (current: Role): Role[] => {
    const base = me === "owner" ? [...ROLES] : ROLES.filter((r) => r !== "owner");
    return base.includes(current) ? base : [...base, current];
  };

  return (
    <div className={styles.page}>
      {canInvite && (
        <section className={styles.section} aria-labelledby="invite">
          <h2 id="invite">Invite someone</h2>
          <InviteForm />
        </section>
      )}

      <section className={styles.page} aria-labelledby="members">
        <h2 id="members">Members ({members.length})</h2>
        <Table caption="Organization members">
          <THead>
            <TR>
              <TH>Name</TH>
              <TH>Email</TH>
              <TH>Role</TH>
              <TH>Joined</TH>
              <TH>
                <span className="sr-only">Actions</span>
              </TH>
            </TR>
          </THead>
          <TBody>
            {members.map((m) => {
              const lockedOwner = m.role === "owner" && me !== "owner";
              return (
                <TR key={m.id}>
                  <TD>
                    {m.name} {m.isYou && <span className={styles.muted}>(you)</span>}
                  </TD>
                  <TD>{m.email}</TD>
                  <TD>
                    {canChangeRole && !lockedOwner ? <RoleSelect memberId={m.id} role={m.role} options={assignable(m.role)} disabled={false} /> : ROLE_LABELS[m.role]}
                  </TD>
                  <TD>{formatDate(m.joinedAt)}</TD>
                  <TD>{canRemove && !lockedOwner && !m.isYou ? <RemoveMemberButton memberId={m.id} name={m.name} /> : null}</TD>
                </TR>
              );
            })}
          </TBody>
        </Table>
      </section>

      {canInvite && invitations.length > 0 && (
        <section className={styles.page} aria-labelledby="pending">
          <h2 id="pending">Pending invitations ({invitations.length})</h2>
          <Table caption="Pending invitations">
            <THead>
              <TR>
                <TH>Email</TH>
                <TH>Role</TH>
                <TH>Expires</TH>
                <TH>
                  <span className="sr-only">Actions</span>
                </TH>
              </TR>
            </THead>
            <TBody>
              {invitations.map((i) => (
                <TR key={i.id}>
                  <TD>{i.email}</TD>
                  <TD>{ROLE_LABELS[i.role]}</TD>
                  <TD>{formatDate(i.expiresAt)}</TD>
                  <TD>
                    <RevokeInvitationButton invitationId={i.id} email={i.email} />
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </section>
      )}
    </div>
  );
}

export default function MembersPage() {
  return (
    <Suspense>
      <Members />
    </Suspense>
  );
}
