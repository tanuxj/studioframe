/**
 * Roles and the permissions each one grants. This file is the single source of truth;
 * the database only stores the role key (guarded by a CHECK constraint that tests keep in sync).
 * Permissions are `resource:action` strings; later modules add theirs here.
 */
export const ROLES = [
  "owner",
  "administrator",
  "producer",
  "production_manager",
  "director",
  "screenwriter",
  "assistant_director",
  "department_head",
  "agency_producer",
  "copywriter_creative",
  "content_creator",
  "social_producer",
  "crew_member",
  "client_viewer",
] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  owner: "Organization Owner",
  administrator: "Administrator",
  producer: "Producer",
  production_manager: "Production Manager",
  director: "Director",
  screenwriter: "Screenwriter",
  assistant_director: "Assistant Director",
  department_head: "Department Head",
  agency_producer: "Agency Producer / Account Lead",
  copywriter_creative: "Copywriter / Creative",
  content_creator: "Content Creator / Talent",
  social_producer: "Social Producer",
  crew_member: "Crew Member",
  client_viewer: "Read-only Collaborator / Client Viewer",
};

export const PERMISSIONS = [
  "org:view",
  "org:update",
  "org:delete",
  "members:view",
  "members:invite",
  "members:update_role",
  "members:remove",
  "audit:view",
  "project:create",
  "project:view",
  "project:update",
  "project:archive",
  "project:delete",
  "script:view",
  "script:edit",
  "script:lock",
  "breakdown:view",
  "breakdown:edit",
  "storyboard:view",
  "storyboard:edit",
  "shotlist:view",
  "shotlist:edit",
  "moodboard:view",
  "moodboard:edit",
  "moodboard:share",
  "floorplan:view",
  "floorplan:edit",
  "comment:view",
  "comment:create",
  "comment:manage",
  "task:view",
  "task:create",
  "task:manage",
  "schedule:view",
  "schedule:edit",
  "budget:view",
  "budget:edit",
  "contacts:view_sensitive",
  "people:view",
  "people:edit",
  "location:view",
  "location:edit",
  "documents:view",
  "callsheet:view",
  "callsheet:edit",
  "callsheet:publish",
  "onset:update",
  "files:upload",
  "files:delete",
  "post:view",
  "post:edit",
  "post:review",
] as const;
export type Permission = (typeof PERMISSIONS)[number];

const PROJECT_MANAGE: Permission[] = ["project:create", "project:view", "project:update", "project:archive"];
const BASE: Permission[] = ["org:view", "members:view", "project:view", "script:view", "breakdown:view", "storyboard:view", "shotlist:view", "schedule:view", "moodboard:view", "floorplan:view", "comment:view", "comment:create", "task:view", "people:view", "location:view", "documents:view", "callsheet:view", "post:view"];
/** Assign tasks from the script. Crew members and read-only collaborators cannot; assigned crew can still complete and reassign their own. */
const TASK_CREATE: Permission[] = ["task:create"];
/** Edit or delete anyone's comment or task. */
const MODERATE: Permission[] = ["comment:manage", "task:manage"];

const grants: Record<Role, Permission[]> = {
  owner: [...PERMISSIONS],
  administrator: PERMISSIONS.filter((p) => p !== "org:delete"),
  producer: [...BASE, ...TASK_CREATE, ...MODERATE, "moodboard:share", "storyboard:edit", "shotlist:edit", "moodboard:edit", "floorplan:edit", "breakdown:edit", ...PROJECT_MANAGE, "script:edit", "script:lock", "schedule:edit", "budget:view", "budget:edit", "contacts:view_sensitive", "callsheet:publish", "files:upload", "files:delete", "people:edit", "location:edit", "callsheet:edit", "onset:update", "post:edit", "post:review"],
  production_manager: [...BASE, ...TASK_CREATE, ...MODERATE, "moodboard:share", "storyboard:edit", "shotlist:edit", "moodboard:edit", "floorplan:edit", "breakdown:edit", ...PROJECT_MANAGE, "script:lock", "schedule:edit", "budget:view", "budget:edit", "contacts:view_sensitive", "callsheet:publish", "files:upload", "files:delete", "people:edit", "location:edit", "callsheet:edit", "onset:update", "post:edit", "post:review"],
  director: [...BASE, ...TASK_CREATE, ...MODERATE, "moodboard:share", "storyboard:edit", "shotlist:edit", "moodboard:edit", "floorplan:edit", "breakdown:edit", "project:update", "script:edit", "script:lock", "files:upload", "location:edit", "onset:update", "post:edit", "post:review"],
  screenwriter: [...BASE, ...TASK_CREATE, "storyboard:edit", "shotlist:edit", "moodboard:edit", "floorplan:edit", "script:edit", "files:upload"],
  assistant_director: [...BASE, ...TASK_CREATE, "task:manage", "storyboard:edit", "shotlist:edit", "moodboard:edit", "floorplan:edit", "breakdown:edit", "schedule:edit", "contacts:view_sensitive", "callsheet:publish", "files:upload", "people:edit", "location:edit", "callsheet:edit", "onset:update"],
  department_head: [...BASE, ...TASK_CREATE, "storyboard:edit", "shotlist:edit", "moodboard:edit", "floorplan:edit", "breakdown:edit", "files:upload", "location:edit", "post:edit"],
  agency_producer: [...BASE, ...TASK_CREATE, "task:manage", "moodboard:share", "storyboard:edit", "shotlist:edit", "moodboard:edit", "floorplan:edit", "breakdown:edit", ...PROJECT_MANAGE, "script:edit", "schedule:edit", "budget:view", "files:upload", "post:edit", "post:review"],
  copywriter_creative: [...BASE, ...TASK_CREATE, "storyboard:edit", "shotlist:edit", "moodboard:edit", "floorplan:edit", "script:edit", "files:upload"],
  content_creator: [...BASE, ...TASK_CREATE, "storyboard:edit", "shotlist:edit", "moodboard:edit", "floorplan:edit", "script:edit", "files:upload"],
  social_producer: [...BASE, ...TASK_CREATE, "storyboard:edit", "shotlist:edit", "moodboard:edit", "floorplan:edit", "project:create", "project:update", "script:edit", "files:upload"],
  crew_member: [...BASE],
  // Read-only: sees their project and scripts, not the team list.
  client_viewer: ["org:view", "project:view", "script:view", "storyboard:view", "shotlist:view", "shotlist:view", "moodboard:view", "floorplan:view", "post:view", "post:review"],
};

export const ROLE_PERMISSIONS: Record<Role, ReadonlySet<Permission>> = Object.fromEntries(
  ROLES.map((r) => [r, new Set(grants[r])]),
) as unknown as Record<Role, ReadonlySet<Permission>>;

export function roleHas(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].has(permission);
}

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}
