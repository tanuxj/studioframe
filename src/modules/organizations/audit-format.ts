import { ROLE_LABELS, isRole } from "@/server/permissions/defaults";
import type { AuditView } from "./service";

const roleLabel = (v: unknown) => (isRole(v) ? ROLE_LABELS[v] : String(v ?? "unknown role"));
const str = (v: unknown) => (typeof v === "string" ? v : "");

/** One plain sentence per audit event, for the activity page. Unknown actions fall back to the raw key. */
export function describeAudit(e: Pick<AuditView, "action" | "metadata">): string {
  const m = e.metadata;
  switch (e.action) {
    case "org.created":
      return `created the organization "${str(m.name)}"`;
    case "org.renamed":
      return `renamed the organization from "${str(m.from)}" to "${str(m.to)}"`;
    case "invitation.created":
      return `invited ${str(m.email)} as ${roleLabel(m.role)}`;
    case "invitation.revoked":
      return `revoked the invitation for ${str(m.email)}`;
    case "invitation.accepted":
      return `accepted an invitation and joined as ${roleLabel(m.role)}`;
    case "member.role_changed":
      return `changed a member's role from ${roleLabel(m.from)} to ${roleLabel(m.to)}`;
    case "member.removed":
      return `removed a member (${roleLabel(m.role)})`;
    case "member.left":
      return `left the organization (${roleLabel(m.role)})`;
    default:
      return e.action;
  }
}
