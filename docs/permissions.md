# Permissions

Server-side only. Hiding a button is cosmetic, not authorization.

## Model

- A user has a **membership** in each organization with an **organization role**.
- Within a project, a user may have a **project membership** with a **project role** and optional **department** scope.
- Effective permission = organization role grants (Owner/Administrator: everything in the org) UNION project role grants, narrowed by department where the resource is department-scoped.
- Permissions are strings `resource:action` (e.g. `project:create`, `script:edit`, `budget:view`, `contacts:view_sensitive`). Roles map to permission sets; defaults live in code at `src/server/permissions/defaults.ts` and are mirrored in `role_permissions`.

## Roles (from the spec)

Organization Owner, Administrator, Producer, Production Manager, Director, Screenwriter, Assistant Director, Department Head, Agency Producer / Account Lead, Copywriter / Creative, Content Creator / Talent, Social Producer, Crew Member, Read-only Collaborator / Client Viewer.

Sensitive scopes get their own permissions rather than being implied: cast/crew contact details, budget and expenses, call-sheet publishing, project deletion.

## Policy API

```ts
await authorize(ctx, 'script:edit', { organizationId, projectId }); // throws Forbidden or NotFound
```

`ctx` is built once per request from the session. Services call `authorize` before touching data; repositories take scoped IDs and never trust the caller.

## Audit

Important actions (membership/role changes, project archive/delete, call sheet publish, denied access to sensitive resources, file deletes) write `audit_events` rows.

## Tests

Each role has a table-driven test of allowed and denied actions. Cross-tenant ID substitution tests are mandatory (see database-schema.md).
