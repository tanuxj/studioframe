# Development roadmap

Each phase ends with working, tested functionality and an update to `DEVELOPMENT_STATUS.md`. Phase details are in section 9 of the master prompt.

| Phase | Scope | Exit criteria |
|---|---|---|
| 0 | Docs and architecture | docs reviewed |
| 1 | Foundation: Next.js app, design tokens + UI kit, icon set, stage-rail navigation, auth, orgs/memberships/roles, Postgres + migrations, R2 adapter, projects | sign up -> create org -> create project -> upload cover to R2; cross-tenant tests pass |
| 2 | Project workspace, screenplay, AV and short-form editors, scenes, characters, autosave, revisions, comments, scene-linked tasks, import/export base | write, reload, see revisions |
| 3 | Breakdown | |
| 4 | Storyboards, drawing, moodboards, floor plans, voice-to-sketch (flagged) | |
| 5 | Shot lists | |
| 6 | Stripboard and scheduling | |
| 7 | Cast/crew, locations, tasks, documents, media library | |
| 8 | Call sheets, PDF, on-set | |
| 9 | Budget, post-production | |
| 10 | Collaboration, extra AI, hardening, deployment docs | |

## Phase 1 breakdown (one step at a time, each verified before the next)

1. Scaffold Next.js + TypeScript + lint + test runner; `.env.example`; local Postgres via Docker compose
2. Database connection, Sequelize setup, migration runner, first migrations (users, sessions)
3. Design tokens, global CSS, base UI kit (button, input, dialog, table, empty/loading/error states)
4. Themed icon set, stage-rail project navigation, global navigation shell
5. Auth: sign up / in / out, sessions, password reset, email verification
6. Organizations, memberships, invitations, roles, permission policies, audit events
7. R2 storage adapter, upload intents, media assets
8. Projects: create/edit/archive/delete, type defaults, cover upload, activity
9. Tenancy and permission integration tests; docs and status update

## Phase 2 breakdown (one step at a time, each verified before the next)

1. Script document model (pure code, unit-tested): element types, Fountain parse/serialize, pagination and runtime, scene and character extraction
2. Script persistence: scripts + revisions tables, versioned autosave with conflict detection (never silently overwrite), revision history and restore, permissions, tenancy tests
3. Screenplay editor UI: self-hosted Courier Prime, production page geometry, auto-formatting and Enter/Tab cycling, scene navigator, page and runtime, save status
4. Characters and scenes: character records, cue autocomplete, scene metadata, scene numbering, search and replace
5. AV two-column script editor
6. Short-form / creator script editor with templates (done)
7. Comments, scene-linked tasks and notifications from the script (done)
8. Development documents, import/export (Fountain, FDX, PDF), phase exit check (done: import/export/print and development documents)

## Phase 3 breakdown (one step at a time, each verified before the next)

1. Breakdown data and service: element categories (the 17 from the spec), departments, statuses; tables `breakdown_elements` (one record per project element), `breakdown_items` (element in a scene, keyed by the scene heading's stable block id) and `breakdown_scenes` (status and notes); suggestion engine; revision-impact detection; permissions `breakdown:view` / `breakdown:edit`
2. Breakdown workspace: scene list, per-scene panel, add and edit elements, review and accept suggestions, scene status and notes, revision impact review
3. Element catalogue and filters: all elements with filters (scene, department, category, status), edit/merge/delete, department ownership, links to people, locations and documents where those exist (catalogue, filters, edit, merge, bulk and department views done; links wait for Phase 7)
4. Reports: breakdown sheet per scene, element and department reports, CSV and print/PDF, revision-impact report; breakdown for AV rows and short-form beats once those editors expose stable ids (reports, CSV and print done for screenplays; AV and short-form wait for stable ids)

## Phase 4 visualization (one step at a time, each verified before the next)

1. Drawing model and storyboard data: shapes, aspect ratios, validation, SVG rendering; tables `storyboards`, `storyboard_sequences`, `storyboard_frames`; permissions `storyboard:view` / `storyboard:edit` (done)
2. Storyboard service and API: frames, sequences, ordering, versioned drawing saves, scene links (done)
3. Storyboard editor: canvas, tools, undo/redo, filmstrip, autosave, reference images, PNG/SVG export, print page (done)
4. Moodboards: upload, placement, resizing, ordering, annotations, grouping, sharing with selected members (done)
5. Floor plans and camera blocking: plan document with symbols, cameras and movement paths, links to scenes (shots follow with shot lists) (done)
6. Voice-to-sketch: capture, transcript review, job status, provider flag with an unavailable state; Phase 4 exit check (done)

## Phase 5 shot planning (one step at a time, each verified before the next)

1. Shot lists: tables `shot_lists`, `shots`, permissions `shotlist:view` / `shotlist:edit`, service, API, CSV export (done)
2. Shot list page: table and visual views, filter, sort, group, edit panel, reorder, duplicate, links to scenes, storyboard frames and floor plans, print sheet (done)
3. Sketch reference from a shot description: add a storyboard frame for a shot, then the Phase 4 spoken or typed sketch flow on it; Phase 5 exit check (done)

## Phase 6 scheduling (one step at a time, each verified before the next)

1. Schedule data and rules: tables `schedules`, `schedule_days`, `schedule_strips`, `schedule_unavailability`, `schedule_versions`, permissions `schedule:view` / `schedule:edit`, service, API, conflict rules, CSV export (done)
2. Stripboard and calendar pages: drag-and-drop strips, days, breaks and moves, calendar, cast availability, versions, print sheet; Phase 6 exit check (done)

## Phase 7 production management

1. Data, rules, API and tests: tables `project_people`, `locations`, `project_files`, `file_share_links`, permissions, services for people, locations, files and sharing, project tasks and My Tasks (done)
2. Pages: Cast & Crew, Departments, Locations, Tasks board, Documents, Media, My Tasks, Contacts, Media Library; Phase 7 exit check (done)

## Phase 8 call sheets and on-set tools

1. Data, rules, API and tests: tables `call_sheets`, `call_sheet_versions`, `call_sheet_recipients`, `call_sheet_progress`, permissions, generation from the schedule, outdated detection, versions, distribution, private links, PDF (done)
2. Pages: call sheet list, editor with preview, send and versions, on-set workspace, public confirmation page; Phase 8 exit check (done)

## Phase 9 budget and post-production

1. Data, rules, API and tests: tables for budgets, categories, expenses, post items, versions and review comments; permissions; receipts; CSV; the review loop (done)
2. Pages: budget with summary, department, vendor and expense views; post-production board and item review page; Phase 9 exit check (done)

## Phase 10 reporting and hardening

1. Project report with CSV; request limit on private links; security headers; foreign-key indexes (done)
2. Security review, backup and recovery with a restore drill, production deployment guide (done)
3. Deferred until a decision is made: real-time collaboration, further AI assistance, billing

## Dependency log

Filled as libraries are added: name, why, alternatives considered.

| Package | Why |
|---|---|
| next, react | required stack |
| vitest | unit and integration tests; fast, TS-native |
| sequelize, pg | required ORM and driver (spec: Sequelize, no Prisma) |
| umzug | migration runner for Sequelize; lets migrations be TypeScript (sequelize-cli is JS-only and awkward with TS) |
| tsx | runs the migration script and future scripts in TypeScript without a build step |
| pdfkit | server-side PDF for call sheets: pure JavaScript, built-in Helvetica, no browser or system fonts needed (alternative: headless Chrome, rejected as heavy for the API container) |
| @testing-library/react, user-event, jest-dom, jsdom | component tests that assert accessible behaviour (roles, labels) rather than implementation |
| zod | one validation schema shared by server and forms |
| @node-rs/argon2 | Argon2id password hashing with prebuilt binaries (no node-gyp toolchain needed on Windows) |
| pg-hstore | required by Sequelize's Postgres dialect |
