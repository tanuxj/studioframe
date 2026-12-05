import { ROLE_LABELS, isRole } from "@/server/permissions/defaults";
import { projectStatusLabel } from "@/modules/projects/types";
import type { AuditView } from "./service";

const FIELD_LABELS: Record<string, string> = {
  title: "title", type: "type", status: "status", logline: "logline", synopsis: "synopsis", genre: "genre", format: "format",
  productionCompany: "production company", clientBrand: "client or brand", platform: "platform", startDate: "start date", endDate: "end date",
};
const fieldLabel = (f: string) => FIELD_LABELS[f] ?? f;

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
    case "project.created":
      return `created the project "${str(m.title)}"`;
    case "project.updated": {
      const fields = Array.isArray(m.fields) ? (m.fields as string[]) : [];
      const st = m.status as { from?: unknown; to?: unknown } | undefined;
      if (st && fields.length === 1) return `changed the status from ${projectStatusLabel(String(st.from))} to ${projectStatusLabel(String(st.to))}`;
      return fields.length ? `updated the project details (${fields.map(fieldLabel).join(", ")})` : "updated the project";
    }
    case "project.cover_set":
      return "set the project cover image";
    case "project.cover_removed":
      return "removed the project cover image";
    case "project.archived":
      return `archived the project "${str(m.title)}"`;
    case "project.restored":
      return `restored the project "${str(m.title)}"`;
    case "project.deleted":
      return `deleted the project "${str(m.title)}"`;
    case "script.created":
      return `added the script "${str(m.title)}"`;
    case "script.restored":
      return `restored an earlier version of "${str(m.title)}"`;
    case "script.locked":
      return `locked the script "${str(m.title)}"`;
    case "script.unlocked":
      return `unlocked the script "${str(m.title)}"`;
    case "script.deleted":
      return `deleted the script "${str(m.title)}"`;
    case "breakdown.element_created":
      return `added "${str(m.name)}" to the breakdown`;
    case "breakdown.element_updated":
      return `updated "${str(m.name)}" in the breakdown`;
    case "breakdown.element_deleted":
      return `removed "${str(m.name)}" from the breakdown`;
    case "breakdown.suggestions_accepted":
      return `accepted ${typeof m.added === "number" ? m.added : "some"} breakdown suggestions`;
    case "script.imported":
      return `imported "${str(m.title)}" from a ${m.format === "fdx" ? "Final Draft" : "Fountain"} file`;
    case "script.duplicated":
      return `copied a script as "${str(m.title)}"`;
    case "breakdown.elements_merged":
      return `merged "${str(m.from)}" into "${str(m.into)}" in the breakdown`;
    case "breakdown.elements_bulk_updated":
      return `changed ${typeof m.count === "number" ? m.count : "several"} breakdown elements at once`;
    case "task.created":
      return `created the task "${str(m.title)}"`;
    case "task.completed":
      return `completed the task "${str(m.title)}"`;
    case "task.deleted":
      return `deleted the task "${str(m.title)}"`;
    case "comment.deleted":
      return "deleted a comment" + (typeof m.replies === "number" && m.replies > 0 ? ` and its ${m.replies} repl${m.replies === 1 ? "y" : "ies"}` : "");
    case "media.uploaded":
      return `uploaded ${str(m.fileName) || "a file"}`;
    case "media.deleted":
      return `deleted ${str(m.fileName) || "a file"}`;
    default:
      return humanizeAction(e.action);
  }
}

const PAST_TENSE = /^(created|updated|added|removed|deleted|restored|moved|locked|unlocked|published|imported|exported|archived|renamed|set|saved|sent|assigned|completed|scheduled|linked|reordered|duplicated)$/;

/** An action nobody wrote wording for ("storyboard.created") still reads as a sentence ("created a storyboard"). */
export function humanizeAction(action: string): string {
  const parts = action.split(/[._]/).filter(Boolean);
  const verb = parts[parts.length - 1];
  if (parts.length < 2 || !PAST_TENSE.test(verb)) return action;
  return `${verb} a ${parts.slice(0, -1).join(" ")}`;
}
