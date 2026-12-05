import { AppError } from "@/server/errors";
import { Membership } from "@/server/database/models/organization";
import { roleHas, type Permission } from "./defaults";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);

/**
 * The tenancy and permission choke point. Every organization-scoped operation calls this first.
 *  - Not a member (or malformed id): NotFound. We never confirm that another organization exists.
 *  - Member without the permission: Forbidden.
 * Returns the caller's membership so services can apply role-specific rules.
 */
export async function authorize(userId: string, permission: Permission, organizationId: string): Promise<Membership> {
  if (!isUuid(organizationId)) throw new AppError("not_found", "Organization not found.");
  const membership = await Membership.findOne({ where: { organizationId, userId } });
  if (!membership) throw new AppError("not_found", "Organization not found.");
  if (!roleHas(membership.role, permission)) throw new AppError("forbidden", "You do not have permission to do that.");
  return membership;
}
