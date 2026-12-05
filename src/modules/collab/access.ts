import { roleHas, type Role } from "@/server/permissions/defaults";
import type { CollabAccess } from "./ui/collab-panel";

/** What the signed-in person may do with comments and tasks; null when they may not even read them (client viewers). */
export function collabAccess(userId: string, role: Role): CollabAccess | null {
  if (!roleHas(role, "comment:view")) return null;
  return { userId, canComment: roleHas(role, "comment:create"), canTask: roleHas(role, "task:create"), canManageComments: roleHas(role, "comment:manage") };
}
