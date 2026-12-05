# Permissions

Server-side only. Hiding a button is cosmetic, not authorization.

## Model

- A user has a **membership** in each organization with an **organization role**.
- Within a project, a user may have a **project membership** with a **project role** and optional **department** scope.
- Effective permission = organization role grants (Owner/Administrator: everything in the org) UNION project role grants, narrowed by department where the resource is department-scoped.
- Permissions are strings `resource:action` (e.g. `project:create`, `script:edit`, `budget:view`, `contacts:view_sensitive`). Roles map to permission sets; defaults live in code at `src/server/permissions/defaults.ts` with the role key also guarded by a DB CHECK constraint (no `role_permissions` table yet; project-level roles arrive with projects).

## Roles (from the spec)

Organization Owner, Administrator, Producer, Production Manager, Director, Screenwriter, Assistant Director, Department Head, Agency Producer / Account Lead, Copywriter / Creative, Content Creator / Talent, Social Producer, Crew Member, Read-only Collaborator / Client Viewer.

Sensitive scopes get their own permissions rather than being implied: cast/crew contact details, budget and expenses, call-sheet publishing, project deletion.

## Policy API

```ts
const membership = await authorize(userId, 'members:invite', organizationId); // throws not_found (non-member / bad id) or forbidden
```

`ctx` is built once per request from the session. Services call `authorize` before touching data; repositories take scoped IDs and never trust the caller.

## Audit

Important actions (membership/role changes, project archive/delete, call sheet publish, denied access to sensitive resources, file deletes) write `audit_events` rows.

## Tests

Each role has a table-driven test of allowed and denied actions. Cross-tenant ID substitution tests are mandatory (see database-schema.md).

## Implemented (Phase 1 step 6)

Permissions: org:view/update/delete, members:view/invite/update_role/remove, audit:view, project:create/view/update/archive/delete, script:view/edit, schedule:edit, budget:view/edit, contacts:view_sensitive, callsheet:publish, files:upload/delete. Owner has all; Administrator all except org:delete; Client Viewer only org:view, project:view, script:view. The organization id always comes from the server-side active selection, never a form field. Last owner cannot be demoted, removed or leave.

## Implemented (Phase 3 step 1)

Added `breakdown:view` (every role that can open a project except Client Viewer, who sees scripts but not production planning) and `breakdown:edit` (Owner, Administrator, Producer, Production Manager, Director, Assistant Director, Department Head, Agency Producer). Archived projects are read-only for the breakdown; locked scripts are not, because the breakdown is what you keep working on after a lock.

## Implemented (Phase 4 storyboards)

Added `storyboard:view` (every role that can open a project, including Client Viewer, who can look at boards) and `storyboard:edit` (Owner, Administrator, Producer, Production Manager, Director, Assistant Director, Department Head, Agency Producer, Screenwriter, Copywriter/Creative, Content Creator, Social Producer). Archived projects are read-only for storyboards. Reference images must be live image media of the same organization, checked on every drawing save.

## Implemented (Phase 4 moodboards)

Added `moodboard:view` (every role that can open a project, including Client Viewer), `moodboard:edit` (same roles as `storyboard:edit`) and `moodboard:share` (Owner, Administrator, Producer, Production Manager, Director, Agency Producer). A board is visible to the whole project or only to selected people; the creator, owners and administrators always see it, and anyone else gets "not found". Archived projects are read-only.

## Implemented (Phase 4 floor plans)

Added `floorplan:view` (every role that can open a project, including Client Viewer) and `floorplan:edit` (same roles as `storyboard:edit`). Archived projects are read-only for floor plans.

## Implemented (Phase 5 shot lists)

Added `shotlist:view` (every role that can open a project, including Client Viewer) and `shotlist:edit` (same roles as `storyboard:edit`). Making a storyboard frame from a shot needs both `shotlist:edit` and `storyboard:edit`. Links to scenes, frames and floor plans are checked to belong to the same project and organization on every write. Archived projects are read-only for shot lists.

## Implemented (Phase 9 budget and post-production)

New permissions: `post:view` (base set, and Client Viewer), `post:edit` (producer, production manager, director, department head, agency producer), `post:review` (producer, production manager, director, agency producer, Client Viewer). Anyone with an edit or review right also has the view right. Comments need `post:edit` or `post:review`; you can delete your own, and `post:edit` can delete anyone's. Only reviewers can approve or request changes, and only on the newest version. The budget uses `budget:view` (producer, production manager, agency producer) and `budget:edit` (producer, production manager); crew and Client Viewer cannot open it. Receipts and version files are served as short-lived signed links after the same permission check.

## Implemented (Phase 8 call sheets and on-set)

New permissions: `callsheet:view`, `callsheet:edit`, `onset:update`; `callsheet:publish` (from Phase 1) now has a use. `callsheet:view` is in the base set (crew can read published call sheets; Client Viewer cannot). A draft is only visible to people with `callsheet:edit`. `callsheet:edit`: producer, production manager, assistant director (administrator and owner have everything). `callsheet:publish` (publish, unpublish, send, make private links; also deleting a published sheet): producer, production manager, assistant director. `onset:update` (mark scenes shot, wrap notes): those plus director. Cast phone numbers on a call sheet, in its PDF and in the live view need `contacts:view_sensitive`. The routes `/api/shared/call-sheets/:token` are public by design: the unguessable token is the credential, only its hash is stored, a newer link replaces the old one, and they stop working when the sheet is unpublished or deleted; they never return phone numbers, recipients or versions.

## Implemented (Phase 7 production management)

New permissions: `people:view`, `people:edit`, `location:view`, `location:edit`, `documents:view`. The view permissions are in the base set (every role that can open a project and see tasks); Client Viewer has none of them. `people:edit`: producer, production manager, assistant director (administrator and owner have everything). `location:edit`: those plus director and department head. Files reuse `files:upload` and `files:delete`; a person who uploaded a file can also change or remove it. Email, phone, emergency contact and a location's owner contact need `contacts:view_sensitive`. Restricting a file to managers and making a share link need `contacts:view_sensitive`. The share route `/api/shared/files/:token` is public by design: the unguessable token is the credential, only its hash is stored, and it expires.

## Implemented (Phase 6 scheduling)

Added `schedule:view` (every role that can open a project except Client Viewer, so crew can read the schedule) and `schedule:edit` (producer, production manager, assistant director, agency producer, administrator, owner). Dates away for cast need `schedule:edit` and are scoped to the project. Scenes, cast and screenplay are checked to belong to the same project and organization on every write. Archived projects are read-only for schedules.

## Implemented (Phase 4 voice-to-sketch)

No new permissions. Recording, transcribing, generating, retrying and accepting sketches require `storyboard:edit`; listing takes requires `storyboard:view`. Takes and recordings are scoped to the organization and frame.

## Implemented (Phase 3 catalogue and reports)

No new permissions. Merging elements and bulk department/status changes need `breakdown:edit`; the report pages and CSV export need `breakdown:view` (so Client Viewers cannot read them). Archived projects refuse merges and bulk changes but still allow reports.

## Implemented (Phase 2 comments, tasks, notifications)

New permissions: `comment:view`, `comment:create`, `comment:manage`, `task:view`, `task:create`, `task:manage`.

| Role | Comments | Tasks |
| --- | --- | --- |
| Owner, Administrator | read, write, moderate | see, create, manage |
| Producer, Production Manager, Director | read, write, moderate | see, create, manage |
| Assistant Director, Agency Producer | read, write | see, create, manage |
| Screenwriter, Department Head, Copywriter/Creative, Content Creator, Social Producer | read, write | see, create |
| Crew Member | read, write | see their own and update them (status, assignees); cannot create |
| Client Viewer | none | none |

- Editing a comment is the author's alone, even for moderators; deleting is the author's or a moderator's.
- Task changes: the creator and managers change anything; an assignee changes only the status and the assignee list; anyone else is refused. Assignees must be members who hold `task:view`, and mentions must be members who hold `comment:view`.
- The people picker (`/api/assignable`) returns names and roles only, never email addresses. There is no department filter yet because members have no department.
- Notifications are per user and organization; reading or marking them touches only the caller's own rows. Email notifications are not built.
