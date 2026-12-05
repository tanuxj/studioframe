import type { Transaction } from "sequelize";
import { AuditEvent } from "@/server/database/models/audit-event";

export type AuditInput = {
  organizationId: string | null;
  actorUserId: string | null;
  action: string; // e.g. "member.role_changed"
  targetType?: string;
  targetId?: string;
  metadata?: Record<string, unknown>;
  ip?: string | null;
};

/** Append an audit event. Pass the transaction so the event commits (or rolls back) with the change. */
export async function recordAudit(input: AuditInput, transaction?: Transaction): Promise<void> {
  await AuditEvent.create(
    {
      organizationId: input.organizationId,
      actorUserId: input.actorUserId,
      action: input.action,
      targetType: input.targetType ?? null,
      targetId: input.targetId ?? null,
      metadata: input.metadata ?? {},
      ip: input.ip ?? null,
    },
    { transaction },
  );
}
